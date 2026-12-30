import type {
  BarcodeLayer,
  DitherMode,
  DocumentConfig,
  ImageLayer,
  Layer,
  LineLayer,
  QrLayer,
  ShapeLayer,
  TableLayer,
  TextLayer,
} from '../types/editor';
import { ptToCanvasPx } from './units';
import { applyImageAdjustmentsAndDither } from './dither';
import { generateBarcodeDataUrl, generateQrDataUrl } from './codeGenerators';
import { computeTableTotals } from './tableTotals';

export interface RenderOptions {
  dpi?: number;
  thermalPreview?: boolean;
  ditherMode?: DitherMode;
  threshold?: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = (text || '').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

function wrapTextWithBreakWord(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = (text || '').split('\n');
  const lines: string[] = [];
  const safeMaxW = Math.max(1, maxWidth);

  const breakLongWord = (word: string): string[] => {
    const chunks: string[] = [];
    let part = '';
    for (const ch of word) {
      const next = part + ch;
      if (ctx.measureText(next).width <= safeMaxW || !part) {
        part = next;
      } else {
        chunks.push(part);
        part = ch;
      }
    }
    if (part) chunks.push(part);
    return chunks.length ? chunks : [''];
  };

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= safeMaxW) {
        current = test;
      } else if (ctx.measureText(word).width > safeMaxW) {
        if (current) {
          lines.push(current);
          current = '';
        }
        const parts = breakLongWord(word);
        for (let p = 0; p < parts.length - 1; p++) {
          lines.push(parts[p]);
        }
        current = parts[parts.length - 1];
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: TextLayer, w: number, h: number, dpi: number) {
  const pad = ptToCanvasPx(layer.paddingPt || 0, dpi);
  const radius = ptToCanvasPx(layer.borderRadiusPt || 0, dpi);

  if (layer.backgroundColor && layer.backgroundColor !== 'transparent') {
    ctx.fillStyle = layer.backgroundColor;
    drawRoundedRectPath(ctx, -w / 2, -h / 2, w, h, radius);
    ctx.fill();
  }

  const fontSize = ptToCanvasPx(layer.fontSizePt, dpi);
  const style = layer.italic ? 'italic' : 'normal';
  ctx.font = `${style} ${layer.fontWeight} ${fontSize}px ${layer.fontFamily}`;
  ctx.fillStyle = layer.color || '#000000';
  ctx.textBaseline = 'top';

  const letterSpacingPx = ptToCanvasPx(layer.letterSpacingPt || 0, dpi);
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacingPx}px`;
  }

  const innerW = Math.max(4, w - pad * 2);
  const lines = wrapTextLines(ctx, layer.text, innerW);
  const lineH = fontSize * (layer.lineHeight || 1.2);
  const startY = -h / 2 + pad;

  ctx.save();
  drawRoundedRectPath(ctx, -w / 2, -h / 2, w, h, radius);
  ctx.clip();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const y = startY + i * lineH;
    let x = -w / 2 + pad;
    if (layer.align === 'center') {
      ctx.textAlign = 'center';
      x = 0;
    } else if (layer.align === 'right') {
      ctx.textAlign = 'right';
      x = w / 2 - pad;
    } else {
      ctx.textAlign = 'left';
    }

    ctx.fillText(line, x, y);

    if (layer.underline && line.length > 0) {
      const metrics = ctx.measureText(line);
      const lineW = metrics.width;
      let ux = x;
      if (layer.align === 'center') ux = x - lineW / 2;
      else if (layer.align === 'right') ux = x - lineW;
      ctx.strokeStyle = layer.color || '#000000';
      ctx.lineWidth = Math.max(1, fontSize * 0.07);
      ctx.beginPath();
      ctx.moveTo(ux, y + fontSize * 1.04);
      ctx.lineTo(ux + lineW, y + fontSize * 1.04);
      ctx.stroke();
    }
  }

  ctx.restore();
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  }
}

async function drawBarcodeLayer(
  ctx: CanvasRenderingContext2D,
  layer: BarcodeLayer,
  w: number,
  h: number
) {
  if (layer.background && layer.background !== 'transparent') {
    ctx.fillStyle = layer.background;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  const res = generateBarcodeDataUrl(layer, Math.max(120, Math.round(w)), Math.max(48, Math.round(h)));
  if (!res.dataUrl) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Invalid Barcode', 0, 0);
    return;
  }
  const img = await loadImage(res.dataUrl);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.imageSmoothingEnabled = true;
}

async function drawQrLayer(ctx: CanvasRenderingContext2D, layer: QrLayer, w: number, h: number) {
  const size = Math.max(64, Math.round(Math.min(w, h)));
  const res = await generateQrDataUrl(layer, size);
  if (!res.dataUrl) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    return;
  }
  const img = await loadImage(res.dataUrl);
  if (layer.lightColor && layer.lightColor !== 'transparent') {
    ctx.fillStyle = layer.lightColor;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  const drawSize = Math.min(w, h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.imageSmoothingEnabled = true;
}

async function drawImageLayer(ctx: CanvasRenderingContext2D, layer: ImageLayer, w: number, h: number) {
  if (!layer.src) return;
  let img: HTMLImageElement;
  try {
    img = await loadImage(layer.src);
  } catch {
    return;
  }

  const off = document.createElement('canvas');
  const ow = Math.max(1, Math.round(w));
  const oh = Math.max(1, Math.round(h));
  off.width = ow;
  off.height = oh;
  const octx = off.getContext('2d')!;
  octx.clearRect(0, 0, ow, oh);

  if (layer.fit === 'fill') {
    octx.drawImage(img, 0, 0, ow, oh);
  } else {
    const imgRatio = img.width / img.height;
    const boxRatio = ow / oh;
    let dw = ow;
    let dh = oh;
    if (layer.fit === 'contain') {
      if (imgRatio > boxRatio) {
        dh = ow / imgRatio;
      } else {
        dw = oh * imgRatio;
      }
    } else {
      // cover
      if (imgRatio > boxRatio) {
        dw = oh * imgRatio;
      } else {
        dh = ow / imgRatio;
      }
    }
    const dx = (ow - dw) / 2;
    const dy = (oh - dh) / 2;
    octx.drawImage(img, dx, dy, dw, dh);
  }

  const needsProcess =
    layer.brightness !== 0 ||
    layer.contrast !== 0 ||
    layer.invert ||
    layer.ditherMode !== 'grayscale';

  if (needsProcess) {
    const imageData = octx.getImageData(0, 0, ow, oh);
    applyImageAdjustmentsAndDither(imageData, {
      brightness: layer.brightness,
      contrast: layer.contrast,
      invert: layer.invert,
      ditherMode: layer.ditherMode,
      threshold: layer.threshold,
    });
    octx.putImageData(imageData, 0, 0);
  }

  ctx.drawImage(off, -w / 2, -h / 2, w, h);
}

function drawShapeLayer(
  ctx: CanvasRenderingContext2D,
  layer: ShapeLayer,
  w: number,
  h: number,
  dpi: number
) {
  const sw = ptToCanvasPx(layer.strokeWidthPt || 0, dpi);
  const radius = ptToCanvasPx(layer.borderRadiusPt || 0, dpi);
  const inset = sw / 2;
  const dw = Math.max(1, w - sw);
  const dh = Math.max(1, h - sw);

  ctx.beginPath();
  if (layer.shape === 'ellipse') {
    ctx.ellipse(0, 0, dw / 2, dh / 2, 0, 0, Math.PI * 2);
  } else {
    drawRoundedRectPath(ctx, -w / 2 + inset, -h / 2 + inset, dw, dh, radius);
  }

  if (layer.fill && layer.fill !== 'transparent') {
    ctx.fillStyle = layer.fill;
    ctx.fill();
  }

  if (layer.stroke && layer.stroke !== 'transparent' && sw > 0) {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = sw;
    if (layer.strokeStyle === 'dashed') ctx.setLineDash([sw * 3.5, sw * 2.5]);
    else if (layer.strokeStyle === 'dotted') ctx.setLineDash([sw * 1.1, sw * 2]);
    else ctx.setLineDash([]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawLineLayer(
  ctx: CanvasRenderingContext2D,
  layer: LineLayer,
  w: number,
  h: number,
  dpi: number
) {
  const sw = Math.max(1, ptToCanvasPx(layer.strokeWidthPt || 1, dpi));
  ctx.strokeStyle = layer.stroke || '#000000';
  ctx.lineWidth = sw;

  if (layer.strokeStyle === 'dashed') ctx.setLineDash([sw * 4, sw * 3]);
  else if (layer.strokeStyle === 'dotted') ctx.setLineDash([sw * 1.1, sw * 2.2]);
  else ctx.setLineDash([]);

  const drawSingle = (offset: number) => {
    ctx.beginPath();
    if (layer.orientation === 'vertical') {
      ctx.moveTo(offset, -h / 2);
      ctx.lineTo(offset, h / 2);
    } else {
      ctx.moveTo(-w / 2, offset);
      ctx.lineTo(w / 2, offset);
    }
    ctx.stroke();
  };

  if (layer.strokeStyle === 'double') {
    ctx.setLineDash([]);
    const gap = Math.max(sw * 1.4, 2);
    drawSingle(-gap);
    drawSingle(gap);
  } else {
    drawSingle(0);
  }
  ctx.setLineDash([]);
}

function drawTableLayer(
  ctx: CanvasRenderingContext2D,
  layer: TableLayer,
  w: number,
  h: number,
  dpi: number
) {
  const fontSize = ptToCanvasPx(layer.fontSizePt, dpi);
  const smallSize = fontSize * 0.92;
  const lineH = fontSize * 1.45;
  const left = -w / 2;
  const right = w / 2;
  let y = -h / 2 + fontSize * 0.15;

  const colQtyX = left + w * 0.56;
  const colPriceX = right;

  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();

  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.textBaseline = 'top';

  if (layer.showHeader) {
    ctx.font = `700 ${smallSize}px ${layer.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText('ITEM', left, y);
    ctx.textAlign = 'right';
    ctx.fillText('QTY', colQtyX + w * 0.08, y);
    ctx.fillText('AMT', colPriceX, y);
    y += lineH;
    if (layer.showDivider) {
      ctx.lineWidth = Math.max(1, ptToCanvasPx(0.8, dpi));
      ctx.setLineDash([ptToCanvasPx(2.5, dpi), ptToCanvasPx(2, dpi)]);
      ctx.beginPath();
      ctx.moveTo(left, y - fontSize * 0.25);
      ctx.lineTo(right, y - fontSize * 0.25);
      ctx.stroke();
      ctx.setLineDash([]);
      y += fontSize * 0.2;
    }
  }

  ctx.font = `500 ${fontSize}px ${layer.fontFamily}`;
  for (const item of layer.items) {
    const isItemNA = Boolean(layer.priceNA || item.priceNA);
    const amt = (Number(item.qty) || 0) * (Number(item.price) || 0);

    ctx.textAlign = 'left';
    const maxNameW = w * 0.56 - ptToCanvasPx(3, dpi);
    const nameLines = wrapTextWithBreakWord(ctx, item.name || 'Item', maxNameW);
    for (let i = 0; i < nameLines.length; i++) {
      ctx.fillText(nameLines[i], left, y + i * lineH);
    }

    ctx.textAlign = 'right';
    ctx.fillText(`${item.qty}`, colQtyX + w * 0.08, y);
    ctx.fillText(isItemNA ? 'N/A' : `${layer.currency}${amt.toFixed(2)}`, colPriceX, y);
    y += Math.max(1, nameLines.length) * lineH;
  }

  if (layer.showTotals) {
    if (layer.showDivider) {
      ctx.lineWidth = Math.max(1, ptToCanvasPx(0.8, dpi));
      ctx.setLineDash([ptToCanvasPx(2.5, dpi), ptToCanvasPx(2, dpi)]);
      ctx.beginPath();
      ctx.moveTo(left, y + fontSize * 0.05);
      ctx.lineTo(right, y + fontSize * 0.05);
      ctx.stroke();
      ctx.setLineDash([]);
      y += fontSize * 0.45;
    }

    const { subtotalText, taxText, totalText } = computeTableTotals(layer);

    ctx.font = `500 ${smallSize}px ${layer.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText('Subtotal', left, y);
    ctx.textAlign = 'right';
    ctx.fillText(subtotalText, colPriceX, y);
    y += lineH * 0.92;

    if (layer.taxRate > 0) {
      ctx.textAlign = 'left';
      ctx.fillText(`Tax (${layer.taxRate}%)`, left, y);
      ctx.textAlign = 'right';
      ctx.fillText(taxText, colPriceX, y);
      y += lineH * 0.95;
    }

    ctx.lineWidth = Math.max(1.5, ptToCanvasPx(1.2, dpi));
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    y += fontSize * 0.3;

    ctx.font = `800 ${fontSize * 1.18}px ${layer.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL', left, y);
    ctx.textAlign = 'right';
    ctx.fillText(totalText, colPriceX, y);
  }

  ctx.restore();
}

export async function renderDocumentToCanvas(
  doc: DocumentConfig,
  layers: Layer[],
  options: RenderOptions = {}
): Promise<HTMLCanvasElement> {
  const dpi = options.dpi ?? doc.dpi;
  const widthPx = Math.max(1, Math.round(doc.widthIn * dpi));
  const heightPx = Math.max(1, Math.round(doc.heightIn * dpi));

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d')!;

  // Base paper background
  ctx.fillStyle = doc.backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Wait for custom fonts if available
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font loading errors
    }
  }

  // Render layers bottom-to-top
  for (const layer of layers) {
    if (!layer.visible) continue;
    const x = layer.x * dpi;
    const y = layer.y * dpi;
    const w = Math.max(1, layer.width * dpi);
    const h = Math.max(1, layer.height * dpi);
    const cx = x + w / 2;
    const cy = y + h / 2;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity ?? 1));
    ctx.translate(cx, cy);
    if (layer.rotation) {
      ctx.rotate((layer.rotation * Math.PI) / 180);
    }

    switch (layer.type) {
      case 'text':
        drawTextLayer(ctx, layer, w, h, dpi);
        break;
      case 'barcode':
        await drawBarcodeLayer(ctx, layer, w, h);
        break;
      case 'qr':
        await drawQrLayer(ctx, layer, w, h);
        break;
      case 'image':
        await drawImageLayer(ctx, layer, w, h);
        break;
      case 'shape':
        drawShapeLayer(ctx, layer, w, h, dpi);
        break;
      case 'line':
        drawLineLayer(ctx, layer, w, h, dpi);
        break;
      case 'table':
        drawTableLayer(ctx, layer, w, h, dpi);
        break;
    }

    ctx.restore();
  }

  if (options.thermalPreview) {
    const imgData = ctx.getImageData(0, 0, widthPx, heightPx);
    applyImageAdjustmentsAndDither(imgData, {
      ditherMode: options.ditherMode ?? 'threshold',
      threshold: options.threshold ?? 160,
    });
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}
