import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import type { BarcodeLayer, QrLayer } from '../types/editor';

export interface CodeGenResult {
  dataUrl: string | null;
  error: string | null;
}

export function generateBarcodeDataUrl(
  layer: Pick<
    BarcodeLayer,
    'value' | 'format' | 'displayValue' | 'fontSizePt' | 'lineColor' | 'background' | 'marginPx'
  >,
  targetPxW = 480,
  targetPxH = 160
): CodeGenResult {
  const value = (layer.value || '').trim();
  if (!value) {
    return { dataUrl: null, error: 'Barcode value is empty' };
  }

  try {
    const canvas = document.createElement('canvas');
    const safeH = Math.max(40, Math.round(targetPxH * (layer.displayValue ? 0.68 : 0.88)));
    const safeFontSize = Math.max(10, Math.round(layer.fontSizePt * (targetPxW / 240) * 0.95));

    JsBarcode(canvas, value, {
      format: layer.format,
      displayValue: layer.displayValue,
      fontSize: safeFontSize,
      font: '"JetBrains Mono", "Consolas", monospace',
      lineColor: layer.lineColor || '#000000',
      background: layer.background === 'transparent' ? 'rgba(0,0,0,0)' : (layer.background || '#ffffff'),
      margin: Math.max(0, layer.marginPx ?? 4),
      width: Math.max(1.5, Math.min(4, targetPxW / 180)),
      height: safeH,
      textMargin: 2,
    });

    return { dataUrl: canvas.toDataURL('image/png'), error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : `Invalid ${layer.format} value`;
    return { dataUrl: null, error: msg };
  }
}

export async function generateQrDataUrl(
  layer: Pick<QrLayer, 'value' | 'errorCorrectionLevel' | 'darkColor' | 'lightColor' | 'quietZone'>,
  sizePx = 320
): Promise<CodeGenResult> {
  const value = layer.value || '';
  if (!value.trim()) {
    return { dataUrl: null, error: 'QR value is empty' };
  }

  try {
    const dataUrl = await QRCode.toDataURL(value, {
      errorCorrectionLevel: layer.errorCorrectionLevel || 'M',
      margin: Math.max(0, Math.min(8, layer.quietZone ?? 1)),
      width: Math.max(64, Math.min(1024, Math.round(sizePx))),
      color: {
        dark: layer.darkColor || '#000000',
        light: layer.lightColor === 'transparent' ? '#00000000' : (layer.lightColor || '#ffffff'),
      },
    });
    return { dataUrl, error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid QR code value';
    return { dataUrl: null, error: msg };
  }
}
