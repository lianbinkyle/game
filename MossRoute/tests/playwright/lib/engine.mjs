/**
 * 引擎调试接口（window.MCR.debug）的封装。
 *
 * 设计原则：引擎侧可能尚未实现这些 API，因此每个调用都必须
 * “优雅降级”——缺失或抛错时返回 { available: false, reason }，
 * 调用方据此记录并继续跑完剩余步骤，而不是直接中断整个流程。
 *
 * 就绪判定按顺序尝试三种信号：
 *   1. window.MCR.ready === true
 *   2. window.MCR.debug.isReady() === true
 *   3. 出现 canvas 且 window.MCR.debug.getStats() 连续 2 秒可用
 */

/**
 * 在页面上下文中稳健地取到引擎全局对象。
 *
 * 引擎可能用 `var MCR = ...`（会挂到 window），
 * 也可能用顶层 `let/const MCR = ...`（只存在于全局词法环境，window.MCR 取不到），
 * 因此两种方式都试；`typeof` 保证未声明时不抛 ReferenceError。
 */
const MCR_LOOKUP = `(typeof MCR !== 'undefined' && MCR) ? MCR : (window.MCR || null)`;

/**
 * 查询引擎当前暴露了哪些调试能力。
 * @param {import('playwright').Page} page
 * @returns {Promise<{hasMCR: boolean, ready: boolean, functions: Record<string, boolean>}>}
 */
export async function probeCapabilities(page) {
  return page
    .evaluate(`(() => {
      const __mcr = ${MCR_LOOKUP};
      const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
      const has = (name) => Boolean(dbg && typeof dbg[name] === 'function');
      return {
        hasMCR: Boolean(__mcr),
        ready: Boolean(__mcr && __mcr.ready === true),
        functions: {
          isReady: has('isReady'),
          getStats: has('getStats'),
          setInput: has('setInput'),
          teleport: has('teleport'),
          setQuality: has('setQuality'),
          setCamera: has('setCamera'),
          setTouchUI: has('setTouchUI'),
        },
      };
    })()`)
    .catch(() => ({ hasMCR: false, ready: false, functions: {} }));
}

/**
 * 等待引擎就绪。
 *
 * @param {import('playwright').Page} page
 * @param {{timeoutMs?: number, pollMs?: number, statsStableMs?: number}} [options]
 * @returns {Promise<{ok: boolean, signal: string|null, elapsedMs: number, reason: string|null}>}
 */
export async function waitForReady(page, { timeoutMs = 90000, pollMs = 500, statsStableMs = 2000 } = {}) {
  const start = Date.now();
  let statsOkSince = null;
  let lastReason = '尚未检测到 window.MCR';

  while (Date.now() - start < timeoutMs) {
    let state = null;
    try {
      state = await page.evaluate(`(() => {
        const __mcr = ${MCR_LOOKUP};
        const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
        const out = {
          hasMCR: Boolean(__mcr),
          ready: false,
          isReady: false,
          isReadyError: null,
          hasCanvas: Boolean(document.querySelector('canvas')),
          statsAvailable: false,
          statsError: null,
        };
        if (__mcr && __mcr.ready === true) out.ready = true;
        if (dbg && typeof dbg.isReady === 'function') {
          try { out.isReady = dbg.isReady() === true; }
          catch (err) { out.isReadyError = err && err.message ? err.message : String(err); }
        }
        if (dbg && typeof dbg.getStats === 'function') {
          try { out.statsAvailable = Boolean(dbg.getStats()) && typeof dbg.getStats() === 'object'; }
          catch (err) { out.statsError = err && err.message ? err.message : String(err); }
        }
        return out;
      })()`);
    } catch {
      // 页面正在导航 / 崩溃：继续轮询
      state = null;
    }

    if (state) {
      if (state.ready) {
        return { ok: true, signal: 'MCR.ready === true', elapsedMs: Date.now() - start, reason: null };
      }
      if (state.isReady) {
        return { ok: true, signal: 'MCR.debug.isReady()', elapsedMs: Date.now() - start, reason: null };
      }
      if (state.hasCanvas && state.statsAvailable) {
        if (statsOkSince === null) statsOkSince = Date.now();
        if (Date.now() - statsOkSince >= statsStableMs) {
          return {
            ok: true,
            signal: 'canvas 存在且 MCR.debug.getStats() 连续可用',
            elapsedMs: Date.now() - start,
            reason: null,
          };
        }
      } else {
        statsOkSince = null;
      }

      if (!state.hasMCR) {
        lastReason = '页面未暴露 window.MCR（引擎可能尚未加载完成或未挂载全局对象）';
      } else if (state.statsError) {
        lastReason = `MCR.debug.getStats() 调用失败: ${state.statsError}`;
      } else if (state.isReadyError) {
        lastReason = `MCR.debug.isReady() 调用失败: ${state.isReadyError}`;
      } else if (state.hasCanvas) {
        lastReason = 'canvas 已存在但 MCR.debug.getStats() 尚不可用';
      } else {
        lastReason = '页面已暴露 window.MCR，但引擎尚未创建 canvas';
      }
    }

    await new Promise((r) => setTimeout(r, pollMs));
  }

  return { ok: false, signal: null, elapsedMs: Date.now() - start, reason: lastReason };
}

/**
 * 读取一次引擎性能统计。
 * @param {import('playwright').Page} page
 * @returns {Promise<{available: boolean, stats: object|null, reason: string|null}>}
 */
export async function getStats(page) {
  return page
    .evaluate(`(() => {
      const __mcr = ${MCR_LOOKUP};
      const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
      if (!dbg || typeof dbg.getStats !== 'function') {
        return { available: false, stats: null, reason: 'MCR.debug.getStats() 不可用' };
      }
      try {
        const s = dbg.getStats();
        if (!s || typeof s !== 'object') {
          return { available: false, stats: null, reason: 'MCR.debug.getStats() 未返回对象' };
        }
        return { available: true, stats: JSON.parse(JSON.stringify(s)), reason: null };
      } catch (err) {
        return { available: false, stats: null, reason: err && err.message ? err.message : String(err) };
      }
    })()`)
    .catch((err) => ({ available: false, stats: null, reason: err.message }));
}

/**
 * 设置引擎输入（throttle / brake / steer，数值 -1..1）。
 * @param {import('playwright').Page} page
 * @param {{throttle?: number, brake?: number, steer?: number}} input
 * @returns {Promise<{available: boolean, reason: string|null}>}
 */
export async function setInput(page, input) {
  return page
    .evaluate(`(() => {
      const __mcr = ${MCR_LOOKUP};
      const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
      if (!dbg || typeof dbg.setInput !== 'function') {
        return { available: false, reason: 'MCR.debug.setInput() 不可用' };
      }
      try { dbg.setInput(${JSON.stringify(input)}); return { available: true, reason: null }; }
      catch (err) { return { available: false, reason: err && err.message ? err.message : String(err) }; }
    })()`)
    .catch((err) => ({ available: false, reason: err.message }));
}

/**
 * 传送玩家到世界坐标 (x, z)。
 * @param {import('playwright').Page} page
 * @param {number} x
 * @param {number} z
 * @returns {Promise<{available: boolean, reason: string|null}>}
 */
export async function teleport(page, x, z) {
  return page
    .evaluate(`(() => {
      const __mcr = ${MCR_LOOKUP};
      const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
      if (!dbg || typeof dbg.teleport !== 'function') {
        return { available: false, reason: 'MCR.debug.teleport() 不可用' };
      }
      try { dbg.teleport(${Number(x)}, ${Number(z)}); return { available: true, reason: null }; }
      catch (err) { return { available: false, reason: err && err.message ? err.message : String(err) }; }
    })()`)
    .catch((err) => ({ available: false, reason: err.message }));
}

/**
 * 切换画质档位。
 * @param {import('playwright').Page} page
 * @param {'low'|'medium'|'high'} quality
 * @returns {Promise<{available: boolean, reason: string|null}>}
 */
export async function setQuality(page, quality) {
  return page
    .evaluate(`(() => {
      const __mcr = ${MCR_LOOKUP};
      const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
      if (!dbg || typeof dbg.setQuality !== 'function') {
        return { available: false, reason: 'MCR.debug.setQuality() 不可用' };
      }
      try { dbg.setQuality(${JSON.stringify(quality)}); return { available: true, reason: null }; }
      catch (err) { return { available: false, reason: err && err.message ? err.message : String(err) }; }
    })()`)
    .catch((err) => ({ available: false, reason: err.message }));
}

/**
 * 切换机位（若引擎提供）。
 * @param {import('playwright').Page} page
 * @param {string} camera
 * @returns {Promise<{available: boolean, reason: string|null}>}
 */
export async function setCamera(page, camera) {
  return page
    .evaluate(`(() => {
      const __mcr = ${MCR_LOOKUP};
      const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
      if (!dbg || typeof dbg.setCamera !== 'function') {
        return { available: false, reason: 'MCR.debug.setCamera() 不可用' };
      }
      try { dbg.setCamera(${JSON.stringify(camera)}); return { available: true, reason: null }; }
      catch (err) { return { available: false, reason: err && err.message ? err.message : String(err) }; }
    })()`)
    .catch((err) => ({ available: false, reason: err.message }));
}

/**
 * 打开/关闭触屏 UI（若引擎提供）。
 * @param {import('playwright').Page} page
 * @param {boolean} enabled
 * @returns {Promise<{available: boolean, reason: string|null}>}
 */
export async function setTouchUI(page, enabled) {
  return page
    .evaluate(`(() => {
      const __mcr = ${MCR_LOOKUP};
      const dbg = __mcr && __mcr.debug ? __mcr.debug : null;
      if (!dbg || typeof dbg.setTouchUI !== 'function') {
        return { available: false, reason: 'MCR.debug.setTouchUI() 不可用' };
      }
      try { dbg.setTouchUI(${enabled === true}); return { available: true, reason: null }; }
      catch (err) { return { available: false, reason: err && err.message ? err.message : String(err) }; }
    })()`)
    .catch((err) => ({ available: false, reason: err.message }));
}

/**
 * 读取导航 / 资源加载耗时。
 * @param {import('playwright').Page} page
 * @returns {Promise<object|null>}
 */
export async function readLoadTiming(page) {
  return page
    .evaluate(`(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      if (!nav) return null;
      const resources = performance.getEntriesByType('resource');
      const sum = (list, key) => list.reduce((acc, r) => acc + (r[key] || 0), 0);
      return {
        responseMs: Math.round((nav.responseEnd - nav.responseStart) * 1000) / 1000,
        domContentLoadedMs: Math.round((nav.domContentLoadedEventEnd - nav.startTime) * 1000) / 1000,
        loadEventMs: Math.round((nav.loadEventEnd - nav.startTime) * 1000) / 1000,
        transferBytes: nav.transferSize || 0,
        decodedBytes: nav.decodedBodySize || 0,
        resourceCount: resources.length,
        resourceTransferBytes: sum(resources, 'transferSize'),
        resourceDecodedBytes: sum(resources, 'decodedBodySize'),
      };
    })()`)
    .catch(() => null);
}
