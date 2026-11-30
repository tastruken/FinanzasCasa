/**
 * Formatea un monto en Pesos Chilenos (CLP) sin decimales y con punto de miles.
 * Ejemplo: 45000 -> "$45.000", -12500 -> "-$12.500"
 */
export function formatCLP(amount: number, options?: { showSign?: boolean }): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (rounded < 0) {
    return `-$${formatted}`;
  }
  if (options?.showSign && rounded > 0) {
    return `+$${formatted}`;
  }
  return `$${formatted}`;
}

/**
 * Parsea un string ingresado por el usuario (ej. "$45.000" o "45000") a entero CLP.
 */
export function parseCLPInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return parseInt(digits, 10);
}

/**
 * Formatea un valor numérico para mostrar dentro de un input de moneda (ej. "45.000").
 */
export function formatCLPInput(raw: string | number): string {
  const numeric = typeof raw === 'number' ? Math.max(0, Math.round(raw)) : parseCLPInput(raw);
  if (!numeric) return '';
  return numeric.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatPercent(part: number, total: number): string {
  if (!total || total <= 0) return '0%';
  const pct = (part / total) * 100;
  return `${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}%`;
}
