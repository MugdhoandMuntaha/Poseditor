import type { DitherMode } from '../types/editor';
import { canvasTo1BitBitmap } from './dither';

export interface EscPosOptions {
  paperWidthDots: 576 | 608 | 384;
  ditherMode: DitherMode;
  threshold: number;
  feedLines: number;
  cutPaper: 'none' | 'partial' | 'full';
  openCashDrawer: boolean;
}

/**
 * Converts a rendered HTMLCanvasElement into banded ESC/POS raster bytes
 * compatible with Epson, Star, Xprinter, Munbyn, Bixolon, and generic thermal POS printers.
 * Bit polarity for GS v 0: 1 = black dot, 0 = white dot.
 */
export function buildEscPosBytes(
  sourceCanvas: HTMLCanvasElement,
  options: EscPosOptions
): Uint8Array {
  const {
    paperWidthDots,
    ditherMode,
    threshold,
    feedLines,
    cutPaper,
    openCashDrawer,
  } = options;

  // Scale source canvas to target printer dot width preserving aspect ratio
  const scale = paperWidthDots / sourceCanvas.width;
  const targetW = paperWidthDots;
  const targetH = Math.max(1, Math.round(sourceCanvas.height * scale));

  const scaled = document.createElement('canvas');
  scaled.width = targetW;
  scaled.height = targetH;
  const sctx = scaled.getContext('2d')!;
  sctx.fillStyle = '#ffffff';
  sctx.fillRect(0, 0, targetW, targetH);
  sctx.drawImage(sourceCanvas, 0, 0, targetW, targetH);

  // ESC/POS uses 1 = black dot (invertBits: false)
  const bitmap = canvasTo1BitBitmap(scaled, {
    ditherMode,
    threshold,
    invertBits: false,
  });

  const chunks: number[] = [];

  // Initialize printer: ESC @
  chunks.push(0x1b, 0x40);

  // Optional cash drawer kick: ESC p m t1 t2
  if (openCashDrawer) {
    chunks.push(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }

  // Center align: ESC a 1
  chunks.push(0x1b, 0x61, 0x01);

  // Emit raster bitmap in bands of max 255 rows to avoid overflowing small printer buffers
  const maxBandHeight = 255;
  const xL = bitmap.widthBytes & 0xff;
  const xH = (bitmap.widthBytes >> 8) & 0xff;

  for (let y = 0; y < bitmap.heightDots; y += maxBandHeight) {
    const bandH = Math.min(maxBandHeight, bitmap.heightDots - y);
    const yL = bandH & 0xff;
    const yH = (bandH >> 8) & 0xff;

    // GS v 0 m xL xH yL yH d1...dk (m = 0 normal mode)
    chunks.push(0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH);

    const startByte = y * bitmap.widthBytes;
    const endByte = startByte + bandH * bitmap.widthBytes;
    for (let i = startByte; i < endByte; i++) {
      chunks.push(bitmap.data[i]);
    }
  }

  // Feed n lines: ESC d n
  const safeFeed = Math.max(0, Math.min(255, Math.round(feedLines)));
  if (safeFeed > 0) {
    chunks.push(0x1b, 0x64, safeFeed);
  }

  // Cut paper: GS V m
  if (cutPaper === 'partial') {
    chunks.push(0x1d, 0x56, 0x42, 0x00);
  } else if (cutPaper === 'full') {
    chunks.push(0x1d, 0x56, 0x41, 0x00);
  }

  return new Uint8Array(chunks);
}
