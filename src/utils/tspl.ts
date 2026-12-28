import type { DitherMode, DocumentConfig } from '../types/editor';
import { MM_PER_INCH } from './units';
import { canvasTo1BitBitmap } from './dither';

export interface TsplOptions {
  copies: number;
  ditherMode: DitherMode;
  threshold: number;
  gapMm: number;
}

/**
 * Generates TSPL2 thermal label commands for 3"x4" label printers
 * (TSC, Xprinter XP-420B/XP-365B, Munbyn, Rollo, Zebra TSPL-compat).
 * Bit polarity for TSPL2 BITMAP: 0 = black dot, 1 = white dot.
 */
export function buildTsplBytes(
  sourceCanvas: HTMLCanvasElement,
  doc: DocumentConfig,
  options: TsplOptions
): Uint8Array {
  const { copies, ditherMode, threshold, gapMm } = options;

  // TSPL2 uses 0 = black, 1 = white (invertBits: true)
  const bitmap = canvasTo1BitBitmap(sourceCanvas, {
    ditherMode,
    threshold,
    invertBits: true,
  });

  const widthMm = (doc.widthIn * MM_PER_INCH).toFixed(1);
  const heightMm = (doc.heightIn * MM_PER_INCH).toFixed(1);
  const safeGap = Math.max(0, gapMm).toFixed(1);
  const safeCopies = Math.max(1, Math.min(999, Math.round(copies)));

  const encoder = new TextEncoder();
  const header = encoder.encode(
    `SIZE ${widthMm} mm, ${heightMm} mm\r\n` +
      `GAP ${safeGap} mm, 0 mm\r\n` +
      `DIRECTION 1\r\n` +
      `CLS\r\n` +
      `BITMAP 0,0,${bitmap.widthBytes},${bitmap.heightDots},0,`
  );
  const footer = encoder.encode(`\r\nPRINT ${safeCopies},1\r\n`);

  const out = new Uint8Array(header.length + bitmap.data.length + footer.length);
  out.set(header, 0);
  out.set(bitmap.data, header.length);
  out.set(footer, header.length + bitmap.data.length);
  return out;
}
