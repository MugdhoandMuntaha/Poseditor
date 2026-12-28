import type { UnitType } from '../types/editor';

export const BASE_CSS_DPI = 96;
export const PT_PER_INCH = 72;
export const MM_PER_INCH = 25.4;

export function inToUnit(inches: number, unit: UnitType, dpi: number): number {
  switch (unit) {
    case 'mm':
      return inches * MM_PER_INCH;
    case 'px':
      return inches * dpi;
    case 'in':
    default:
      return inches;
  }
}

export function unitToIn(value: number, unit: UnitType, dpi: number): number {
  switch (unit) {
    case 'mm':
      return value / MM_PER_INCH;
    case 'px':
      return value / dpi;
    case 'in':
    default:
      return value;
  }
}

export function inToScreenPx(inches: number, zoom: number): number {
  return inches * BASE_CSS_DPI * zoom;
}

export function screenPxToIn(px: number, zoom: number): number {
  return px / (BASE_CSS_DPI * zoom);
}

export function ptToScreenPx(pt: number, zoom: number): number {
  return (pt / PT_PER_INCH) * BASE_CSS_DPI * zoom;
}

export function ptToCanvasPx(pt: number, dpi: number): number {
  return (pt / PT_PER_INCH) * dpi;
}

export function formatUnit(inches: number, unit: UnitType, dpi: number): string {
  const val = inToUnit(inches, unit, dpi);
  if (unit === 'px') return `${Math.round(val)}`;
  if (unit === 'mm') return val.toFixed(1);
  return val.toFixed(2);
}

export function formatUnitWithSuffix(inches: number, unit: UnitType, dpi: number): string {
  return `${formatUnit(inches, unit, dpi)}${unit === 'in' ? '"' : unit}`;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function roundTo(val: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function makeId(prefix = 'layer'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
}
