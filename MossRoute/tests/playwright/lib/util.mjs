/**
 * 通用工具：延时、分位数统计、数值格式化。
 */

/**
 * 等待指定毫秒。
 * @param {number} ms
 * @returns {Promise<void>}
 */
export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 计算分位数（线性插值法，与 numpy 默认一致）。
 * @param {number[]} values
 * @param {number} p 0..100
 * @returns {number|null} 无有效样本时返回 null
 */
export function percentile(values, p) {
  const arr = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (arr.length === 0) return null;
  if (arr.length === 1) return arr[0];

  const rank = (p / 100) * (arr.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return arr[lo];
  return arr[lo] + (arr[hi] - arr[lo]) * (rank - lo);
}

/**
 * 汇总一组数值样本的分布特征。
 * @param {number[]} values
 * @returns {{count: number, min: number|null, max: number|null, mean: number|null, p50: number|null, p95: number|null, stdDev: number|null}}
 */
export function summarize(values) {
  const arr = values.filter((v) => Number.isFinite(v));
  if (arr.length === 0) {
    return { count: 0, min: null, max: null, mean: null, p50: null, p95: null, stdDev: null };
  }
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
  return {
    count: arr.length,
    min: Math.min(...arr),
    max: Math.max(...arr),
    mean,
    p50: percentile(arr, 50),
    p95: percentile(arr, 95),
    stdDev: Math.sqrt(variance),
  };
}

/**
 * 保留指定小数位；非有限值返回 null，保证 JSON 可序列化。
 * @param {number|null|undefined} value
 * @param {number} [digits=2]
 * @returns {number|null}
 */
export function round(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * 把字节数格式化为人类可读字符串。
 * @param {number|null} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '未知';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 100 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}
