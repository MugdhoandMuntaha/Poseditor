import type { TableLayer } from '../types/editor';

export interface ComputedTableTotals {
  subtotalText: string;
  taxText: string;
  totalText: string;
  rawTotal: number;
}

export function computeTableTotals(layer: TableLayer): ComputedTableTotals {
  const mode = layer.totalMode ?? 'auto';
  const allItemsNA =
    Boolean(layer.priceNA) ||
    (layer.items.length > 0 && layer.items.every((it) => it.priceNA));

  let visibleSubtotal = 0;
  let rawSubtotal = 0;

  for (const item of layer.items) {
    const amt = (Number(item.qty) || 0) * (Number(item.price) || 0);
    rawSubtotal += amt;
    if (!layer.priceNA && !item.priceNA) {
      visibleSubtotal += amt;
    }
  }

  const rate = (Number(layer.taxRate) || 0) / 100;
  const fmt = (n: number) => `${layer.currency}${n.toFixed(2)}`;
  const rawTotal = Number((rawSubtotal * (1 + rate)).toFixed(2));

  if (mode === 'sum') {
    return {
      subtotalText: fmt(rawSubtotal),
      taxText: fmt(rawSubtotal * rate),
      totalText: fmt(rawSubtotal * (1 + rate)),
      rawTotal,
    };
  }

  if (mode === 'custom') {
    return {
      subtotalText: allItemsNA ? 'N/A' : fmt(visibleSubtotal),
      taxText: allItemsNA ? 'N/A' : fmt(visibleSubtotal * rate),
      totalText: fmt(Number(layer.customTotal) || 0),
      rawTotal,
    };
  }

  return {
    subtotalText: allItemsNA ? 'N/A' : fmt(visibleSubtotal),
    taxText: allItemsNA ? 'N/A' : fmt(visibleSubtotal * rate),
    totalText: allItemsNA ? 'N/A' : fmt(visibleSubtotal * (1 + rate)),
    rawTotal,
  };
}
