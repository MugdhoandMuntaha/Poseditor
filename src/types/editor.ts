export type UnitType = 'in' | 'mm' | 'px';

export type DitherMode =
  | 'threshold'
  | 'floyd-steinberg'
  | 'atkinson'
  | 'ordered'
  | 'grayscale';

export type ToolType =
  | 'select'
  | 'hand'
  | 'text'
  | 'barcode'
  | 'qr'
  | 'image'
  | 'rect'
  | 'line'
  | 'table';

export type LayerType =
  | 'text'
  | 'barcode'
  | 'qr'
  | 'image'
  | 'shape'
  | 'line'
  | 'table';

export type BarcodeFormat = 'CODE128' | 'EAN13' | 'UPC' | 'CODE39' | 'ITF14';

export type QrErrorLevel = 'L' | 'M' | 'Q' | 'H';

export interface DocumentConfig {
  title: string;
  widthIn: number;
  heightIn: number;
  dpi: 203 | 300;
  unit: UnitType;
  showGrid: boolean;
  snapToGrid: boolean;
  gridSizeIn: number;
  showSafeMargin: boolean;
  safeMarginIn: number;
  showSmartGuides: boolean;
  backgroundColor: string;
}

export interface BaseLayer {
  id: string;
  name: string;
  type: LayerType;
  x: number; // inches
  y: number; // inches
  width: number; // inches
  height: number; // inches
  rotation: number; // degrees
  opacity: number; // 0..1
  visible: boolean;
  locked: boolean;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSizePt: number;
  fontWeight: 400 | 600 | 700 | 800;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacingPt: number;
  color: string;
  backgroundColor: string; // 'transparent' or hex
  paddingPt: number;
  borderRadiusPt: number;
}

export interface BarcodeLayer extends BaseLayer {
  type: 'barcode';
  value: string;
  format: BarcodeFormat;
  displayValue: boolean;
  fontSizePt: number;
  lineColor: string;
  background: string;
  marginPx: number;
}

export interface QrLayer extends BaseLayer {
  type: 'qr';
  value: string;
  errorCorrectionLevel: QrErrorLevel;
  darkColor: string;
  lightColor: string;
  quietZone: number;
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  src: string; // data URL
  fit: 'contain' | 'cover' | 'fill';
  brightness: number; // -100..100
  contrast: number; // -100..100
  threshold: number; // 0..255
  ditherMode: DitherMode;
  invert: boolean;
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shape: 'rect' | 'ellipse';
  fill: string; // 'transparent' or hex
  stroke: string; // 'transparent' or hex
  strokeWidthPt: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  borderRadiusPt: number;
}

export interface LineLayer extends BaseLayer {
  type: 'line';
  stroke: string;
  strokeWidthPt: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted' | 'double';
  orientation: 'horizontal' | 'vertical';
}

export type TableTotalMode = 'auto' | 'custom' | 'sum';

export interface TableItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  priceNA?: boolean;
}

export interface TableLayer extends BaseLayer {
  type: 'table';
  currency: string;
  fontFamily: string;
  fontSizePt: number;
  showHeader: boolean;
  showDivider: boolean;
  showTotals: boolean;
  taxRate: number; // percent e.g. 8
  priceNA?: boolean; // table-wide "all prices N/A"
  totalMode?: TableTotalMode;
  customTotal?: number;
  items: TableItem[];
}

export type Layer =
  | TextLayer
  | BarcodeLayer
  | QrLayer
  | ImageLayer
  | ShapeLayer
  | LineLayer
  | TableLayer;

export interface ThermalPreviewSettings {
  enabled: boolean;
  ditherMode: DitherMode;
  threshold: number;
}

export interface EditorStateSnapshot {
  doc: DocumentConfig;
  layers: Layer[];
}

export interface SmartGuide {
  axis: 'x' | 'y';
  posIn: number;
  label?: string;
}

export type AlignMode =
  | 'left'
  | 'centerH'
  | 'right'
  | 'top'
  | 'centerV'
  | 'bottom';

export type DistributeMode = 'horizontal' | 'vertical';

export interface PosTemplate {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  doc: Partial<DocumentConfig>;
  layers: Layer[];
}

export const FONT_OPTIONS = [
  { label: 'JetBrains Mono', value: '"JetBrains Mono", "Cascadia Mono", "Consolas", monospace' },
  { label: 'Inter Sans', value: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { label: 'Space Grotesk', value: '"Space Grotesk", "Inter", sans-serif' },
  { label: 'Courier Classic', value: '"Courier New", Courier, monospace' },
  { label: 'Arial / Helvetica', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia Serif', value: 'Georgia, "Times New Roman", serif' },
];
