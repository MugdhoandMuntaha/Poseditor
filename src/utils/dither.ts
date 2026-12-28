import type { DitherMode } from '../types/editor';

export interface DitherOptions {
  brightness?: number; // -100..100
  contrast?: number; // -100..100
  invert?: boolean;
  ditherMode?: DitherMode;
  threshold?: number; // 0..255
}

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Applies brightness, contrast, optional inversion, and thermal dithering
 * directly to an ImageData object in place.
 */
export function applyImageAdjustmentsAndDither(
  imageData: ImageData,
  options: DitherOptions = {}
): ImageData {
  const {
    brightness = 0,
    contrast = 0,
    invert = false,
    ditherMode = 'floyd-steinberg',
    threshold = 128,
  } = options;

  const { data, width, height } = imageData;
  const lum = new Float32Array(width * height);

  // Contrast factor (-100..100)
  const cVal = contrast * 2.55;
  const contrastFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const brightOffset = brightness * 2.55;

  // Step 1: Convert to adjusted grayscale luminance (alpha blended onto white paper)
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const a = data[idx + 3] / 255;
    let r = data[idx] * a + 255 * (1 - a);
    let g = data[idx + 1] * a + 255 * (1 - a);
    let b = data[idx + 2] * a + 255 * (1 - a);

    r = contrastFactor * (r + brightOffset - 128) + 128;
    g = contrastFactor * (g + brightOffset - 128) + 128;
    b = contrastFactor * (b + brightOffset - 128) + 128;

    let y = 0.299 * r + 0.587 * g + 0.114 * b;
    if (y < 0) y = 0;
    if (y > 255) y = 255;
    if (invert) y = 255 - y;
    lum[i] = y;
  }

  // Step 2: Apply selected thermal mode
  if (ditherMode === 'grayscale') {
    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      const v = clampByte(lum[i]);
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
    return imageData;
  }

  if (ditherMode === 'threshold') {
    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      const v = lum[i] < threshold ? 0 : 255;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
    return imageData;
  }

  if (ditherMode === 'ordered') {
    const bias = (threshold - 128) * 0.85;
    for (let y = 0; y < height; y++) {
      const row = BAYER_4X4[y & 3];
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        const bayerThreshold = ((row[x & 3] + 0.5) / 16) * 255;
        const v = lum[p] - bias < bayerThreshold ? 0 : 255;
        const idx = p * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    return imageData;
  }

  if (ditherMode === 'atkinson') {
    const buf = lum;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        const oldVal = buf[p];
        const newVal = oldVal < threshold ? 0 : 255;
        const err = (oldVal - newVal) / 8;
        buf[p] = newVal;

        if (x + 1 < width) buf[p + 1] += err;
        if (x + 2 < width) buf[p + 2] += err;
        if (y + 1 < height) {
          if (x - 1 >= 0) buf[p + width - 1] += err;
          buf[p + width] += err;
          if (x + 1 < width) buf[p + width + 1] += err;
        }
        if (y + 2 < height) {
          buf[p + width * 2] += err;
        }

        const idx = p * 4;
        data[idx] = newVal;
        data[idx + 1] = newVal;
        data[idx + 2] = newVal;
        data[idx + 3] = 255;
      }
    }
    return imageData;
  }

  // Default: Floyd-Steinberg
  const buf = lum;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const oldVal = buf[p];
      const newVal = oldVal < threshold ? 0 : 255;
      const err = oldVal - newVal;
      buf[p] = newVal;

      if (x + 1 < width) buf[p + 1] += err * (7 / 16);
      if (y + 1 < height) {
        if (x - 1 >= 0) buf[p + width - 1] += err * (3 / 16);
        buf[p + width] += err * (5 / 16);
        if (x + 1 < width) buf[p + width + 1] += err * (1 / 16);
      }

      const idx = p * 4;
      data[idx] = newVal;
      data[idx + 1] = newVal;
      data[idx + 2] = newVal;
      data[idx + 3] = 255;
    }
  }
  return imageData;
}

export interface Bitmap1Bit {
  widthDots: number;
  heightDots: number;
  widthBytes: number;
  data: Uint8Array;
}

/**
 * Converts an HTMLCanvasElement to a packed 1-bit monochrome bitmap.
 * - invertBits = false (ESC/POS GS v 0): bit 1 = black dot, bit 0 = white dot
 * - invertBits = true  (TSPL2 BITMAP):   bit 0 = black dot, bit 1 = white dot
 */
export function canvasTo1BitBitmap(
  canvas: HTMLCanvasElement,
  options: {
    ditherMode?: DitherMode;
    threshold?: number;
    invertBits?: boolean;
  } = {}
): Bitmap1Bit {
  const { ditherMode = 'threshold', threshold = 160, invertBits = false } = options;

  const widthDots = canvas.width;
  const heightDots = canvas.height;
  const widthBytes = Math.ceil(widthDots / 8);

  const tmp = document.createElement('canvas');
  tmp.width = widthDots;
  tmp.height = heightDots;
  const ctx = tmp.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthDots, heightDots);
  ctx.drawImage(canvas, 0, 0);

  const imageData = ctx.getImageData(0, 0, widthDots, heightDots);
  const modeForBitmap: DitherMode = ditherMode === 'grayscale' ? 'floyd-steinberg' : ditherMode;
  applyImageAdjustmentsAndDither(imageData, {
    ditherMode: modeForBitmap,
    threshold,
  });

  const pixels = imageData.data;
  const out = new Uint8Array(widthBytes * heightDots);
  if (invertBits) {
    out.fill(0xff); // TSPL2: 1 = white
  }

  for (let y = 0; y < heightDots; y++) {
    const rowOffset = y * widthBytes;
    for (let x = 0; x < widthDots; x++) {
      const idx = (y * widthDots + x) * 4;
      const isBlack = pixels[idx] < 128;
      if (isBlack) {
        const byteIndex = rowOffset + (x >> 3);
        const mask = 0x80 >> (x & 7);
        if (invertBits) {
          out[byteIndex] &= ~mask; // TSPL2: 0 = black
        } else {
          out[byteIndex] |= mask; // ESC/POS: 1 = black
        }
      }
    }
  }

  return { widthDots, heightDots, widthBytes, data: out };
}
