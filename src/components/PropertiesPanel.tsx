import React, { useRef } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  Bold,
  Italic,
  Plus,
  RotateCw,
  Trash2,
  Underline,
  Upload,
} from 'lucide-react';
import type {
  AlignMode,
  BarcodeFormat,
  BarcodeLayer,
  DitherMode,
  DistributeMode,
  DocumentConfig,
  ImageLayer,
  Layer,
  LineLayer,
  QrErrorLevel,
  QrLayer,
  ShapeLayer,
  TableLayer,
  TextLayer,
  UnitType,
} from '../types/editor';
import { FONT_OPTIONS } from '../types/editor';
import { inToUnit, makeId, roundTo, unitToIn } from '../utils/units';

interface PropertiesPanelProps {
  doc: DocumentConfig;
  layers: Layer[];
  selectedIds: string[];
  onUpdateDoc: (patch: Partial<DocumentConfig>) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>, recordHistory?: boolean) => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (mode: DistributeMode) => void;
}

const inputCls =
  'w-full bg-[#18181b] border border-[#36363e] focus:border-blue-500 rounded px-2 py-1 text-[11px] text-zinc-100 outline-none';
const labelCls = 'text-[10px] uppercase tracking-wider text-zinc-400 font-medium';

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  doc,
  layers,
  selectedIds,
  onUpdateDoc,
  onUpdateLayer,
  onAlign,
  onDistribute,
}) => {
  const replaceImgRef = useRef<HTMLInputElement>(null);
  const selectedLayers = layers.filter((l) => selectedIds.includes(l.id));
  const layer = selectedLayers.length === 1 ? selectedLayers[0] : null;

  const handleReplaceImage = (file: File) => {
    if (!layer || layer.type !== 'image') return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateLayer(layer.id, { src: reader.result } as Partial<ImageLayer>);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col min-h-0 h-[58%] border-b border-[#323238]">
      <div className="h-8 px-3 bg-[#252529] border-b border-[#323238] flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
          {layer
            ? `${layer.type.toUpperCase()} Properties`
            : selectedLayers.length > 1
              ? `${selectedLayers.length} Layers Selected`
              : 'Document Setup'}
        </span>
        {layer && (
          <span className="text-[10px] font-mono text-zinc-500 truncate max-w-[100px]">
            {layer.name}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3.5 text-[11px]">
        {/* DOCUMENT SETTINGS (when nothing selected) */}
        {selectedLayers.length === 0 && (
          <>
            <div className="space-y-1.5">
              <div className={labelCls}>Page Presets</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: '3" × 4" POS', w: 3, h: 4 },
                  { label: '4" × 3" Land', w: 4, h: 3 },
                  { label: '3" × 6" Rcpt', w: 3, h: 6 },
                  { label: '2.25" × 4"', w: 2.25, h: 4 },
                ].map((p) => (
                  <button
                    key={p.label}
                    onClick={() => onUpdateDoc({ widthIn: p.w, heightIn: p.h })}
                    className={`py-1.5 px-2 rounded border text-[11px] font-medium transition ${
                      Math.abs(doc.widthIn - p.w) < 0.01 && Math.abs(doc.heightIn - p.h) < 0.01
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-[#252529] border-[#36363e] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => onUpdateDoc({ widthIn: doc.heightIn, heightIn: doc.widthIn })}
                className="w-full py-1 rounded bg-[#252529] hover:bg-[#2f2f35] border border-[#36363e] text-zinc-300 flex items-center justify-center gap-1.5 text-[11px]"
              >
                <RotateCw className="w-3 h-3" /> Swap Orientation
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className={labelCls}>Width (in)</span>
                <input
                  type="number"
                  step={0.1}
                  min={1}
                  max={8}
                  value={doc.widthIn}
                  onChange={(e) =>
                    onUpdateDoc({ widthIn: Math.max(1, Math.min(8, Number(e.target.value) || 3)) })
                  }
                  className={inputCls}
                />
              </label>
              <label className="space-y-1">
                <span className={labelCls}>Height (in)</span>
                <input
                  type="number"
                  step={0.1}
                  min={1}
                  max={14}
                  value={doc.heightIn}
                  onChange={(e) =>
                    onUpdateDoc({ heightIn: Math.max(1, Math.min(14, Number(e.target.value) || 4)) })
                  }
                  className={inputCls}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className={labelCls}>Thermal DPI</span>
                <select
                  value={doc.dpi}
                  onChange={(e) => onUpdateDoc({ dpi: Number(e.target.value) as 203 | 300 })}
                  className={inputCls}
                >
                  <option value={203}>203 DPI (Standard)</option>
                  <option value={300}>300 DPI (High-Res)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className={labelCls}>Ruler Unit</span>
                <select
                  value={doc.unit}
                  onChange={(e) => onUpdateDoc({ unit: e.target.value as UnitType })}
                  className={inputCls}
                >
                  <option value="in">Inches (in)</option>
                  <option value="mm">Millimeters (mm)</option>
                  <option value="px">Printer Dots (px)</option>
                </select>
              </label>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#323238]">
              <div className={labelCls}>Guides &amp; Snapping</div>
              <label className="flex items-center justify-between text-zinc-300">
                <span>Show Grid</span>
                <input
                  type="checkbox"
                  checked={doc.showGrid}
                  onChange={(e) => onUpdateDoc({ showGrid: e.target.checked })}
                  className="accent-blue-500"
                />
              </label>
              <label className="flex items-center justify-between text-zinc-300">
                <span>Snap to Grid</span>
                <input
                  type="checkbox"
                  checked={doc.snapToGrid}
                  onChange={(e) => onUpdateDoc({ snapToGrid: e.target.checked })}
                  className="accent-blue-500"
                />
              </label>
              <label className="flex items-center justify-between text-zinc-300">
                <span>Smart Magnetic Guides</span>
                <input
                  type="checkbox"
                  checked={doc.showSmartGuides}
                  onChange={(e) => onUpdateDoc({ showSmartGuides: e.target.checked })}
                  className="accent-blue-500"
                />
              </label>
              <label className="flex items-center justify-between text-zinc-300">
                <span>Safe Print Margin</span>
                <input
                  type="checkbox"
                  checked={doc.showSafeMargin}
                  onChange={(e) => onUpdateDoc({ showSafeMargin: e.target.checked })}
                  className="accent-blue-500"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className={labelCls}>Grid (in)</span>
                  <input
                    type="number"
                    step={0.05}
                    min={0.05}
                    max={0.5}
                    value={doc.gridSizeIn}
                    onChange={(e) =>
                      onUpdateDoc({ gridSizeIn: Math.max(0.05, Number(e.target.value) || 0.125) })
                    }
                    className={inputCls}
                  />
                </label>
                <label className="space-y-1">
                  <span className={labelCls}>Margin (in)</span>
                  <input
                    type="number"
                    step={0.02}
                    min={0}
                    max={0.5}
                    value={doc.safeMarginIn}
                    onChange={(e) =>
                      onUpdateDoc({ safeMarginIn: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className={inputCls}
                  />
                </label>
              </div>
              <label className="flex items-center justify-between pt-1 text-zinc-300">
                <span>Paper Color</span>
                <input
                  type="color"
                  value={doc.backgroundColor}
                  onChange={(e) => onUpdateDoc({ backgroundColor: e.target.value })}
                  className="w-7 h-5 bg-transparent border border-[#3a3a42] rounded cursor-pointer"
                />
              </label>
            </div>
          </>
        )}

        {/* ALIGNMENT TOOLS (for 1 or more selected layers) */}
        {selectedLayers.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={labelCls}>
                Align {selectedLayers.length === 1 ? 'to Page' : 'Selection'}
              </span>
              {selectedLayers.length >= 3 && (
                <div className="flex gap-1">
                  <button
                    onClick={() => onDistribute('horizontal')}
                    className="px-1.5 py-0.5 text-[10px] rounded bg-[#27272c] hover:bg-[#34343c] text-zinc-300"
                    title="Distribute Horizontally"
                  >
                    Dist H
                  </button>
                  <button
                    onClick={() => onDistribute('vertical')}
                    className="px-1.5 py-0.5 text-[10px] rounded bg-[#27272c] hover:bg-[#34343c] text-zinc-300"
                    title="Distribute Vertically"
                  >
                    Dist V
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[
                { mode: 'left' as AlignMode, icon: AlignStartHorizontal, title: 'Align Left' },
                { mode: 'centerH' as AlignMode, icon: AlignCenterHorizontal, title: 'Center Horizontally' },
                { mode: 'right' as AlignMode, icon: AlignEndHorizontal, title: 'Align Right' },
                { mode: 'top' as AlignMode, icon: AlignStartVertical, title: 'Align Top' },
                { mode: 'centerV' as AlignMode, icon: AlignCenterVertical, title: 'Center Vertically' },
                { mode: 'bottom' as AlignMode, icon: AlignEndVertical, title: 'Align Bottom' },
              ].map((b) => {
                const Icon = b.icon;
                return (
                  <button
                    key={b.mode}
                    onClick={() => onAlign(b.mode)}
                    title={b.title}
                    className="h-7 rounded bg-[#252529] hover:bg-[#32323a] border border-[#36363e] flex items-center justify-center text-zinc-300"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TRANSFORM CONTROLS (single layer) */}
        {layer && (
          <>
            <div className="space-y-1.5 pt-2 border-t border-[#323238]">
              <div className={labelCls}>Transform ({doc.unit})</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: 'x', label: 'X' },
                    { key: 'y', label: 'Y' },
                    { key: 'width', label: 'W' },
                    { key: 'height', label: 'H' },
                  ] as const
                ).map((field) => {
                  const displayVal = Number(
                    inToUnit(layer[field.key], doc.unit, doc.dpi).toFixed(doc.unit === 'px' ? 0 : 2)
                  );
                  return (
                    <label
                      key={field.key}
                      className="flex items-center bg-[#18181b] border border-[#36363e] focus-within:border-blue-500 rounded px-2 py-1 gap-1.5"
                    >
                      <span className="text-[10px] font-mono text-zinc-500 w-3">{field.label}</span>
                      <input
                        type="number"
                        step={doc.unit === 'in' ? 0.05 : doc.unit === 'mm' ? 1 : 4}
                        value={displayVal}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (Number.isNaN(raw)) return;
                          const inches = roundTo(unitToIn(raw, doc.unit, doc.dpi));
                          const clamped =
                            field.key === 'width' || field.key === 'height'
                              ? Math.max(0.06, inches)
                              : inches;
                          onUpdateLayer(layer.id, { [field.key]: clamped } as Partial<Layer>);
                        }}
                        className="w-full bg-transparent text-[11px] font-mono text-zinc-100 outline-none"
                      />
                    </label>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <label className="flex items-center bg-[#18181b] border border-[#36363e] focus-within:border-blue-500 rounded px-2 py-1 gap-1.5">
                  <span className="text-[10px] font-mono text-zinc-500">°</span>
                  <input
                    type="number"
                    value={layer.rotation}
                    onChange={(e) =>
                      onUpdateLayer(layer.id, { rotation: Number(e.target.value) || 0 })
                    }
                    className="w-full bg-transparent text-[11px] font-mono text-zinc-100 outline-none"
                    title="Rotation (degrees)"
                  />
                </label>
                <div className="flex items-center gap-1.5 px-1">
                  <span className="text-[10px] text-zinc-500">Op</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={layer.opacity}
                    onChange={(e) =>
                      onUpdateLayer(layer.id, { opacity: Number(e.target.value) }, false)
                    }
                    className="flex-1"
                  />
                  <span className="text-[10px] font-mono text-zinc-300 w-7 text-right">
                    {Math.round(layer.opacity * 100)}%
                  </span>
                </div>
              </div>
            </div>

            {/* TEXT INSPECTOR */}
            {layer.type === 'text' && (
              <TextInspector
                layer={layer}
                onChange={(patch) => onUpdateLayer(layer.id, patch)}
              />
            )}

            {/* BARCODE INSPECTOR */}
            {layer.type === 'barcode' && (
              <BarcodeInspector
                layer={layer}
                onChange={(patch) => onUpdateLayer(layer.id, patch)}
              />
            )}

            {/* QR INSPECTOR */}
            {layer.type === 'qr' && (
              <QrInspector
                layer={layer}
                onChange={(patch) => onUpdateLayer(layer.id, patch)}
              />
            )}

            {/* IMAGE INSPECTOR */}
            {layer.type === 'image' && (
              <div className="space-y-2.5 pt-2 border-t border-[#323238]">
                <div className="flex items-center justify-between">
                  <span className={labelCls}>Image / Thermal FX</span>
                  <button
                    onClick={() => replaceImgRef.current?.click()}
                    className="px-2 py-0.5 rounded bg-[#2a2a31] hover:bg-[#35353d] border border-[#3a3a42] text-[10.5px] text-zinc-200 flex items-center gap-1"
                  >
                    <Upload className="w-3 h-3" /> Replace
                  </button>
                  <input
                    ref={replaceImgRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleReplaceImage(f);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className={labelCls}>Fit</span>
                    <select
                      value={layer.fit}
                      onChange={(e) =>
                        onUpdateLayer(layer.id, { fit: e.target.value as ImageLayer['fit'] })
                      }
                      className={inputCls}
                    >
                      <option value="contain">Contain</option>
                      <option value="cover">Cover</option>
                      <option value="fill">Stretch</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className={labelCls}>Dither Mode</span>
                    <select
                      value={layer.ditherMode}
                      onChange={(e) =>
                        onUpdateLayer(layer.id, { ditherMode: e.target.value as DitherMode })
                      }
                      className={inputCls}
                    >
                      <option value="floyd-steinberg">Floyd-Steinberg</option>
                      <option value="atkinson">Atkinson</option>
                      <option value="ordered">Bayer 4×4</option>
                      <option value="threshold">Threshold</option>
                      <option value="grayscale">Grayscale</option>
                    </select>
                  </label>
                </div>
                <SliderRow
                  label="Brightness"
                  value={layer.brightness}
                  min={-100}
                  max={100}
                  onChange={(v) => onUpdateLayer(layer.id, { brightness: v })}
                />
                <SliderRow
                  label="Contrast"
                  value={layer.contrast}
                  min={-100}
                  max={100}
                  onChange={(v) => onUpdateLayer(layer.id, { contrast: v })}
                />
                <SliderRow
                  label="Threshold"
                  value={layer.threshold}
                  min={20}
                  max={235}
                  onChange={(v) => onUpdateLayer(layer.id, { threshold: v })}
                />
                <label className="flex items-center justify-between text-zinc-300">
                  <span>Invert Black / White</span>
                  <input
                    type="checkbox"
                    checked={layer.invert}
                    onChange={(e) => onUpdateLayer(layer.id, { invert: e.target.checked })}
                    className="accent-blue-500"
                  />
                </label>
              </div>
            )}

            {/* SHAPE INSPECTOR */}
            {layer.type === 'shape' && (
              <ShapeInspector
                layer={layer}
                onChange={(patch) => onUpdateLayer(layer.id, patch)}
              />
            )}

            {/* LINE INSPECTOR */}
            {layer.type === 'line' && (
              <LineInspector
                layer={layer}
                onChange={(patch) => onUpdateLayer(layer.id, patch)}
              />
            )}

            {/* TABLE INSPECTOR */}
            {layer.type === 'table' && (
              <TableInspector
                layer={layer}
                onChange={(patch) => onUpdateLayer(layer.id, patch)}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, onChange }) => (
  <div className="space-y-1">
    <div className="flex justify-between text-[10.5px] text-zinc-400">
      <span>{label}</span>
      <span className="font-mono text-zinc-200">{value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full"
    />
  </div>
);

const TextInspector: React.FC<{
  layer: TextLayer;
  onChange: (patch: Partial<TextLayer>) => void;
}> = ({ layer, onChange }) => {
  const isInverted = layer.backgroundColor === '#000000' && layer.color === '#ffffff';

  return (
    <div className="space-y-2.5 pt-2 border-t border-[#323238]">
      <div className="flex items-center justify-between">
        <span className={labelCls}>Typography</span>
        <button
          onClick={() =>
            onChange(
              isInverted
                ? { backgroundColor: 'transparent', color: '#000000' }
                : { backgroundColor: '#000000', color: '#ffffff', paddingPt: Math.max(4, layer.paddingPt) }
            )
          }
          className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition ${
            isInverted
              ? 'bg-zinc-100 text-black border-white'
              : 'bg-black text-white border-zinc-600 hover:border-zinc-400'
          }`}
          title="Invert for black thermal header banner"
        >
          {isInverted ? 'Normal Text' : 'Invert Header'}
        </button>
      </div>

      <textarea
        rows={3}
        value={layer.text}
        onChange={(e) => onChange({ text: e.target.value })}
        className={`${inputCls} resize-y font-sans`}
      />

      <select
        value={layer.fontFamily}
        onChange={(e) => onChange({ fontFamily: e.target.value })}
        className={inputCls}
      >
        {FONT_OPTIONS.map((f) => (
          <option key={f.label} value={f.value}>
            {f.label}
          </option>
        ))}
      </select>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <span className={labelCls}>Size (pt)</span>
          <input
            type="number"
            min={4}
            max={72}
            step={0.5}
            value={layer.fontSizePt}
            onChange={(e) => onChange({ fontSizePt: Math.max(4, Number(e.target.value) || 8) })}
            className={inputCls}
          />
        </label>
        <label className="space-y-1">
          <span className={labelCls}>Weight</span>
          <select
            value={layer.fontWeight}
            onChange={(e) => onChange({ fontWeight: Number(e.target.value) as TextLayer['fontWeight'] })}
            className={inputCls}
          >
            <option value={400}>Regular (400)</option>
            <option value={600}>SemiBold (600)</option>
            <option value={700}>Bold (700)</option>
            <option value={800}>Black (800)</option>
          </select>
        </label>
      </div>

      <div className="flex items-center gap-1">
        <button
          onClick={() => onChange({ fontWeight: layer.fontWeight >= 700 ? 400 : 700 })}
          className={`flex-1 h-7 rounded border flex items-center justify-center ${
            layer.fontWeight >= 700
              ? 'bg-blue-600/25 border-blue-500 text-blue-300'
              : 'bg-[#252529] border-[#36363e] text-zinc-300'
          }`}
          title="Bold"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onChange({ italic: !layer.italic })}
          className={`flex-1 h-7 rounded border flex items-center justify-center ${
            layer.italic
              ? 'bg-blue-600/25 border-blue-500 text-blue-300'
              : 'bg-[#252529] border-[#36363e] text-zinc-300'
          }`}
          title="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onChange({ underline: !layer.underline })}
          className={`flex-1 h-7 rounded border flex items-center justify-center ${
            layer.underline
              ? 'bg-blue-600/25 border-blue-500 text-blue-300'
              : 'bg-[#252529] border-[#36363e] text-zinc-300'
          }`}
          title="Underline"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-5 bg-[#36363e] mx-0.5" />
        {(['left', 'center', 'right'] as const).map((a) => {
          const Icon = a === 'left' ? AlignLeft : a === 'center' ? AlignCenter : AlignRight;
          return (
            <button
              key={a}
              onClick={() => onChange({ align: a })}
              className={`flex-1 h-7 rounded border flex items-center justify-center ${
                layer.align === a
                  ? 'bg-blue-600/25 border-blue-500 text-blue-300'
                  : 'bg-[#252529] border-[#36363e] text-zinc-300'
              }`}
              title={`Align ${a}`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <label className="space-y-1">
          <span className={labelCls}>Line H</span>
          <input
            type="number"
            step={0.05}
            min={0.8}
            max={3}
            value={layer.lineHeight}
            onChange={(e) => onChange({ lineHeight: Number(e.target.value) || 1.2 })}
            className={inputCls}
          />
        </label>
        <label className="space-y-1">
          <span className={labelCls}>Pad pt</span>
          <input
            type="number"
            step={1}
            min={0}
            max={24}
            value={layer.paddingPt}
            onChange={(e) => onChange({ paddingPt: Math.max(0, Number(e.target.value) || 0) })}
            className={inputCls}
          />
        </label>
        <label className="space-y-1">
          <span className={labelCls}>Rad pt</span>
          <input
            type="number"
            step={1}
            min={0}
            max={24}
            value={layer.borderRadiusPt}
            onChange={(e) => onChange({ borderRadiusPt: Math.max(0, Number(e.target.value) || 0) })}
            className={inputCls}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex items-center justify-between text-zinc-300 bg-[#252529] border border-[#36363e] rounded px-2 py-1">
          <span className="text-[10.5px]">Text</span>
          <input
            type="color"
            value={layer.color}
            onChange={(e) => onChange({ color: e.target.value })}
            className="w-6 h-4 bg-transparent cursor-pointer"
          />
        </label>
        <div className="flex items-center justify-between text-zinc-300 bg-[#252529] border border-[#36363e] rounded px-2 py-1">
          <span className="text-[10.5px]">Fill</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() =>
                onChange({
                  backgroundColor: layer.backgroundColor === 'transparent' ? '#000000' : 'transparent',
                })
              }
              className="w-4 h-4 rounded checker-bg border border-zinc-500 text-[8px] flex items-center justify-center"
              title="Toggle transparent background"
            >
              {layer.backgroundColor === 'transparent' ? '×' : ''}
            </button>
            <input
              type="color"
              value={layer.backgroundColor === 'transparent' ? '#000000' : layer.backgroundColor}
              onChange={(e) => onChange({ backgroundColor: e.target.value })}
              className="w-5 h-4 bg-transparent cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const BarcodeInspector: React.FC<{
  layer: BarcodeLayer;
  onChange: (patch: Partial<BarcodeLayer>) => void;
}> = ({ layer, onChange }) => (
  <div className="space-y-2.5 pt-2 border-t border-[#323238]">
    <div className={labelCls}>Barcode Settings</div>
    <label className="space-y-1 block">
      <span className="text-[10.5px] text-zinc-400">Data Value</span>
      <input
        type="text"
        value={layer.value}
        onChange={(e) => onChange({ value: e.target.value })}
        className={`${inputCls} font-mono`}
      />
    </label>
    <div className="grid grid-cols-2 gap-1.5">
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Symbology</span>
        <select
          value={layer.format}
          onChange={(e) => onChange({ format: e.target.value as BarcodeFormat })}
          className={inputCls}
        >
          <option value="CODE128">CODE128</option>
          <option value="EAN13">EAN-13 (12-13 digits)</option>
          <option value="UPC">UPC-A (11-12 digits)</option>
          <option value="CODE39">CODE39</option>
          <option value="ITF14">ITF-14</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Label pt</span>
        <input
          type="number"
          min={5}
          max={16}
          step={0.5}
          value={layer.fontSizePt}
          onChange={(e) => onChange({ fontSizePt: Number(e.target.value) || 7 })}
          className={inputCls}
        />
      </label>
    </div>
    <label className="flex items-center justify-between text-zinc-300">
      <span>Show Human-Readable Text</span>
      <input
        type="checkbox"
        checked={layer.displayValue}
        onChange={(e) => onChange({ displayValue: e.target.checked })}
        className="accent-blue-500"
      />
    </label>
  </div>
);

const QrInspector: React.FC<{
  layer: QrLayer;
  onChange: (patch: Partial<QrLayer>) => void;
}> = ({ layer, onChange }) => (
  <div className="space-y-2.5 pt-2 border-t border-[#323238]">
    <div className={labelCls}>QR Code Settings</div>
    <label className="space-y-1 block">
      <span className="text-[10.5px] text-zinc-400">URL / Text / Order ID</span>
      <textarea
        rows={2}
        value={layer.value}
        onChange={(e) => onChange({ value: e.target.value })}
        className={`${inputCls} font-mono`}
      />
    </label>
    <div className="grid grid-cols-2 gap-1.5">
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Error Correction</span>
        <select
          value={layer.errorCorrectionLevel}
          onChange={(e) => onChange({ errorCorrectionLevel: e.target.value as QrErrorLevel })}
          className={inputCls}
        >
          <option value="L">L (7%)</option>
          <option value="M">M (15%)</option>
          <option value="Q">Q (25%)</option>
          <option value="H">H (30%)</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Quiet Margin</span>
        <input
          type="number"
          min={0}
          max={4}
          value={layer.quietZone}
          onChange={(e) => onChange({ quietZone: Math.max(0, Math.min(4, Number(e.target.value) || 0)) })}
          className={inputCls}
        />
      </label>
    </div>
  </div>
);

const ShapeInspector: React.FC<{
  layer: ShapeLayer;
  onChange: (patch: Partial<ShapeLayer>) => void;
}> = ({ layer, onChange }) => (
  <div className="space-y-2.5 pt-2 border-t border-[#323238]">
    <div className={labelCls}>Shape Appearance</div>
    <div className="grid grid-cols-2 gap-1.5">
      <button
        onClick={() => onChange({ shape: 'rect' })}
        className={`py-1 rounded border text-[11px] ${
          layer.shape === 'rect'
            ? 'bg-blue-600/20 border-blue-500 text-blue-300'
            : 'bg-[#252529] border-[#36363e] text-zinc-300'
        }`}
      >
        Rectangle
      </button>
      <button
        onClick={() => onChange({ shape: 'ellipse' })}
        className={`py-1 rounded border text-[11px] ${
          layer.shape === 'ellipse'
            ? 'bg-blue-600/20 border-blue-500 text-blue-300'
            : 'bg-[#252529] border-[#36363e] text-zinc-300'
        }`}
      >
        Ellipse
      </button>
    </div>
    <div className="grid grid-cols-2 gap-1.5">
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Border pt</span>
        <input
          type="number"
          min={0}
          max={12}
          step={0.2}
          value={layer.strokeWidthPt}
          onChange={(e) => onChange({ strokeWidthPt: Math.max(0, Number(e.target.value) || 0) })}
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Radius pt</span>
        <input
          type="number"
          min={0}
          max={48}
          value={layer.borderRadiusPt}
          onChange={(e) => onChange({ borderRadiusPt: Math.max(0, Number(e.target.value) || 0) })}
          className={inputCls}
        />
      </label>
    </div>
    <label className="space-y-1 block">
      <span className="text-[10.5px] text-zinc-400">Border Style</span>
      <select
        value={layer.strokeStyle}
        onChange={(e) => onChange({ strokeStyle: e.target.value as ShapeLayer['strokeStyle'] })}
        className={inputCls}
      >
        <option value="solid">Solid</option>
        <option value="dashed">Dashed</option>
        <option value="dotted">Dotted</option>
      </select>
    </label>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex items-center justify-between bg-[#252529] border border-[#36363e] rounded px-2 py-1">
        <span className="text-[10.5px] text-zinc-300">Fill</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onChange({ fill: layer.fill === 'transparent' ? '#000000' : 'transparent' })}
            className="w-4 h-4 rounded checker-bg border border-zinc-500 text-[8px] flex items-center justify-center"
            title="Toggle transparent fill"
          >
            {layer.fill === 'transparent' ? '×' : ''}
          </button>
          <input
            type="color"
            value={layer.fill === 'transparent' ? '#000000' : layer.fill}
            onChange={(e) => onChange({ fill: e.target.value })}
            className="w-5 h-4 bg-transparent cursor-pointer"
          />
        </div>
      </div>
      <div className="flex items-center justify-between bg-[#252529] border border-[#36363e] rounded px-2 py-1">
        <span className="text-[10.5px] text-zinc-300">Stroke</span>
        <input
          type="color"
          value={layer.stroke === 'transparent' ? '#000000' : layer.stroke}
          onChange={(e) => onChange({ stroke: e.target.value })}
          className="w-6 h-4 bg-transparent cursor-pointer"
        />
      </div>
    </div>
  </div>
);

const LineInspector: React.FC<{
  layer: LineLayer;
  onChange: (patch: Partial<LineLayer>) => void;
}> = ({ layer, onChange }) => (
  <div className="space-y-2.5 pt-2 border-t border-[#323238]">
    <div className={labelCls}>Line / Divider</div>
    <div className="grid grid-cols-2 gap-1.5">
      <button
        onClick={() =>
          onChange({
            orientation: 'horizontal',
            width: Math.max(layer.width, layer.height),
            height: 0.08,
          })
        }
        className={`py-1 rounded border text-[11px] ${
          layer.orientation === 'horizontal'
            ? 'bg-blue-600/20 border-blue-500 text-blue-300'
            : 'bg-[#252529] border-[#36363e] text-zinc-300'
        }`}
      >
        Horizontal
      </button>
      <button
        onClick={() =>
          onChange({
            orientation: 'vertical',
            height: Math.max(layer.width, layer.height),
            width: 0.08,
          })
        }
        className={`py-1 rounded border text-[11px] ${
          layer.orientation === 'vertical'
            ? 'bg-blue-600/20 border-blue-500 text-blue-300'
            : 'bg-[#252529] border-[#36363e] text-zinc-300'
        }`}
      >
        Vertical
      </button>
    </div>
    <div className="grid grid-cols-2 gap-1.5">
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Style</span>
        <select
          value={layer.strokeStyle}
          onChange={(e) => onChange({ strokeStyle: e.target.value as LineLayer['strokeStyle'] })}
          className={inputCls}
        >
          <option value="solid">Solid</option>
          <option value="dashed">Dashed</option>
          <option value="dotted">Dotted</option>
          <option value="double">Double</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="text-[10.5px] text-zinc-400">Width pt</span>
        <input
          type="number"
          min={0.5}
          max={10}
          step={0.25}
          value={layer.strokeWidthPt}
          onChange={(e) => onChange({ strokeWidthPt: Math.max(0.5, Number(e.target.value) || 1) })}
          className={inputCls}
        />
      </label>
    </div>
  </div>
);

const TableInspector: React.FC<{
  layer: TableLayer;
  onChange: (patch: Partial<TableLayer>) => void;
}> = ({ layer, onChange }) => {
  const updateItem = (id: string, field: 'name' | 'qty' | 'price', val: string) => {
    const items = layer.items.map((it) => {
      if (it.id !== id) return it;
      if (field === 'name') return { ...it, name: val };
      return { ...it, [field]: Number(val) || 0 };
    });
    onChange({ items });
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-[#323238]">
      <div className="flex items-center justify-between">
        <span className={labelCls}>POS Receipt Table</span>
        <button
          onClick={() =>
            onChange({
              items: [
                ...layer.items,
                { id: makeId('item'), name: 'New Item', qty: 1, price: 2.5 },
              ],
            })
          }
          className="px-2 py-0.5 rounded bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/60 text-blue-300 text-[10px] flex items-center gap-1"
        >
          <Plus className="w-3 h-3" /> Row
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <label className="space-y-1">
          <span className="text-[10px] text-zinc-400">Curr</span>
          <input
            type="text"
            maxLength={3}
            value={layer.currency}
            onChange={(e) => onChange({ currency: e.target.value })}
            className={inputCls}
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] text-zinc-400">Tax %</span>
          <input
            type="number"
            min={0}
            max={40}
            step={0.5}
            value={layer.taxRate}
            onChange={(e) => onChange({ taxRate: Math.max(0, Number(e.target.value) || 0) })}
            className={inputCls}
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] text-zinc-400">Size pt</span>
          <input
            type="number"
            min={5}
            max={12}
            step={0.5}
            value={layer.fontSizePt}
            onChange={(e) => onChange({ fontSizePt: Math.max(5, Number(e.target.value) || 7) })}
            className={inputCls}
          />
        </label>
      </div>

      <div className="flex gap-3 text-[10.5px] text-zinc-300">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={layer.showHeader}
            onChange={(e) => onChange({ showHeader: e.target.checked })}
            className="accent-blue-500"
          />
          Header
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={layer.showTotals}
            onChange={(e) => onChange({ showTotals: e.target.checked })}
            className="accent-blue-500"
          />
          Totals
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={layer.showDivider}
            onChange={(e) => onChange({ showDivider: e.target.checked })}
            className="accent-blue-500"
          />
          Lines
        </label>
      </div>

      <div className="space-y-1.5">
        {layer.items.map((item) => (
          <div key={item.id} className="grid grid-cols-[1fr_38px_52px_20px] gap-1 items-center">
            <input
              type="text"
              value={item.name}
              onChange={(e) => updateItem(item.id, 'name', e.target.value)}
              className="bg-[#18181b] border border-[#36363e] rounded px-1.5 py-1 text-[10.5px] text-zinc-100 outline-none"
              placeholder="Item"
            />
            <input
              type="number"
              min={1}
              value={item.qty}
              onChange={(e) => updateItem(item.id, 'qty', e.target.value)}
              className="bg-[#18181b] border border-[#36363e] rounded px-1 py-1 text-[10.5px] font-mono text-zinc-100 outline-none text-center"
              title="Qty"
            />
            <input
              type="number"
              step={0.01}
              min={0}
              value={item.price}
              onChange={(e) => updateItem(item.id, 'price', e.target.value)}
              className="bg-[#18181b] border border-[#36363e] rounded px-1 py-1 text-[10.5px] font-mono text-zinc-100 outline-none text-right"
              title="Unit Price"
            />
            <button
              onClick={() => onChange({ items: layer.items.filter((i) => i.id !== item.id) })}
              className="p-0.5 text-zinc-500 hover:text-rose-400 flex items-center justify-center"
              title="Remove row"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
