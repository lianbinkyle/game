/**
 * 静态服务器子进程的拉起 / 关闭。
 *
 * 驱动器不直接依赖 tools/serve.js 的内部实现，只依赖它约定的启动输出：
 *   `listening on http://127.0.0.1:<port>`
 */
import { spawn, spawnSync } from 'node:child_process';

const LISTENING_RE = /listening on http:\/\/127\.0\.0\.1:(\d+)/;

/**
 * 拉起 tools/serve.js 并等待其打印实际监听端口。
 *
 * @param {{scriptPath: string, root: string, port: number, timeoutMs?: number}} options
 * @returns {Promise<{child: import('node:child_process').ChildProcess, port: number, getStdout: () => string, getStderr: () => string, stop: () => Promise<void>}>}
 */
export function startStaticServer({ scriptPath, root, port, timeoutMs = 20000 }) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, '--port', String(port), '--root', root], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killProcessTree(child.pid);
      reject(new Error(`静态服务器启动超时（${timeoutMs}ms）\n${stderr || stdout}`));
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const match = LISTENING_RE.exec(stdout);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        const actualPort = Number.parseInt(match[1], 10);
        resolve({
          child,
          port: actualPort,
          getStdout: () => stdout,
          getStderr: () => stderr,
          stop: async () => {
            await stopChild(child);
          },
        });
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`无法启动静态服务器: ${err.message}`));
    });

    child.on('exit', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`静态服务器提前退出 (code=${code}, signal=${signal})\n${stderr}`));
    });
  });
}

/**
 * 停止一个子进程（先温和终止，必要时强杀进程树）。
 * @param {import('node:child_process').ChildProcess} child
 */
export async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    const done = () => resolve();
    child.once('exit', done);
    try {
      child.kill('SIGTERM');
    } catch {
      resolve();
      return;
    }
    // 2 秒内没退出就强杀整棵进程树
    setTimeout(() => {
      killProcessTree(child.pid);
      resolve();
    }, 2000).unref();
  });
}

/**
 * 强制杀掉一个进程及其子进程。
 * Windows 用 taskkill /T /F；POSIX 优先杀进程组。
 * @param {number|undefined|null} pid
 */
export function killProcessTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    try {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      /* 进程可能已经退出 */
    }
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* 进程可能已经退出 */
    }
  }
}
