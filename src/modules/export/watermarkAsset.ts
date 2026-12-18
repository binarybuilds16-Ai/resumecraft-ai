/**
 * ResumeCraft AI — Rasterized Footer Watermark Asset & Document Lock Helpers
 *
 * Generates a flattened PNG logo + "ResumeCraft AI" mark (never selectable text)
 * anchored cleanly at the bottom-right corner of Free-tier previews & exports
 * (PDF, DOCX, HTML). Works identically in browser (Canvas 2D) and headless Node.
 */

export const WATERMARK_TEXT = 'ResumeCraft AI';

export interface WatermarkAsset {
  bytes: Uint8Array;
  dataUrl: string;
  widthPx: number;
  heightPx: number;
}

export interface ExportWatermarkOptions {
  /** Defaults to true (Free tier). Only false when verified Pro subscription is active. */
  includeWatermark?: boolean;
}

/** Generate a non-credential random per-file protection key for OOXML read-only locking. */
export function createDocxLockSecret(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  const bytes = new Uint8Array(12);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

// ── Minimal Pure-TS PNG Encoder (Zero Dependencies, Node + Browser Safe) ────
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(buf: Uint8Array): number {
  let s1 = 1;
  let s2 = 0;
  const MOD = 65521;
  for (let i = 0; i < buf.length; i++) {
    s1 = (s1 + buf[i]) % MOD;
    s2 = (s2 + s1) % MOD;
  }
  return ((s2 << 16) | s1) >>> 0;
}

function writeU32BE(target: Uint8Array, offset: number, val: number): void {
  target[offset] = (val >>> 24) & 0xff;
  target[offset + 1] = (val >>> 16) & 0xff;
  target[offset + 2] = (val >>> 8) & 0xff;
  target[offset + 3] = val & 0xff;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeU32BE(chunk, 8 + data.length, crc);
  return chunk;
}

function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const stride = width * 4 + 1;
  const raw = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const rowOut = y * stride;
    raw[rowOut] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowOut + 1);
  }

  const MAX_BLOCK = 65535;
  const blocks: Uint8Array[] = [];
  for (let offset = 0; offset < raw.length; offset += MAX_BLOCK) {
    const slice = raw.subarray(offset, Math.min(raw.length, offset + MAX_BLOCK));
    const isFinal = offset + slice.length >= raw.length ? 1 : 0;
    const len = slice.length;
    const nlen = (~len) & 0xffff;
    const block = new Uint8Array(5 + len);
    block[0] = isFinal;
    block[1] = len & 0xff;
    block[2] = (len >>> 8) & 0xff;
    block[3] = nlen & 0xff;
    block[4] = (nlen >>> 8) & 0xff;
    block.set(slice, 5);
    blocks.push(block);
  }

  const zlibLen = 2 + blocks.reduce((sum, b) => sum + b.length, 0) + 4;
  const zlibData = new Uint8Array(zlibLen);
  zlibData[0] = 0x78;
  zlibData[1] = 0x01;
  let pos = 2;
  for (const b of blocks) {
    zlibData.set(b, pos);
    pos += b.length;
  }
  writeU32BE(zlibData, pos, adler32(raw));

  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, width);
  writeU32BE(ihdr, 4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', zlibData);
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let p = 0;
  png.set(sig, p);
  p += sig.length;
  png.set(ihdrChunk, p);
  p += ihdrChunk.length;
  png.set(idatChunk, p);
  p += idatChunk.length;
  png.set(iendChunk, p);
  return png;
}

const GLYPHS_3X5: Record<string, number[]> = {
  A: [0b010, 0b101, 0b111, 0b101, 0b101],
  C: [0b011, 0b100, 0b100, 0b100, 0b011],
  E: [0b111, 0b100, 0b110, 0b100, 0b111],
  F: [0b111, 0b100, 0b110, 0b100, 0b100],
  I: [0b111, 0b010, 0b010, 0b010, 0b111],
  M: [0b101, 0b111, 0b101, 0b101, 0b101],
  R: [0b110, 0b101, 0b110, 0b101, 0b101],
  S: [0b011, 0b100, 0b010, 0b001, 0b110],
  T: [0b111, 0b010, 0b010, 0b010, 0b010],
  U: [0b101, 0b101, 0b101, 0b101, 0b111],
  ' ': [0b000, 0b000, 0b000, 0b000, 0b000],
};

function generateFallbackPng(): WatermarkAsset {
  const brand = 'RESUMECRAFT ';
  const ai = 'AI';
  const scale = 3;
  const charAdvance = 4 * scale;
  const markSize = 20;
  const padX = 10;
  const widthPx = padX * 2 + markSize + 10 + (brand.length + ai.length) * charAdvance;
  const heightPx = 36;
  const rgba = new Uint8Array(widthPx * heightPx * 4);

  const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || y < 0 || x >= widthPx || y >= heightPx) return;
    const idx = (y * widthPx + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = a;
  };

  // Document outline in dark ink (#14161A)
  const docX = padX;
  const docY = 8;
  const docW = 14;
  const docH = 20;
  for (let y = docY; y < docY + docH; y++) {
    for (let x = docX; x < docX + docW; x++) {
      const border = x === docX || x === docX + docW - 1 || y === docY || y === docY + docH - 1;
      if (border && !(x < docX + 4 && y < docY + 4)) {
        setPx(x, y, 20, 22, 26, 220);
      }
    }
  }
  // Emerald upward check/arrow overlay (#0F6B4F)
  for (let i = 0; i < 10; i++) {
    setPx(docX + 3 + i, docY + 14 - i, 15, 107, 79, 255);
    setPx(docX + 4 + i, docY + 14 - i, 15, 107, 79, 255);
  }
  setPx(docX + 1, docY + 12, 15, 107, 79, 255);
  setPx(docX + 2, docY + 13, 15, 107, 79, 255);

  const startY = Math.floor((heightPx - 5 * scale) / 2);
  let cursorX = padX + markSize + 10;
  const drawText = (str: string, r: number, g: number, b: number) => {
    for (const ch of str) {
      const bitmap = GLYPHS_3X5[ch] || GLYPHS_3X5[' '];
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 3; col++) {
          if ((bitmap[row] >> (2 - col)) & 1) {
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) {
                setPx(cursorX + col * scale + sx, startY + row * scale + sy, r, g, b, 235);
              }
            }
          }
        }
      }
      cursorX += charAdvance;
    }
  };

  drawText(brand, 20, 22, 26);
  drawText(ai, 15, 107, 79);

  const bytes = encodeRgbaToPng(widthPx, heightPx, rgba);
  const dataUrl = `data:image/png;base64,${uint8ToBase64(bytes)}`;
  return { bytes, dataUrl, widthPx, heightPx };
}

function generateBrowserCanvasPng(): WatermarkAsset | null {
  if (typeof document === 'undefined') return null;
  try {
    const widthPx = 380;
    const heightPx = 56;
    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, widthPx, heightPx);

    // Draw ResumeCraft AI inline emblem (document + emerald checkmark-arrow + 4-pt spark)
    ctx.save();
    ctx.translate(10, 4);
    ctx.scale(0.75, 0.75);

    // Document body outline
    ctx.strokeStyle = 'rgba(20, 22, 26, 0.72)';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(24, 11);
    ctx.lineTo(42, 11);
    ctx.arcTo(47, 11, 47, 16, 5);
    ctx.lineTo(47, 50);
    ctx.arcTo(47, 55, 42, 55, 5);
    ctx.lineTo(18, 55);
    ctx.arcTo(13, 55, 13, 50, 5);
    ctx.lineTo(13, 22);
    ctx.lineTo(24, 11);
    ctx.stroke();

    // Inner fold
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(24, 11);
    ctx.lineTo(24, 18.5);
    ctx.arcTo(24, 22, 20.5, 22, 3.5);
    ctx.lineTo(13, 22);
    ctx.stroke();

    // Subtle resume lines
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(19, 28);
    ctx.lineTo(34.5, 28);
    ctx.moveTo(19, 33.5);
    ctx.lineTo(29, 33.5);
    ctx.moveTo(29.8, 45.5);
    ctx.lineTo(41.5, 45.5);
    ctx.stroke();

    // Emerald upward checkmark-arrow
    ctx.strokeStyle = '#0F6B4F';
    ctx.lineWidth = 5.4;
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(7.5, 37.5);
    ctx.lineTo(19, 49);
    ctx.lineTo(46.8, 21.2);
    ctx.stroke();

    ctx.fillStyle = '#0F6B4F';
    ctx.beginPath();
    ctx.moveTo(52.8, 15.2);
    ctx.lineTo(39.2, 18.2);
    ctx.lineTo(49.8, 28.8);
    ctx.closePath();
    ctx.fill();

    // 4-point spark
    ctx.beginPath();
    ctx.moveTo(57, 4.7);
    ctx.quadraticCurveTo(57.3, 10.2, 62.8, 10.5);
    ctx.quadraticCurveTo(57.3, 10.8, 57, 16.3);
    ctx.quadraticCurveTo(56.7, 10.8, 51.2, 10.5);
    ctx.quadraticCurveTo(56.7, 10.2, 57, 4.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Wordmark: "ResumeCraft" + "AI"
    ctx.textBaseline = 'middle';
    ctx.font = '700 28px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(20, 22, 26, 0.78)';
    const brandText = 'ResumeCraft';
    const textX = 68;
    const textY = heightPx / 2 + 1;
    ctx.fillText(brandText, textX, textY);
    const brandWidth = ctx.measureText(brandText).width;

    ctx.font = '600 28px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(15, 107, 79, 0.88)';
    ctx.fillText(' AI', textX + brandWidth + 2, textY);

    const dataUrl = canvas.toDataURL('image/png');
    const b64 = dataUrl.split(',')[1];
    if (!b64) return null;
    return {
      bytes: base64ToUint8(b64),
      dataUrl,
      widthPx,
      heightPx,
    };
  } catch {
    return null;
  }
}

let cachedAsset: WatermarkAsset | null = null;

export function getLockedWatermarkAsset(): WatermarkAsset {
  if (cachedAsset) return cachedAsset;
  cachedAsset = generateBrowserCanvasPng() || generateFallbackPng();
  return cachedAsset;
}
