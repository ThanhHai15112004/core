import * as net from 'node:net';
import { BadRequestAppException } from '@packages/kernel/index.js';
import { DANGEROUS_MIMES, EICAR_SIGNATURE } from '../enum/files.enum.js';
import type { UploadSingleFileRequest } from '../requests/files.requests.js';
import type { MalwareScanResult } from '../types/files.types.js';

export interface ClamAvScanOptions {
  readonly enabled: boolean;
  readonly host: string;
  readonly port: number;
  readonly timeoutMs?: number | undefined;
  readonly failClosed?: boolean | undefined;
}

const MAX_HEURISTIC_SCAN_BYTES = 16 * 1024 * 1024; // 16 MB
const HEURISTIC_WINDOW_BYTES = 256 * 1024; // 256 KB
const HEURISTIC_OVERLAP_BYTES = 256;

/** Giải mã nội dung file từ chuỗi Base64 (hỗ trợ cả Data URL) hoặc chuỗi văn bản mà không sao chép chuỗi lớn trên RAM */
export function decodeUploadBuffer(input: UploadSingleFileRequest): Buffer {
  if (typeof input.contentBase64 === 'string' && input.contentBase64.length > 0) {
    const head = input.contentBase64.slice(0, 128).trimStart();
    if (head.length > 0) {
      let rawBase64 = input.contentBase64;
      if (head.startsWith('data:')) {
        const commaIndex = input.contentBase64.indexOf(',');
        if (commaIndex !== -1) {
          rawBase64 = input.contentBase64.slice(commaIndex + 1);
        }
      }
      return Buffer.from(rawBase64, 'base64');
    }
  }
  if (typeof input.textContent === 'string' && input.textContent.length > 0) {
    return Buffer.from(input.textContent, 'utf8');
  }
  throw new BadRequestAppException('files.error.emptyUpload');
}

/** Kiểm tra tính tương thích giữa MIME type gửi lên và phần mở rộng thực tế (Mục 6.3.1) */
export function assertMimeTypeCompatibleWithExtension(
  providedMime: string,
  ext: string,
  detectedMime: string | null,
): void {
  if (DANGEROUS_MIMES.includes(providedMime)) {
    throw new BadRequestAppException('files.error.mimeTypeMismatch', [], {
      mimeType: providedMime,
      ext,
    });
  }

  if (!detectedMime || detectedMime === 'application/octet-stream') {
    return;
  }

  const expectedMajor = detectedMime.split('/')[0];
  const providedMajor = providedMime.split('/')[0];

  if (
    (expectedMajor === 'image' || expectedMajor === 'video' || expectedMajor === 'audio') &&
    providedMajor !== expectedMajor
  ) {
    throw new BadRequestAppException('files.error.mimeTypeMismatch', [], {
      mimeType: providedMime,
      ext,
    });
  }
}

/** Kiểm tra chữ ký byte đầu (Magic Bytes) để chặn tệp thực thi hoặc giả mạo định dạng */
export function assertMagicBytesMatch(buf: Buffer, ext: string): void {
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
    throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
  }
  if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
  }

  if (ext === 'png') {
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (buf.length < 8 || !pngMagic.every((b, idx) => buf[idx] === b)) {
      throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
    }
    return;
  }

  if (ext === 'jpg' || ext === 'jpeg') {
    if (buf.length < 3 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
    }
    return;
  }

  if (ext === 'gif') {
    if (
      buf.length < 4 ||
      buf[0] !== 0x47 ||
      buf[1] !== 0x49 ||
      buf[2] !== 0x46 ||
      buf[3] !== 0x38
    ) {
      throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
    }
    return;
  }

  if (ext === 'webp') {
    const isRiff =
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isRiff) {
      throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
    }
    return;
  }

  if (ext === 'pdf') {
    if (buf.length < 5 || buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
    }
    return;
  }

  if (ext === 'zip' || ext === 'docx' || ext === 'xlsx' || ext === 'pptx') {
    const isPkZip =
      buf.length >= 4 &&
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07);
    if (!isPkZip) {
      throw new BadRequestAppException('files.error.signatureMismatch', [], { ext });
    }
  }
}

/**
 * Quét mã độc toàn bộ nội dung tệp tải lên theo cửa sổ trượt có chồng lấp (Mục 6.3.3):
 * - Phát hiện tệp thực thi PE (`MZ`) / ELF (`\x7FELF`) / Shebang (`#!/bin/sh`).
 * - Phát hiện mẫu virus chuẩn quốc tế EICAR ở bất kỳ vị trí nào trong tệp (không chỉ 64KB đầu).
 * - Phát hiện mã kịch bản độc hại nhúng trong ảnh/tài liệu (`<script`, `javascript:`, `/JavaScript`, `/Launch`, `/OpenAction`).
 */
export function scanBufferForMalware(buf: Buffer, ext: string): MalwareScanResult {
  const scannedAt = new Date().toISOString();

  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
    return { clean: false, threatName: 'WIN32_PE_EXECUTABLE', scannedAt };
  }
  if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    return { clean: false, threatName: 'LINUX_ELF_EXECUTABLE', scannedAt };
  }

  const headPrefix = buf.subarray(0, Math.min(buf.length, 64)).toString('latin1');
  if (
    headPrefix.startsWith('#!/bin/sh') ||
    headPrefix.startsWith('#!/bin/bash') ||
    headPrefix.startsWith('#!/usr/bin/env')
  ) {
    return { clean: false, threatName: 'SHELL_SCRIPT_PAYLOAD', scannedAt };
  }

  const isImageLike = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext);
  const isPdf = ext === 'pdf';
  const scanLimit = Math.min(buf.length, MAX_HEURISTIC_SCAN_BYTES);

  for (
    let offset = 0;
    offset < scanLimit;
    offset += HEURISTIC_WINDOW_BYTES - HEURISTIC_OVERLAP_BYTES
  ) {
    const end = Math.min(scanLimit, offset + HEURISTIC_WINDOW_BYTES);
    const windowStr = buf.subarray(offset, end).toString('latin1');

    if (windowStr.includes(EICAR_SIGNATURE)) {
      return { clean: false, threatName: 'EICAR_TEST_VIRUS', scannedAt };
    }

    if (isImageLike) {
      const lower = windowStr.toLowerCase();
      if (
        lower.includes('<script') ||
        lower.includes('javascript:') ||
        lower.includes('onerror=') ||
        lower.includes('onload=')
      ) {
        return { clean: false, threatName: 'EMBEDDED_XSS_SCRIPT', scannedAt };
      }
    }

    if (isPdf) {
      if (
        windowStr.includes('/Launch') ||
        windowStr.includes('/JavaScript') ||
        (windowStr.includes('/OpenAction') && windowStr.includes('/JS'))
      ) {
        return { clean: false, threatName: 'PDF_ACTIVE_SCRIPT_OR_LAUNCH', scannedAt };
      }
    }

    if (end >= scanLimit) break;
  }

  return { clean: true, threatName: null, scannedAt };
}

/**
 * Quét tệp qua daemon ClamAV thật bằng giao thức TCP `zINSTREAM\0` (Mục 6.3.3).
 * Stream từng khối 32KB (uint32BE length + payload) và kết thúc bằng 4 byte 0.
 */
export async function scanBufferWithClamAv(
  buf: Buffer,
  options: ClamAvScanOptions,
): Promise<MalwareScanResult> {
  const scannedAt = new Date().toISOString();
  const timeoutMs = Math.max(500, options.timeoutMs ?? 10_000);
  const chunkSize = 32_768;

  return new Promise<MalwareScanResult>((resolve) => {
    let settled = false;
    const chunks: Buffer[] = [];
    const socket = net.createConnection({ host: options.host, port: options.port });

    const finish = (result: MalwareScanResult) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        resolve(result);
      }
    };

    const handleUnavailable = (reason: string) => {
      if (options.failClosed) {
        finish({
          clean: false,
          threatName: `CLAMAV_SCAN_UNAVAILABLE:${reason}`,
          scannedAt,
        });
      } else {
        finish({ clean: true, threatName: null, scannedAt });
      }
    };

    const timer = setTimeout(() => {
      handleUnavailable(`TIMEOUT_${timeoutMs}MS`);
    }, timeoutMs);

    socket.once('error', (err) => {
      handleUnavailable(err.message.slice(0, 80));
    });

    socket.on('data', (data) => {
      chunks.push(data);
      const combined = Buffer.concat(chunks);
      const nullIdx = combined.indexOf(0);
      const rawText = (nullIdx >= 0 ? combined.subarray(0, nullIdx) : combined)
        .toString('utf8')
        .trim();

      if (
        nullIdx >= 0 ||
        rawText.endsWith('OK') ||
        rawText.endsWith('FOUND') ||
        rawText.includes('ERROR')
      ) {
        if (/:\s*OK$/i.test(rawText)) {
          finish({ clean: true, threatName: null, scannedAt });
          return;
        }
        const foundMatch = /:\s*(.+?)\s+FOUND$/i.exec(rawText);
        if (foundMatch) {
          finish({
            clean: false,
            threatName: `CLAMAV:${foundMatch[1]!.trim()}`,
            scannedAt,
          });
          return;
        }
        handleUnavailable(rawText.slice(0, 80) || 'INVALID_RESPONSE');
      }
    });

    socket.once('close', () => {
      if (!settled) {
        const rawText = Buffer.concat(chunks).toString('utf8').replace(/\0/g, '').trim();
        if (/:\s*OK$/i.test(rawText)) {
          finish({ clean: true, threatName: null, scannedAt });
        } else {
          const foundMatch = /:\s*(.+?)\s+FOUND$/i.exec(rawText);
          if (foundMatch) {
            finish({ clean: false, threatName: `CLAMAV:${foundMatch[1]!.trim()}`, scannedAt });
          } else {
            handleUnavailable(rawText.slice(0, 80) || 'CLOSED');
          }
        }
      }
    });

    socket.once('connect', () => {
      socket.write(Buffer.from('zINSTREAM\0', 'ascii'));
      for (let offset = 0; offset < buf.length; offset += chunkSize) {
        const slice = buf.subarray(offset, Math.min(buf.length, offset + chunkSize));
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(slice.length, 0);
        socket.write(lenBuf);
        socket.write(slice);
      }
      const zeroTerm = Buffer.alloc(4, 0);
      socket.write(zeroTerm);
    });
  });
}

/** Quét mã độc kết hợp (heuristic toàn buffer + ClamAV daemon `zINSTREAM` khi được cấu hình) */
export async function scanBufferForMalwareAsync(
  buf: Buffer,
  ext: string,
  clamAvOptions?: ClamAvScanOptions | null,
): Promise<MalwareScanResult> {
  const heuristic = scanBufferForMalware(buf, ext);
  if (!heuristic.clean) {
    return heuristic;
  }
  if (clamAvOptions?.enabled && clamAvOptions.host) {
    return scanBufferWithClamAv(buf, clamAvOptions);
  }
  return heuristic;
}
