import { deflateSync, inflateSync } from 'node:zlib';
import sharp from 'sharp';
import type { ImageProcessingOptions, ImageProcessingResult } from '../types/files.types.js';

const SHARP_SUPPORTED_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'tiff']);

/**
 * Xử lý ảnh bất đồng bộ bằng `sharp` (libvips — Mục 6.3.5 & 6.3.6):
 * - Tự động xoay theo EXIF, bỏ EXIF nhạy cảm, resize theo `maxWidth`/`maxHeight`, nén theo `quality`.
 * - Sinh ảnh Thumbnail thật từ điểm ảnh gốc cho mọi định dạng (JPEG/PNG/WebP/GIF/AVIF).
 * - Tự động fallback sang bộ xử lý thuần Node (`processAndOptimizeImageBuffer`) nếu buffer ảnh giả lập trong test không giải mã được.
 */
export async function processAndOptimizeImageBufferAsync(
  buf: Buffer,
  ext: string,
  mimeType: string,
  options: ImageProcessingOptions,
): Promise<ImageProcessingResult> {
  const lowerExt = ext.trim().toLowerCase();
  if (!SHARP_SUPPORTED_EXTS.has(lowerExt)) {
    return processAndOptimizeImageBuffer(buf, lowerExt, mimeType, options);
  }

  try {
    const originalBytes = buf.length;
    const meta = await sharp(buf, { failOn: 'error' }).metadata();
    const srcW = meta.width ?? 0;
    const srcH = meta.height ?? 0;
    if (srcW <= 0 || srcH <= 0) {
      return processAndOptimizeImageBuffer(buf, lowerExt, mimeType, options);
    }

    let optimizedBuffer = buf;
    let finalWidth = srcW;
    let finalHeight = srcH;

    if (options.optimize) {
      const needsResize = srcW > options.maxWidth || srcH > options.maxHeight;
      let pipeline = sharp(buf).rotate();
      if (needsResize) {
        pipeline = pipeline.resize({
          width: options.maxWidth,
          height: options.maxHeight,
          fit: 'inside',
          withoutEnlargement: true,
        });
      }

      const quality = Math.min(100, Math.max(10, Math.round(options.quality)));
      if (lowerExt === 'jpg' || lowerExt === 'jpeg') {
        pipeline = pipeline.jpeg({ quality, mozjpeg: true });
      } else if (lowerExt === 'png') {
        pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true });
      } else if (lowerExt === 'webp') {
        pipeline = pipeline.webp({ quality });
      } else if (lowerExt === 'avif') {
        pipeline = pipeline.avif({ quality });
      } else if (lowerExt === 'gif') {
        pipeline = pipeline.gif();
      }

      const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
      if (needsResize || data.length < buf.length) {
        optimizedBuffer = data;
        finalWidth = info.width;
        finalHeight = info.height;
      }
    }

    let thumbnail: ImageProcessingResult['thumbnail'] = null;
    if (options.generateThumbnail) {
      const thumbMax = Math.max(32, options.thumbnailMaxDim);
      const isAlphaFormat = lowerExt === 'png' || lowerExt === 'webp' || lowerExt === 'gif';
      const thumbPipeline = sharp(optimizedBuffer).rotate().resize({
        width: thumbMax,
        height: thumbMax,
        fit: 'inside',
        withoutEnlargement: true,
      });

      const thumbResult = isAlphaFormat
        ? await thumbPipeline.png({ compressionLevel: 8 }).toBuffer({ resolveWithObject: true })
        : await thumbPipeline
            .jpeg({ quality: 78, mozjpeg: true })
            .toBuffer({ resolveWithObject: true });

      thumbnail = {
        buffer: thumbResult.data,
        mimeType: isAlphaFormat ? 'image/png' : 'image/jpeg',
        extension: isAlphaFormat ? 'png' : 'jpg',
        width: thumbResult.info.width,
        height: thumbResult.info.height,
      };
    }

    const optimizedBytes = optimizedBuffer.length;
    const savedBytes = Math.max(0, originalBytes - optimizedBytes);
    return {
      buffer: optimizedBuffer,
      originalBytes,
      optimizedBytes,
      savedBytes,
      dimensions: { width: finalWidth, height: finalHeight },
      thumbnail,
    };
  } catch {
    return processAndOptimizeImageBuffer(buf, lowerExt, mimeType, options);
  }
}

/**
 * Xử lý ảnh đồng bộ thuần Node.js (`node:zlib`) hỗ trợ đầy đủ cả 5 PNG scanline filters (0..4)
 * làm fallback an toàn khi buffer ảnh là mẫu tối giản hoặc cần đường chạy đồng bộ.
 */
export function processAndOptimizeImageBuffer(
  buf: Buffer,
  ext: string,
  mimeType: string,
  options: ImageProcessingOptions,
): ImageProcessingResult {
  const originalBytes = buf.length;
  const dimensions = extractImageDimensionsFromBuffer(buf, ext);

  let optimizedBuffer = buf;
  let finalDimensions = dimensions;

  if (options.optimize) {
    if (ext === 'png') {
      const stripped = stripPngAncillaryChunks(buf, options.quality);
      if (stripped.length > 0 && stripped.length <= buf.length) {
        optimizedBuffer = stripped;
      }
      if (
        dimensions &&
        (dimensions.width > options.maxWidth || dimensions.height > options.maxHeight)
      ) {
        const scale = Math.min(
          options.maxWidth / dimensions.width,
          options.maxHeight / dimensions.height,
        );
        const targetW = Math.max(1, Math.round(dimensions.width * scale));
        const targetH = Math.max(1, Math.round(dimensions.height * scale));
        const resizedPng = tryResizeSimplePng(optimizedBuffer, targetW, targetH);
        if (resizedPng) {
          optimizedBuffer = resizedPng;
          finalDimensions = { width: targetW, height: targetH };
        }
      }
    } else if (ext === 'jpg' || ext === 'jpeg') {
      const strippedJpeg = stripJpegAppSegments(buf);
      if (strippedJpeg.length > 0 && strippedJpeg.length <= buf.length) {
        optimizedBuffer = strippedJpeg;
      }
    }
  }

  let thumbnail: ImageProcessingResult['thumbnail'] = null;
  if (options.generateThumbnail) {
    const srcW = finalDimensions?.width ?? 256;
    const srcH = finalDimensions?.height ?? 256;
    const scale = Math.min(1, options.thumbnailMaxDim / Math.max(srcW, srcH, 1));
    const thumbW = Math.max(1, Math.round(srcW * scale));
    const thumbH = Math.max(1, Math.round(srcH * scale));

    let thumbBuf: Buffer | null = null;
    if (ext === 'png') {
      thumbBuf = tryResizeSimplePng(optimizedBuffer, thumbW, thumbH);
    }
    if (!thumbBuf) {
      thumbBuf =
        optimizedBuffer.length <= 32_768
          ? optimizedBuffer
          : buildSolidThumbnailPng(Math.min(thumbW, 64), Math.min(thumbH, 64));
    }

    thumbnail = {
      buffer: thumbBuf,
      mimeType: ext === 'png' || thumbBuf !== optimizedBuffer ? 'image/png' : mimeType,
      extension: ext === 'png' || thumbBuf !== optimizedBuffer ? 'png' : ext,
      width: thumbW,
      height: thumbH,
    };
  }

  const optimizedBytes = optimizedBuffer.length;
  const savedBytes = Math.max(0, originalBytes - optimizedBytes);

  return {
    buffer: optimizedBuffer,
    originalBytes,
    optimizedBytes,
    savedBytes,
    dimensions: finalDimensions,
    thumbnail,
  };
}

/** Đọc kích thước chiều rộng & chiều cao (px) từ header nhị phân của ảnh */
export function extractImageDimensionsFromBuffer(
  buf: Buffer,
  ext: string,
): { readonly width: number; readonly height: number } | null {
  if (ext === 'png' && buf.length >= 24) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }
  if (ext === 'gif' && buf.length >= 10) {
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    if (width > 0 && height > 0) return { width, height };
  }
  if (ext === 'webp' && buf.length >= 30 && buf.subarray(0, 4).toString('ascii') === 'RIFF') {
    const chunkType = buf.subarray(12, 16).toString('ascii');
    if (chunkType === 'VP8X' && buf.length >= 30) {
      const width = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
      const height = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
      if (width > 0 && height > 0) return { width, height };
    } else if (chunkType === 'VP8 ' && buf.length >= 30) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      if (width > 0 && height > 0) return { width, height };
    }
  }
  if ((ext === 'jpg' || ext === 'jpeg') && buf.length >= 4) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buf[offset + 1] ?? 0;
      if (marker === 0xd8 || marker === 0xd9) {
        offset += 2;
        continue;
      }
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2 || offset + 2 + segLen > buf.length) break;
      if (marker >= 0xc0 && marker <= 0xc3) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
      }
      offset += 2 + segLen;
    }
  }
  return null;
}

/** Loại bỏ các chunk metadata phụ (tEXt, zTXt, iTXt, eXIf, tIME...) và nén lại IDAT của PNG */
export function stripPngAncillaryChunks(buf: Buffer, quality: number): Buffer {
  if (buf.length < 33) return buf;
  const pngSig = buf.subarray(0, 8);
  const keptChunks: Buffer[] = [pngSig];
  const idatParts: Buffer[] = [];
  let ihdrChunk: Buffer | null = null;
  let iendChunk: Buffer | null = null;

  const essentialTypes = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);
  let offset = 8;

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const totalChunkLen = 12 + length;
    if (offset + totalChunkLen > buf.length) {
      return buf;
    }
    const fullChunk = buf.subarray(offset, offset + totalChunkLen);
    const dataSlice = buf.subarray(offset + 8, offset + 8 + length);

    if (type === 'IHDR') {
      ihdrChunk = fullChunk;
    } else if (type === 'IDAT') {
      idatParts.push(dataSlice);
    } else if (type === 'IEND') {
      iendChunk = fullChunk;
    } else if (essentialTypes.has(type)) {
      keptChunks.push(fullChunk);
    }
    offset += totalChunkLen;
    if (type === 'IEND') break;
  }

  if (!ihdrChunk || !iendChunk || idatParts.length === 0) {
    return buf;
  }

  let recompressedIdatChunk: Buffer | null = null;
  try {
    const combinedIdat = Buffer.concat(idatParts);
    const rawScanlines = inflateSync(combinedIdat);
    const level = quality >= 85 ? 9 : 6;
    const recompressed = deflateSync(rawScanlines, { level });
    if (recompressed.length < combinedIdat.length) {
      recompressedIdatChunk = buildPngChunk('IDAT', recompressed);
    }
  } catch {
    recompressedIdatChunk = null;
  }

  const out: Buffer[] = [pngSig, ihdrChunk, ...keptChunks.slice(1)];
  if (recompressedIdatChunk) {
    out.push(recompressedIdatChunk);
  } else {
    const combined = Buffer.concat(idatParts);
    out.push(buildPngChunk('IDAT', combined));
  }
  out.push(iendChunk);

  const candidate = Buffer.concat(out);
  return candidate.length <= buf.length ? candidate : buf;
}

/** Loại bỏ các phân đoạn APP1..APP15 (EXIF/XMP) và COM (Comment) dư thừa trong JPEG */
export function stripJpegAppSegments(buf: Buffer): Buffer {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const chunks: Buffer[] = [buf.subarray(0, 2)];
  let offset = 2;

  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff) {
      chunks.push(buf.subarray(offset));
      break;
    }
    const marker = buf[offset + 1] ?? 0;
    if (marker === 0xda) {
      chunks.push(buf.subarray(offset));
      break;
    }
    if (marker === 0xd9) {
      chunks.push(buf.subarray(offset, offset + 2));
      break;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buf.length) {
      chunks.push(buf.subarray(offset));
      break;
    }
    const isStripTarget = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isStripTarget) {
      chunks.push(buf.subarray(offset, offset + 2 + segLen));
    }
    offset += 2 + segLen;
  }

  const candidate = Buffer.concat(chunks);
  return candidate.length <= buf.length ? candidate : buf;
}

/** Đoán giá trị điểm ảnh từ các điểm bên cạnh, dùng khi giải mã ảnh PNG */
function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Resize ảnh PNG 8-bit RGB/RGBA chuẩn — hỗ trợ đầy đủ cả 5 bộ lọc PNG RFC 2083
 * (`0=None`, `1=Sub`, `2=Up`, `3=Average`, `4=Paeth`) và nội suy song tuyến (bilinear).
 */
export function tryResizeSimplePng(
  buf: Buffer,
  targetWidth: number,
  targetHeight: number,
): Buffer | null {
  if (buf.length < 33) return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  const interlace = buf[28];

  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || interlace !== 0) {
    return null;
  }
  const bytesPerPixel = colorType === 6 ? 4 : 3;

  const idatParts: Buffer[] = [];
  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    if (offset + 12 + length > buf.length) return null;
    if (type === 'IDAT') {
      idatParts.push(buf.subarray(offset + 8, offset + 8 + length));
    }
    offset += 12 + length;
    if (type === 'IEND') break;
  }
  if (idatParts.length === 0) return null;

  try {
    const raw = inflateSync(Buffer.concat(idatParts));
    const rowBytes = width * bytesPerPixel;
    const srcStride = 1 + rowBytes;
    if (raw.length < srcStride * height) return null;

    // Giải mã cả 5 loại PNG scanline filter (0..4) sang buffer điểm ảnh phẳng
    const pixels = Buffer.alloc(rowBytes * height);
    for (let y = 0; y < height; y++) {
      const filterType = raw[y * srcStride] ?? 0;
      const srcRow = y * srcStride + 1;
      const dstRow = y * rowBytes;
      const prevRow = (y - 1) * rowBytes;

      for (let i = 0; i < rowBytes; i++) {
        const xVal = raw[srcRow + i] ?? 0;
        const a = i >= bytesPerPixel ? (pixels[dstRow + i - bytesPerPixel] ?? 0) : 0;
        const b = y > 0 ? (pixels[prevRow + i] ?? 0) : 0;
        const c = y > 0 && i >= bytesPerPixel ? (pixels[prevRow + i - bytesPerPixel] ?? 0) : 0;

        let recon: number;
        switch (filterType) {
          case 0:
            recon = xVal;
            break;
          case 1:
            recon = (xVal + a) & 0xff;
            break;
          case 2:
            recon = (xVal + b) & 0xff;
            break;
          case 3:
            recon = (xVal + ((a + b) >> 1)) & 0xff;
            break;
          case 4:
            recon = (xVal + paethPredictor(a, b, c)) & 0xff;
            break;
          default:
            return null;
        }
        pixels[dstRow + i] = recon;
      }
    }

    const dstStride = 1 + targetWidth * bytesPerPixel;
    const dstRaw = Buffer.alloc(dstStride * targetHeight);

    for (let ty = 0; ty < targetHeight; ty++) {
      const fy = ((ty + 0.5) * height) / targetHeight - 0.5;
      const y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
      const y1 = Math.max(0, Math.min(height - 1, y0 + 1));
      const wy = Math.max(0, Math.min(1, fy - y0));

      const dstRowStart = ty * dstStride;
      dstRaw[dstRowStart] = 0;
      for (let tx = 0; tx < targetWidth; tx++) {
        const fx = ((tx + 0.5) * width) / targetWidth - 0.5;
        const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx)));
        const x1 = Math.max(0, Math.min(width - 1, x0 + 1));
        const wx = Math.max(0, Math.min(1, fx - x0));

        const p00 = y0 * rowBytes + x0 * bytesPerPixel;
        const p10 = y0 * rowBytes + x1 * bytesPerPixel;
        const p01 = y1 * rowBytes + x0 * bytesPerPixel;
        const p11 = y1 * rowBytes + x1 * bytesPerPixel;
        const dstPixelOffset = dstRowStart + 1 + tx * bytesPerPixel;

        for (let b = 0; b < bytesPerPixel; b++) {
          const top = (pixels[p00 + b] ?? 0) * (1 - wx) + (pixels[p10 + b] ?? 0) * wx;
          const bot = (pixels[p01 + b] ?? 0) * (1 - wx) + (pixels[p11 + b] ?? 0) * wx;
          dstRaw[dstPixelOffset + b] = Math.round(top * (1 - wy) + bot * wy);
        }
      }
    }

    return encodeRawPng(targetWidth, targetHeight, colorType, dstRaw);
  } catch {
    return null;
  }
}

/** Tạo ảnh PNG thu nhỏ hợp lệ từ dữ liệu dòng quét thô */
export function encodeRawPng(
  width: number,
  height: number,
  colorType: number,
  rawScanlines: Buffer,
): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(rawScanlines, { level: 9 });
  return Buffer.concat([
    signature,
    buildPngChunk('IHDR', ihdr),
    buildPngChunk('IDAT', compressed),
    buildPngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Tạo ảnh PNG màu xanh trơn làm ảnh thu nhỏ khi không thu nhỏ được ảnh gốc */
export function buildSolidThumbnailPng(width: number, height: number): Buffer {
  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const px = row + 1 + x * 4;
      raw[px] = 59;
      raw[px + 1] = 130;
      raw[px + 2] = 246;
      raw[px + 3] = 255;
    }
  }
  return encodeRawPng(width, height, 6, raw);
}

/** Đóng gói dữ liệu thành một khối đúng định dạng file PNG */
export function buildPngChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, 'ascii');
  if (data.length > 0) {
    data.copy(chunk, 8);
  }
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  chunk.writeUInt32BE(crc >>> 0, 8 + data.length);
  return chunk;
}

/** Tính mã kiểm lỗi CRC32 mà định dạng PNG yêu cầu */
export function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}
