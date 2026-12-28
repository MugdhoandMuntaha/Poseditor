import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BarcodeLayer,
  ImageLayer,
  Layer,
  LineLayer,
  QrLayer,
  ShapeLayer,
  TableLayer,
  TextLayer,
} from '../types/editor';
import { inToScreenPx, ptToScreenPx } from '../utils/units';
import { generateBarcodeDataUrl, generateQrDataUrl } from '../utils/codeGenerators';
import { applyImageAdjustmentsAndDither } from '../utils/dither';

const BarcodeVisual: React.FC<{ layer: BarcodeLayer; zoom: number }> = ({ layer, zoom }) => {
  const result = useMemo(() => {
    const pxW = Math.max(120, Math.round(inToScreenPx(layer.width, 2)));
    const pxH = Math.max(48, Math.round(inToScreenPx(layer.height, 2)));
    return generateBarcodeDataUrl(layer, pxW, pxH);
  }, [
    layer.value,
    layer.format,
    layer.displayValue,
    layer.fontSizePt,
    layer.lineColor,
    layer.background,
    layer.marginPx,
    layer.width,
    layer.height,
  ]);

  if (!result.dataUrl) {
    return (
      <div className="w-full h-full border border-dashed border-red-500 bg-red-50 flex items-center justify-center p-1 text-center">
        <span className="text-red-600 font-medium leading-tight" style={{ fontSize: `${Math.max(8, ptToScreenPx(6, zoom))}px` }}>
          {result.error || 'Invalid barcode'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={result.dataUrl}
      alt={layer.value}
      draggable={false}
      className="w-full h-full object-fill pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

const QrVisual: React.FC<{ layer: QrLayer }> = ({ layer }) => {
  const [state, setState] = useState<{ dataUrl: string | null; error: string | null }>({
    dataUrl: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    generateQrDataUrl(layer, 320).then((res) => {
      if (active) setState(res);
    });
    return () => {
      active = false;
    };
  }, [
    layer.value,
    layer.errorCorrectionLevel,
    layer.darkColor,
    layer.lightColor,
    layer.quietZone,
  ]);

  if (!state.dataUrl) {
    return (
      <div className="w-full h-full border border-dashed border-zinc-400 flex items-center justify-center bg-white text-[10px] text-red-500 text-center p-1">
        {state.error || 'QR'}
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex items-center justify-center"
      style={{ backgroundColor: layer.lightColor === 'transparent' ? 'transparent' : layer.lightColor }}
    >
      <img
        src={state.dataUrl}
        alt={layer.value}
        draggable={false}
        className="w-full h-full object-contain pointer-events-none select-none"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
};

const ImageVisual: React.FC<{ layer: ImageLayer; zoom: number }> = ({ layer, zoom }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layer.src) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const targetW = Math.max(24, Math.min(900, Math.round(inToScreenPx(layer.width, Math.max(1.5, zoom)))));
      const targetH = Math.max(24, Math.min(900, Math.round(inToScreenPx(layer.height, Math.max(1.5, zoom)))));
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, targetW, targetH);

      if (layer.fit === 'fill') {
        ctx.drawImage(img, 0, 0, targetW, targetH);
      } else {
        const imgR = img.width / img.height;
        const boxR = targetW / targetH;
        let dw = targetW;
        let dh = targetH;
        if (layer.fit === 'contain') {
          if (imgR > boxR) dh = targetW / imgR;
          else dw = targetH * imgR;
        } else {
          if (imgR > boxR) dw = targetH * imgR;
          else dh = targetW / imgR;
        }
        ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
      }

      if (
        layer.brightness !== 0 ||
        layer.contrast !== 0 ||
        layer.invert ||
        layer.ditherMode !== 'grayscale'
      ) {
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        applyImageAdjustmentsAndDither(imgData, {
          brightness: layer.brightness,
          contrast: layer.contrast,
          invert: layer.invert,
          ditherMode: layer.ditherMode,
          threshold: layer.threshold,
        });
        ctx.putImageData(imgData, 0, 0);
      }
    };
    img.src = layer.src;
  }, [
    layer.src,
    layer.fit,
    layer.brightness,
    layer.contrast,
    layer.threshold,
    layer.ditherMode,
    layer.invert,
    layer.width,
    layer.height,
    zoom,
  ]);

  if (!layer.src) {
    return (
      <div className="w-full h-full border border-dashed border-zinc-400 bg-zinc-100 flex items-center justify-center text-[10px] text-zinc-500">
        No Image
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block pointer-events-none"
      style={{ imageRendering: layer.ditherMode === 'grayscale' ? 'auto' : 'pixelated' }}
    />
  );
};

const ShapeVisual: React.FC<{ layer: ShapeLayer; zoom: number }> = ({ layer, zoom }) => {
  const sw = ptToScreenPx(layer.strokeWidthPt || 0, zoom);
  const radius = ptToScreenPx(layer.borderRadiusPt || 0, zoom);
  return (
    <div
      className="w-full h-full pointer-events-none"
      style={{
        backgroundColor: layer.fill === 'transparent' ? 'transparent' : layer.fill,
        borderColor: layer.stroke === 'transparent' ? 'transparent' : layer.stroke,
        borderWidth: sw > 0 && layer.stroke !== 'transparent' ? `${sw}px` : 0,
        borderStyle: layer.strokeStyle,
        borderRadius: layer.shape === 'ellipse' ? '9999px' : `${radius}px`,
      }}
    />
  );
};

const LineVisual: React.FC<{ layer: LineLayer; zoom: number }> = ({ layer, zoom }) => {
  const sw = Math.max(1, ptToScreenPx(layer.strokeWidthPt || 1, zoom));
  const isVert = layer.orientation === 'vertical';

  if (layer.strokeStyle === 'double') {
    const gap = Math.max(2, sw * 1.4);
    return (
      <div className="w-full h-full flex items-center justify-center pointer-events-none">
        {isVert ? (
          <div className="h-full flex" style={{ gap: `${gap}px` }}>
            <div className="h-full" style={{ width: `${sw}px`, backgroundColor: layer.stroke }} />
            <div className="h-full" style={{ width: `${sw}px`, backgroundColor: layer.stroke }} />
          </div>
        ) : (
          <div className="w-full flex flex-col" style={{ gap: `${gap}px` }}>
            <div className="w-full" style={{ height: `${sw}px`, backgroundColor: layer.stroke }} />
            <div className="w-full" style={{ height: `${sw}px`, backgroundColor: layer.stroke }} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center pointer-events-none">
      {isVert ? (
        <div
          className="h-full"
          style={{
            borderLeftWidth: `${sw}px`,
            borderLeftStyle: layer.strokeStyle,
            borderLeftColor: layer.stroke,
          }}
        />
      ) : (
        <div
          className="w-full"
          style={{
            borderTopWidth: `${sw}px`,
            borderTopStyle: layer.strokeStyle,
            borderTopColor: layer.stroke,
          }}
        />
      )}
    </div>
  );
};

const TableVisual: React.FC<{ layer: TableLayer; zoom: number }> = ({ layer, zoom }) => {
  const fs = ptToScreenPx(layer.fontSizePt, zoom);
  const subtotal = layer.items.reduce(
    (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.price) || 0),
    0
  );
  const tax = subtotal * ((Number(layer.taxRate) || 0) / 100);
  const total = subtotal + tax;

  return (
    <div
      className="w-full h-full overflow-hidden text-black pointer-events-none"
      style={{
        fontFamily: layer.fontFamily,
        fontSize: `${fs}px`,
        lineHeight: 1.45,
      }}
    >
      {layer.showHeader && (
        <div
          className={`flex font-bold pb-0.5 ${
            layer.showDivider ? 'border-b border-dashed border-black mb-1' : ''
          }`}
          style={{ fontSize: `${fs * 0.92}px` }}
        >
          <span className="flex-1 truncate">ITEM</span>
          <span className="w-[16%] text-right">QTY</span>
          <span className="w-[28%] text-right">AMT</span>
        </div>
      )}
      {layer.items.map((item) => (
        <div key={item.id} className="flex items-baseline font-medium">
          <span className="flex-1 truncate pr-1">{item.name}</span>
          <span className="w-[16%] text-right tabular-nums">{item.qty}</span>
          <span className="w-[28%] text-right tabular-nums">
            {layer.currency}
            {((Number(item.qty) || 0) * (Number(item.price) || 0)).toFixed(2)}
          </span>
        </div>
      ))}
      {layer.showTotals && (
        <div className={layer.showDivider ? 'border-t border-dashed border-black mt-1 pt-1' : 'mt-1'}>
          <div className="flex justify-between" style={{ fontSize: `${fs * 0.92}px` }}>
            <span>Subtotal</span>
            <span className="tabular-nums">
              {layer.currency}
              {subtotal.toFixed(2)}
            </span>
          </div>
          {layer.taxRate > 0 && (
            <div className="flex justify-between" style={{ fontSize: `${fs * 0.92}px` }}>
              <span>Tax ({layer.taxRate}%)</span>
              <span className="tabular-nums">
                {layer.currency}
                {tax.toFixed(2)}
              </span>
            </div>
          )}
          <div
            className="flex justify-between font-extrabold border-t border-black mt-1 pt-0.5"
            style={{ fontSize: `${fs * 1.18}px`, borderTopWidth: `${Math.max(1, ptToScreenPx(1.2, zoom))}px` }}
          >
            <span>TOTAL</span>
            <span className="tabular-nums">
              {layer.currency}
              {total.toFixed(2)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

interface LayerRendererProps {
  layer: Layer;
  zoom: number;
  isEditingText: boolean;
  onChangeText: (text: string) => void;
  onFinishEditText: () => void;
}

export const LayerRenderer: React.FC<LayerRendererProps> = ({
  layer,
  zoom,
  isEditingText,
  onChangeText,
  onFinishEditText,
}) => {
  switch (layer.type) {
    case 'text': {
      const t = layer as TextLayer;
      const style: React.CSSProperties = {
        fontFamily: t.fontFamily,
        fontSize: `${ptToScreenPx(t.fontSizePt, zoom)}px`,
        fontWeight: t.fontWeight,
        fontStyle: t.italic ? 'italic' : 'normal',
        textDecoration: t.underline ? 'underline' : 'none',
        textAlign: t.align,
        lineHeight: t.lineHeight,
        letterSpacing: `${ptToScreenPx(t.letterSpacingPt || 0, zoom)}px`,
        color: t.color,
        backgroundColor: t.backgroundColor === 'transparent' ? 'transparent' : t.backgroundColor,
        padding: `${ptToScreenPx(t.paddingPt || 0, zoom)}px`,
        borderRadius: `${ptToScreenPx(t.borderRadiusPt || 0, zoom)}px`,
      };

      if (isEditingText) {
        return (
          <textarea
            autoFocus
            value={t.text}
            onChange={(e) => onChangeText(e.target.value)}
            onBlur={onFinishEditText}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') onFinishEditText();
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full h-full resize-none outline-none border-none overflow-hidden"
            style={style}
          />
        );
      }

      return (
        <div
          className="w-full h-full overflow-hidden whitespace-pre-wrap break-words pointer-events-none"
          style={style}
        >
          {t.text}
        </div>
      );
    }
    case 'barcode':
      return <BarcodeVisual layer={layer} zoom={zoom} />;
    case 'qr':
      return <QrVisual layer={layer} />;
    case 'image':
      return <ImageVisual layer={layer} zoom={zoom} />;
    case 'shape':
      return <ShapeVisual layer={layer} zoom={zoom} />;
    case 'line':
      return <LineVisual layer={layer} zoom={zoom} />;
    case 'table':
      return <TableVisual layer={layer} zoom={zoom} />;
  }
};
