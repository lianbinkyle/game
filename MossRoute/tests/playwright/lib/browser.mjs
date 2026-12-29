/**
 * 浏览器启动与 WebGL2 能力探测。
 *
 * 约定：不下载 Playwright 自带浏览器二进制，直接使用本机已安装的
 * Chrome / Edge（channel）。先探测 webgl2 context，失败才换通道重试一次。
 */
import { chromium } from 'playwright';

/**
 * 启动参数：让无独显 / 受限 GPU 的环境也能拿到 WebGL2
 * （ANGLE + SwiftShader 软件光栅化）。
 */
export const GL_ARGS = Object.freeze([
  '--use-gl=angle',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
]);

/**
 * 探测一个浏览器实例能否创建 WebGL2 上下文。
 * @param {import('playwright').Browser} browser
 * @returns {Promise<{ok: boolean, renderer: string|null, version: string|null, reason: string|null}>}
 */
export async function probeWebGL2(browser) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const gl = canvas.getContext('webgl2');
      if (!gl) {
        return { ok: false, renderer: null, version: null, reason: 'getContext("webgl2") 返回 null' };
      }
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const version = gl.getParameter(gl.VERSION);
      return { ok: true, renderer: String(renderer), version: String(version), reason: null };
    });
  } catch (err) {
    return { ok: false, renderer: null, version: null, reason: err && err.message ? err.message : String(err) };
  } finally {
    await page.close().catch(() => {});
  }
}

/**
 * 启动浏览器：优先 chrome，拿不到 webgl2 就换 msedge 重试一次。
 *
 * @param {{headless?: boolean, channels?: string[]}} [options]
 * @returns {Promise<{browser: import('playwright').Browser, channel: string, probe: object, attempts: object[]}>}
 */
export async function launchBrowser({ headless = true, channels = ['chrome', 'msedge'] } = {}) {
  const attempts = [];

  for (const channel of channels) {
    let browser;
    try {
      browser = await chromium.launch({ channel, headless, args: [...GL_ARGS] });
    } catch (err) {
      attempts.push({ channel, ok: false, reason: `启动失败: ${err && err.message ? err.message : err}` });
      continue;
    }

    const probe = await probeWebGL2(browser);
    if (probe.ok) {
      return { browser, channel, probe, attempts };
    }

    await browser.close().catch(() => {});
    attempts.push({ channel, ok: false, reason: `webgl2 不可用: ${probe.reason}` });
  }

  const detail = attempts.map((a) => `${a.channel}: ${a.reason}`).join(' | ');
  throw new Error(`无法启动具备 WebGL2 的浏览器（已尝试 ${channels.join(', ')}）— ${detail}`);
}

/**
 * 读取页面内 WebGL2 上下文信息（用于在真实目标页面上再确认一次）。
 * @param {import('playwright').Page} page
 * @returns {Promise<{ok: boolean, renderer: string|null, version: string|null}>}
 */
export async function probePageWebGL2(page) {
  return page
    .evaluate(() => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return { ok: false, renderer: null, version: null, reason: '页面内没有 canvas 元素' };
      const gl = canvas.getContext('webgl2');
      if (!gl) return { ok: false, renderer: null, version: null, reason: 'canvas 无法获取 webgl2 上下文' };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return { ok: true, renderer: String(renderer), version: String(gl.getParameter(gl.VERSION)), reason: null };
    })
    .catch((err) => ({ ok: false, renderer: null, version: null, reason: err.message }));
}
