/**
 * PNG 解码与图像差异比较。
 *
 * 解码优先用 pngjs（纯 JS 依赖）；若不可用则退回内置的最小 PNG 解码器
 * （node:zlib + 反滤波），避免任何原生编译依赖。
 */
import { inflateSync } from 'node:zlib';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * 内置最小 PNG 解码器（不依赖 pngjs）。
 *
 * 支持：位深 1/2/4/8/16，颜色类型 0(灰)/2(RGB)/3(调色板)/4(灰+Alpha)/6(RGBA)，
 * 非隔行。输出统一为 RGBA8。
 *
 * @param {Buffer} buffer
 * @returns {{width: number, height: number, data: Buffer}} data 为 RGBA8
 */
export function decodePngBuiltin(buffer) {
  if (!buffer || buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('不是合法的 PNG 文件（签名不匹配）');
  }

  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  let palette = null;
  let transparency = null;
  const idat = [];

  while (pos + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const dataStart = pos + 8;

    if (type === 'IHDR') {
      width = buffer.readUInt32BE(dataStart);
      height = buffer.readUInt32BE(dataStart + 4);
      bitDepth = buffer[dataStart + 8];
      colorType = buffer[dataStart + 9];
      interlace = buffer[dataStart + 12];
    } else if (type === 'PLTE') {
      palette = buffer.subarray(dataStart, dataStart + length);
    } else if (type === 'tRNS') {
      transparency = buffer.subarray(dataStart, dataStart + length);
    } else if (type === 'IDAT') {
      idat.push(buffer.subarray(dataStart, dataStart + length));
    } else if (type === 'IEND') {
      break;
    }

    pos = dataStart + length + 4; // 跳过数据 + CRC
  }

  if (!width || !height) throw new Error('PNG 缺少 IHDR 头');
  if (interlace !== 0) throw new Error('暂不支持隔行 PNG（interlace=1）');

  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`不支持的 PNG 颜色类型: ${colorType}`);
  if (![1, 2, 4, 8, 16].includes(bitDepth)) throw new Error(`不支持的 PNG 位深: ${bitDepth}`);
  if (colorType === 3 && !palette) throw new Error('调色板 PNG 缺少 PLTE 块');

  const raw = inflateSync(Buffer.concat(idat));
  const bytesPerPixel = Math.max(1, Math.ceil((bitDepth * channels) / 8));
  const bytesPerRow = Math.ceil((bitDepth * channels * width) / 8);

  // 反滤波：逐行还原
  const pixels = Buffer.alloc(bytesPerRow * height);
  let previous = Buffer.alloc(bytesPerRow);
  let readPos = 0;

  for (let y = 0; y < height; y += 1) {
    const filter = raw[readPos];
    readPos += 1;
    const line = Buffer.from(raw.subarray(readPos, readPos + bytesPerRow));
    readPos += bytesPerRow;

    for (let x = 0; x < bytesPerRow; x += 1) {
      const a = x >= bytesPerPixel ? line[x - bytesPerPixel] : 0;
      const b = previous[x];
      const c = x >= bytesPerPixel ? previous[x - bytesPerPixel] : 0;
      switch (filter) {
        case 0:
          break;
        case 1:
          line[x] = (line[x] + a) & 0xff;
          break;
        case 2:
          line[x] = (line[x] + b) & 0xff;
          break;
        case 3:
          line[x] = (line[x] + ((a + b) >> 1)) & 0xff;
          break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          const predictor = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          line[x] = (line[x] + predictor) & 0xff;
          break;
        }
        default:
          throw new Error(`未知的 PNG 行过滤器类型: ${filter}`);
      }
    }

    line.copy(pixels, y * bytesPerRow);
    previous = line;
  }

  // 统一转换为 RGBA8
  const rgba = Buffer.alloc(width * height * 4);
  const sampleSize = bitDepth >= 8 ? bitDepth / 8 : 0;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * bytesPerRow;
    for (let x = 0; x < width; x += 1) {
      const dst = (y * width + x) * 4;

      if (colorType === 3) {
        const index = readPackedIndex(pixels, rowStart, x, bitDepth);
        rgba[dst] = palette[index * 3];
        rgba[dst + 1] = palette[index * 3 + 1];
        rgba[dst + 2] = palette[index * 3 + 2];
        rgba[dst + 3] = transparency && index < transparency.length ? transparency[index] : 255;
        continue;
      }

      for (let c = 0; c < channels; c += 1) {
        const value = readSample(pixels, rowStart, x, bitDepth, channels, c);
        if (colorType === 0 || colorType === 4) {
          rgba[dst + c] = value; // 灰度放在 R，再复制到 G/B
        } else {
          rgba[dst + c] = value;
        }
      }

      if (colorType === 0) {
        rgba[dst + 1] = rgba[dst];
        rgba[dst + 2] = rgba[dst];
        rgba[dst + 3] = 255;
      } else if (colorType === 4) {
        rgba[dst + 1] = rgba[dst];
        rgba[dst + 2] = rgba[dst];
      }
    }
  }

  // 16 位采样时 sampleSize 未使用，保留以示明确
  void sampleSize;

  return { width, height, data: rgba };
}

/**
 * 读取打包位（位深 < 8）中的调色板索引。
 * @param {Buffer} pixels
 * @param {number} rowStart
 * @param {number} x
 * @param {number} bitDepth
 * @returns {number}
 */
function readPackedIndex(pixels, rowStart, x, bitDepth) {
  const perByte = 8 / bitDepth;
  const byteIndex = rowStart + Math.floor(x / perByte);
  const shift = 8 - bitDepth * ((x % perByte) + 1);
  const mask = (1 << bitDepth) - 1;
  return (pixels[byteIndex] >> shift) & mask;
}

/**
 * 读取一个采样值并归一化到 0..255。
 * @param {Buffer} pixels
 * @param {number} rowStart
 * @param {number} x
 * @param {number} bitDepth
 * @param {number} channels
 * @param {number} c 通道序号
 * @returns {number}
 */
function readSample(pixels, rowStart, x, bitDepth, channels, c) {
  if (bitDepth < 8) {
    // 灰度且位深 < 8：按最大值做线性拉伸
    const raw = readPackedIndex(pixels, rowStart, x, bitDepth);
    const max = (1 << bitDepth) - 1;
    return Math.round((raw * 255) / max);
  }
  const bytes = bitDepth / 8;
  const offset = rowStart + x * channels * bytes + c * bytes;
  if (bytes === 1) return pixels[offset];
  return pixels[offset] /* 高字节即 8 位精度 */;
}

/**
 * 解码 PNG：优先 pngjs，缺失或失败时退回内置解码器。
 * @param {Buffer} buffer
 * @returns {Promise<{width: number, height: number, data: Buffer, decoder: string}>}
 */
export async function decodePng(buffer) {
  try {
    const mod = await import('pngjs');
    const pngjs = mod.default && mod.default.sync ? mod.default : mod;
    const parsed = pngjs.sync.read(buffer);
    return {
      width: parsed.width,
      height: parsed.height,
      data: Buffer.from(parsed.data),
      decoder: 'pngjs',
    };
  } catch (err) {
    const isMissing = err && (err.code === 'MODULE_NOT_FOUND' || err.code === 'ERR_MODULE_NOT_FOUND');
    try {
      const decoded = decodePngBuiltin(buffer);
      return { ...decoded, decoder: 'builtin' };
    } catch (fallbackError) {
      if (isMissing) throw fallbackError;
      throw new Error(`PNG 解码失败 (pngjs: ${err.message}; 内置解码器: ${fallbackError.message})`);
    }
  }
}

/**
 * 把图像缩放到指定尺寸（区域平均，缩小时更准确，放大时平滑）。
 * @param {{width: number, height: number, data: Buffer}} image
 * @param {number} width
 * @param {number} height
 * @returns {{width: number, height: number, data: Buffer}}
 */
export function resizeImage(image, width, height) {
  const out = Buffer.alloc(width * height * 4);
  const scaleX = image.width / width;
  const scaleY = image.height / height;

  for (let y = 0; y < height; y += 1) {
    const y0 = Math.floor(y * scaleY);
    const y1 = Math.min(image.height, Math.max(y0 + 1, Math.ceil((y + 1) * scaleY)));

    for (let x = 0; x < width; x += 1) {
      const x0 = Math.floor(x * scaleX);
      const x1 = Math.min(image.width, Math.max(x0 + 1, Math.ceil((x + 1) * scaleX)));

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let sy = y0; sy < y1; sy += 1) {
        for (let sx = x0; sx < x1; sx += 1) {
          const i = (sy * image.width + sx) * 4;
          r += image.data[i];
          g += image.data[i + 1];
          b += image.data[i + 2];
          a += image.data[i + 3];
          n += 1;
        }
      }

      const o = (y * width + x) * 4;
      out[o] = n ? Math.round(r / n) : 0;
      out[o + 1] = n ? Math.round(g / n) : 0;
      out[o + 2] = n ? Math.round(b / n) : 0;
      out[o + 3] = n ? Math.round(a / n) : 0;
    }
  }

  return { width, height, data: out };
}

/**
 * 比较两张图（先缩放到同尺寸）。
 *
 * 这是「视觉基准」检查，不追求像素级一致：
 *   - meanAbsDiff        平均绝对差（0..255，越小越接近）
 *   - maxDiff            最大通道差
 *   - rmse               均方根误差
 *   - histogramSimilarity 亮度直方图相似度（0..1，越大越接近）
 *   - pixelMismatchRatio 通道差超过阈值的像素占比
 *
 * @param {{width: number, height: number, data: Buffer}} a
 * @param {{width: number, height: number, data: Buffer}} b
 * @param {{width?: number, height?: number, mismatchThreshold?: number}} [options]
 * @returns {{compareSize: {width: number, height: number}, meanAbsDiff: number, maxDiff: number, rmse: number, histogramSimilarity: number, pixelMismatchRatio: number, verdict: string}}
 */
export function compareImages(a, b, { width, height, mismatchThreshold = 16 } = {}) {
  const targetWidth = width || Math.min(a.width, b.width);
  const targetHeight = height || Math.round((targetWidth * Math.min(a.height, b.height)) / Math.min(a.width, b.width));

  const imageA = a.width === targetWidth && a.height === targetHeight ? a : resizeImage(a, targetWidth, targetHeight);
  const imageB = b.width === targetWidth && b.height === targetHeight ? b : resizeImage(b, targetWidth, targetHeight);

  const histogramA = new Float64Array(256);
  const histogramB = new Float64Array(256);
  let sumAbs = 0;
  let sumSquares = 0;
  let channelCount = 0;
  let maxDiff = 0;
  let mismatch = 0;

  for (let i = 0; i < targetWidth * targetHeight; i += 1) {
    const p = i * 4;
    let pixelMax = 0;
    let lumaA = 0;
    let lumaB = 0;

    for (let c = 0; c < 3; c += 1) {
      const diff = Math.abs(imageA.data[p + c] - imageB.data[p + c]);
      sumAbs += diff;
      sumSquares += diff * diff;
      channelCount += 1;
      if (diff > pixelMax) pixelMax = diff;
      if (diff > maxDiff) maxDiff = diff;
      if (c === 0) lumaA = imageA.data[p] * 0.299;
      if (c === 1) lumaA += imageA.data[p + 1] * 0.587;
      if (c === 2) lumaA += imageA.data[p + 2] * 0.114;
      if (c === 0) lumaB = imageB.data[p] * 0.299;
      if (c === 1) lumaB += imageB.data[p + 1] * 0.587;
      if (c === 2) lumaB += imageB.data[p + 2] * 0.114;
    }

    histogramA[Math.min(255, Math.max(0, Math.round(lumaA)))] += 1;
    histogramB[Math.min(255, Math.max(0, Math.round(lumaB)))] += 1;
    if (pixelMax > mismatchThreshold) mismatch += 1;
  }

  const pixelCount = targetWidth * targetHeight;
  const meanAbsDiff = channelCount ? sumAbs / channelCount : 0;
  const rmse = channelCount ? Math.sqrt(sumSquares / channelCount) : 0;

  let intersection = 0;
  for (let i = 0; i < 256; i += 1) {
    intersection += Math.min(histogramA[i], histogramB[i]);
  }
  const histogramSimilarity = pixelCount ? intersection / pixelCount : 0;

  const meanAbsDiffRounded = Math.round(meanAbsDiff * 100) / 100;
  let verdict;
  if (meanAbsDiffRounded < 8) verdict = '与参考图高度接近';
  else if (meanAbsDiffRounded < 24) verdict = '与参考图存在可接受差异';
  else if (meanAbsDiffRounded < 48) verdict = '与参考图差异明显';
  else verdict = '与参考图差异极大';

  return {
    compareSize: { width: targetWidth, height: targetHeight },
    meanAbsDiff: meanAbsDiffRounded,
    maxDiff,
    rmse: Math.round(rmse * 100) / 100,
    histogramSimilarity: Math.round(histogramSimilarity * 10000) / 10000,
    pixelMismatchRatio: Math.round((mismatch / pixelCount) * 10000) / 10000,
    verdict,
  };
}
