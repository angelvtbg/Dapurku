/**
 * Converts recipe ingredient quantities (e.g., gram, ml, pcs) into the
 * inventory stock unit (e.g., kg, liter, pcs) for accurate stock deduction
 * and food cost loss calculations.
 */
export function normalizeUnit(unit: string): string {
  const u = unit.trim().toLowerCase();
  if (u === 'g' || u === 'gr' || u === 'gram') return 'gram';
  if (u === 'kg' || u === 'kilogram') return 'kg';
  if (u === 'ml' || u === 'mililiter') return 'ml';
  if (u === 'l' || u === 'lt' || u === 'liter') return 'liter';
  if (u === 'pcs' || u === 'butir' || u === 'buah' || u === 'lembar' || u === 'porsi') return 'pcs';
  return u;
}

export function convertUnitQuantity(
  quantity: number,
  fromUnit: string,
  toUnit: string
): number {
  const from = normalizeUnit(fromUnit);
  const to = normalizeUnit(toUnit);

  if (from === to) return Number(quantity.toFixed(4));
  if (from === 'gram' && to === 'kg') return Number((quantity / 1000).toFixed(4));
  if (from === 'kg' && to === 'gram') return Number((quantity * 1000).toFixed(4));
  if (from === 'ml' && to === 'liter') return Number((quantity / 1000).toFixed(4));
  if (from === 'liter' && to === 'ml') return Number((quantity * 1000).toFixed(4));

  // Fallback for incompatible custom units: treat 1:1
  return Number(quantity.toFixed(4));
}

export const SUPPORTED_UNITS = ['gram', 'kg', 'ml', 'liter', 'pcs'] as const;
