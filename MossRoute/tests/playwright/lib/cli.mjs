/**
 * 命令行参数解析（run.mjs 与 mobile.mjs 共用）。
 *
 * 用法:
 *   node tests/playwright/run.mjs --port 8787 --viewport 1280x720 --dsf 2 --timeout 90
 *
 * 支持 `--key value` 与 `--key=value` 两种写法。
 */

const DEFAULTS = {
  port: 8787,
  root: null,
  viewport: { width: 1280, height: 720 },
  dsf: 2,
  timeout: 90, // 引擎就绪等待上限（秒）
  url: null, // 目标页面完整地址；缺省时用 <base>/web/index.html
  headed: false,
};

/**
 * 解析命令行参数。
 * @param {string[]} argv
 * @returns {typeof DEFAULTS & {help: boolean}}
 */
export function parseArgs(argv) {
  const opts = { ...DEFAULTS, viewport: { ...DEFAULTS.viewport }, help: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const key = eq === -1 ? arg : arg.slice(0, eq);
    const inline = eq === -1 ? null : arg.slice(eq + 1);

    const take = () => {
      if (inline !== null) return inline;
      i += 1;
      return argv[i];
    };

    switch (key) {
      case '--port': {
        const v = Number.parseInt(take(), 10);
        if (Number.isInteger(v) && v >= 0 && v <= 65535) opts.port = v;
        break;
      }
      case '--root':
        opts.root = take();
        break;
      case '--viewport': {
        const raw = take();
        const m = /^(\d+)\s*[xX*]\s*(\d+)$/.exec(String(raw).trim());
        if (m) {
          opts.viewport = { width: Number.parseInt(m[1], 10), height: Number.parseInt(m[2], 10) };
        }
        break;
      }
      case '--dsf': {
        const v = Number.parseFloat(take());
        if (Number.isFinite(v) && v > 0) opts.dsf = v;
        break;
      }
      case '--timeout': {
        const v = Number.parseFloat(take());
        if (Number.isFinite(v) && v > 0) opts.timeout = v;
        break;
      }
      case '--url':
        opts.url = take();
        break;
      case '--headed':
        opts.headed = true;
        break;
      case '--help':
      case '-h':
        opts.help = true;
        break;
      default:
        break;
    }
  }

  return opts;
}

/**
 * 打印帮助信息。
 * @param {string} scriptName
 */
export function printHelp(scriptName) {
  process.stdout.write(
    [
      `用法: node ${scriptName} [选项]`,
      '',
      '选项:',
      '  --port <n>         静态服务器起始端口（默认 8787，被占用时自动 +1）',
      '  --root <dir>       站点根目录（默认为项目根）',
      '  --viewport <WxH>   视口尺寸（默认 1280x720）',
      '  --dsf <n>          deviceScaleFactor（默认 2）',
      '  --timeout <sec>    引擎就绪等待上限（默认 90 秒）',
      '  --url <url>        目标页面地址（默认 <base>/web/index.html）',
      '  --headed           以有头模式运行浏览器',
      '  --help             显示本帮助',
      '',
    ].join('\n'),
  );
}
