import { MM_PER_INCH, roundTo } from '../utils/units';

export interface PaperPreset {
  id: string;
  label: string;
  shortLabel: string;
  widthIn: number;
  heightIn: number;
}

export const PAPER_PRESETS: PaperPreset[] = [
  {
    id: '3x4',
    label: '3" × 4" POS (76×102 mm)',
    shortLabel: '3"×4" POS',
    widthIn: 3,
    heightIn: 4,
  },
  {
    id: '4x3',
    label: '4" × 3" Landscape',
    shortLabel: '4"×3" Land',
    widthIn: 4,
    heightIn: 3,
  },
  {
    id: '4x6',
    label: '4" × 6" Shipping Label',
    shortLabel: '4"×6" Label',
    widthIn: 4,
    heightIn: 6,
  },
  {
    id: '3x6',
    label: '3" × 6" Long Receipt',
    shortLabel: '3"×6" Rcpt',
    widthIn: 3,
    heightIn: 6,
  },
  {
    id: '58x100',
    label: '58 × 100 mm (2.28" × 3.94")',
    shortLabel: '58×100 mm',
    widthIn: roundTo(58 / MM_PER_INCH, 3),
    heightIn: roundTo(100 / MM_PER_INCH, 3),
  },
  {
    id: '50x30',
    label: '50 × 30 mm Barcode Tag',
    shortLabel: '50×30 mm',
    widthIn: roundTo(50 / MM_PER_INCH, 3),
    heightIn: roundTo(30 / MM_PER_INCH, 3),
  },
];

export function findMatchingPreset(widthIn: number, heightIn: number): PaperPreset | null {
  return (
    PAPER_PRESETS.find(
      (p) => Math.abs(p.widthIn - widthIn) < 0.015 && Math.abs(p.heightIn - heightIn) < 0.015
    ) ?? null
  );
}

export function clampPaperSizeIn(
  widthIn: number,
  heightIn: number
): { widthIn: number; heightIn: number } {
  const safeW = Number.isFinite(widthIn) ? widthIn : 3;
  const safeH = Number.isFinite(heightIn) ? heightIn : 4;
  return {
    widthIn: roundTo(Math.max(0.5, Math.min(12, safeW)), 3),
    heightIn: roundTo(Math.max(0.5, Math.min(24, safeH)), 3),
  };
}
