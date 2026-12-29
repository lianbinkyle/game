#!/usr/bin/env node
/**
 * MossRoute 零依赖静态服务器
 *
 * 用法:
 *   node tools/serve.js [--port 8787] [--root <dir>]
 *
 * 特性:
 *   - 零依赖，仅用 Node 内置模块。
 *   - 正确的 MIME 映射（含 .wasm/.ktx2/.ktx/.basis/.glb 等引擎资源）。
 *   - 支持 Range 请求（断点续传 / 字节区间），wasm 与大文件可正常分段下载。
 *   - 防目录穿越：拒绝 `..` 段、解码失败与越界的解析结果。
 *   - 端口被占用时自动 +1 重试，最多 10 次。
 *   - 启动后打印 `listening on http://127.0.0.1:<port>` 并保持前台运行；
 *     收到 SIGINT / SIGTERM 时优雅关闭。
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

/** 端口重试上限。 */
const MAX_PORT_ATTEMPTS = 10;
/** 起始端口默认值。 */
const DEFAULT_PORT = 8787;

/**
 * MIME 类型表。键为小写扩展名（含点）。
 * 引擎运行时需要的二进制格式（wasm / ktx2 / basis / glb）都在这里显式声明，
 * 否则浏览器会用 application/octet-stream 下载，导致 WASM 编译失败。
 */
const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.ktx2': 'image/ktx2',
  '.ktx': 'image/ktx',
  '.basis': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
});

/** 默认文件名：目录请求时尝试回落到该文件。 */
const INDEX_FILE = 'index.html';

/**
 * 解析命令行参数。
 * 支持 `--port 8787` 与 `--port=8787` 两种写法。
 * @param {string[]} argv
 * @returns {{port: number, root: string}}
 */
function parseArgs(argv) {
  let port = DEFAULT_PORT;
  let root = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const key = eq === -1 ? arg : arg.slice(0, eq);
    const inlineValue = eq === -1 ? null : arg.slice(eq + 1);

    const takeValue = () => {
      if (inlineValue !== null) return inlineValue;
      i += 1;
      return argv[i];
    };

    switch (key) {
      case '--port':
      case '-p': {
        const raw = takeValue();
        const parsed = Number.parseInt(raw, 10);
        if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
          throw new Error(`无效端口: ${raw}`);
        }
        port = parsed;
        break;
      }
      case '--root':
      case '-r': {
        const raw = takeValue();
        if (!raw) throw new Error('--root 需要一个目录路径');
        root = path.resolve(process.cwd(), raw);
        break;
      }
      default:
        break;
    }
  }

  const resolvedRoot = root || path.resolve(__dirname, '..');
  return { port, root: resolvedRoot };
}

/**
 * 把 URL 路径安全地解析为磁盘路径。
 *
 * 安全策略（三重防护）：
 *   1. 拒绝任何 `..` 路径段（含反斜杠写法）；
 *   2. 拒绝包含 NUL 字节的路径；
 *   3. 解析后校验绝对路径仍位于 root 之内。
 *
 * @param {string} root 站点根目录（绝对路径）
 * @param {string} urlPath 请求的 URL 路径
 * @returns {string|null} 安全的绝对路径；非法时返回 null
 */
function resolveSafePath(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null; // 非法百分号编码
  }

  if (decoded.includes('\0')) return null;

  // 统一分隔符后再判断，避免 `..\` 绕过
  const unified = decoded.replace(/\\/g, '/');
  const segments = unified.split('/');
  if (segments.some((seg) => seg === '..')) return null;

  // 以 '.' 开头拼接，确保是相对 root 的路径而不是绝对路径
  const relative = unified.replace(/^\/+/, '');
  const resolved = path.resolve(root, relative);

  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
  if (resolved !== root && !resolved.startsWith(rootWithSep)) return null;

  return resolved;
}

/**
 * 解析 Range 请求头。
 * @param {string|undefined} header Range 头原始值
 * @param {number} size 目标文件大小
 * @returns {{start: number, end: number}|null|'invalid'} 合法区间；null 表示无 Range；'invalid' 表示语法非法
 */
function parseRange(header, size) {
  if (!header) return null;

  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';

  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return 'invalid';

  let start;
  let end;
  if (rawStart === '') {
    // 后缀范围：bytes=-N 表示最后 N 字节
    const suffix = Number.parseInt(rawEnd, 10);
    if (!Number.isInteger(suffix) || suffix <= 0) return 'invalid';
    if (size === 0) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd === '' ? size - 1 : Number.parseInt(rawEnd, 10);
    if (!Number.isInteger(start) || !Number.isInteger(end)) return 'invalid';
    if (end >= size) end = size - 1;
    if (start > end || start < 0 || start >= size) return 'invalid';
  }

  return { start, end };
}

/**
 * 根据文件扩展名查 MIME。
 * @param {string} filePath
 * @returns {string}
 */
function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

/**
 * 发送一个纯文本错误响应。
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {string} message
 */
function sendError(res, status, message) {
  const body = Buffer.from(`${message}\n`, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/**
 * 处理一次 HTTP 请求。
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {string} root
 */
function handleRequest(req, res, root) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendError(res, 405, '405 Method Not Allowed');
    return;
  }

  // 只取 pathname，忽略 query / hash
  const rawPath = req.url.split('?')[0].split('#')[0] || '/';
  let filePath = resolveSafePath(root, rawPath);
  if (filePath === null) {
    sendError(res, 403, '403 Forbidden');
    return;
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, INDEX_FILE);
      stat = fs.statSync(filePath);
    }
  } catch {
    sendError(res, 404, `404 Not Found: ${rawPath}`);
    return;
  }

  if (!stat.isFile()) {
    sendError(res, 404, `404 Not Found: ${rawPath}`);
    return;
  }

  const size = stat.size;
  const contentType = contentTypeFor(filePath);
  const headers = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    // 本地开发服务器：始终取最新文件，避免并行开发时读到旧缓存
    'Cache-Control': 'no-store, must-revalidate',
    'Last-Modified': stat.mtime.toUTCString(),
  };

  const range = parseRange(req.headers.range, size);
  if (range === 'invalid') {
    res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` });
    res.end();
    return;
  }

  if (range) {
    const { start, end } = range;
    const length = end - start + 1;
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': length,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => res.destroy());
    stream.pipe(res);
    return;
  }

  res.writeHead(200, { ...headers, 'Content-Length': size });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

/**
 * 在指定端口上启动服务器；端口被占用时自动递增重试。
 * @param {string} root
 * @param {number} startPort
 * @returns {Promise<{server: http.Server, port: number}>}
 */
function startServer(root, startPort) {
  return new Promise((resolve, reject) => {
    let attempt = 0;

    const tryListen = (port) => {
      const server = http.createServer((req, res) => {
        try {
          handleRequest(req, res, root);
        } catch (err) {
          sendError(res, 500, `500 Internal Server Error: ${err && err.message}`);
        }
      });

      const onError = (err) => {
        if (err.code === 'EADDRINUSE' && attempt < MAX_PORT_ATTEMPTS) {
          attempt += 1;
          server.removeAllListeners('error');
          server.close(() => {});
          tryListen(port + 1);
          return;
        }
        reject(err);
      };

      server.once('error', onError);
      server.listen(port, '127.0.0.1', () => {
        server.removeListener('error', onError);
        // 运行期错误（如 socket 错误）不应让整个服务器退出
        server.on('error', (err) => {
          process.stderr.write(`server error: ${err && err.message}\n`);
        });
        resolve({ server, port: server.address().port });
      });
    };

    tryListen(startPort);
  });
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 2;
    return;
  }

  if (!fs.existsSync(args.root)) {
    process.stderr.write(`根目录不存在: ${args.root}\n`);
    process.exitCode = 2;
    return;
  }

  let started;
  try {
    started = await startServer(args.root, args.port);
  } catch (err) {
    process.stderr.write(`无法启动服务器: ${err && err.message}\n`);
    process.exitCode = 2;
    return;
  }

  const { server, port } = started;

  // 约定输出格式：测试驱动器靠这一行拿到真实端口
  process.stdout.write(`listening on http://127.0.0.1:${port}\n`);
  process.stdout.write(`serving root ${args.root}\n`);

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
    // 兜底：1 秒内没关干净就强制退出
    setTimeout(() => process.exit(0), 1000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  main();
}

// 导出便于单元测试复用
module.exports = { parseArgs, resolveSafePath, parseRange, contentTypeFor, MIME_TYPES };
