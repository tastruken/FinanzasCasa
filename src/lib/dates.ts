import type { DueStatus, YearMonth } from '../types/finance';

export const CHILE_TIMEZONE = 'America/Santiago';

export const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const MONTHS_SHORT_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

export const WEEKDAYS_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

export interface ChileToday {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  iso: string; // YYYY-MM-DD
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Obtiene la fecha actual exacta en zona horaria America/Santiago sin desfases UTC.
 */
export function getTodayChile(): ChileToday {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CHILE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? now.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? now.getMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? now.getDate());

  return {
    year,
    month,
    day,
    iso: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

export function formatTodayBanner(today: ChileToday = getTodayChile()): string {
  return `Hoy: ${today.day} de ${MONTHS_ES[today.month - 1]}, ${today.year}`;
}

export function getMonthName(month: number): string {
  return MONTHS_ES[month - 1] ?? '';
}

export function formatYearMonthLabel(ym: YearMonth): string {
  return `${getMonthName(ym.month)} ${ym.year}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function toISODate(year: number, month: number, day: number): string {
  const maxDay = getDaysInMonth(year, month);
  const clamped = Math.min(Math.max(1, day), maxDay);
  return `${year}-${pad2(month)}-${pad2(clamped)}`;
}

export function parseISODateParts(isoDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = isoDate.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function isDateInYearMonth(isoDate: string, ym: YearMonth): boolean {
  const prefix = `${ym.year}-${pad2(ym.month)}-`;
  return isoDate.startsWith(prefix);
}

export function isDateInYear(isoDate: string, year: number): boolean {
  return isoDate.startsWith(`${year}-`);
}

export function shiftYearMonth(ym: YearMonth, deltaMonths: number): YearMonth {
  const total = ym.year * 12 + (ym.month - 1) + deltaMonths;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return { year, month };
}

export function isSameYearMonth(a: YearMonth, b: YearMonth): boolean {
  return a.year === b.year && a.month === b.month;
}

/**
 * Calcula día de la semana para una fecha YYYY-MM-DD de forma determinista (sin desfase TZ).
 */
export function getWeekdayName(isoDate: string): string {
  const { year, month, day } = parseISODateParts(isoDate);
  const utcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return WEEKDAYS_ES[utcDate.getUTCDay()];
}

export function formatShortDate(isoDate: string): string {
  const { day, month } = parseISODateParts(isoDate);
  return `${day} ${MONTHS_SHORT_ES[month - 1]}`;
}

export function formatFullDateCL(isoDate: string): string {
  const { year, month, day } = parseISODateParts(isoDate);
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

export function formatReadableDateCL(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const { year, month, day } = parseISODateParts(isoDate);
  const weekday = getWeekdayName(isoDate);
  const monthName = MONTHS_ES[month - 1];
  if (!monthName) return '';
  return `${weekday} ${day} de ${monthName}, ${year}`;
}

/**
 * Diferencia en días calendario entre dos fechas YYYY-MM-DD (target - base).
 */
export function diffCalendarDays(targetIso: string, baseIso: string): number {
  const t = parseISODateParts(targetIso);
  const b = parseISODateParts(baseIso);
  const tUtc = Date.UTC(t.year, t.month - 1, t.day);
  const bUtc = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((tUtc - bUtc) / (1000 * 60 * 60 * 24));
}

/**
 * Encabezado dinámico para agrupación diaria: "Hoy", "Ayer", o "Lunes 24 Nov".
 */
export function getDailyGroupHeading(isoDate: string, todayIso: string): string {
  const diff = diffCalendarDays(isoDate, todayIso);
  if (diff === 0) return 'Hoy';
  if (diff === -1) return 'Ayer';
  const weekday = getWeekdayName(isoDate);
  const { day, month } = parseISODateParts(isoDate);
  return `${weekday} ${day} ${MONTHS_SHORT_ES[month - 1]}`;
}

/**
 * Semáforo de vencimientos para gastos fijos según el mes visualizado vs. hoy.
 */
export function computeDueStatus(
  year: number,
  month: number,
  dueDay: number,
  isPaid: boolean,
  today: ChileToday = getTodayChile()
): DueStatus {
  const dueIso = toISODate(year, month, dueDay);
  const daysDiff = diffCalendarDays(dueIso, today.iso);

  if (isPaid) {
    return {
      kind: 'paid',
      label: 'Pagado',
      daysDiff,
    };
  }

  const viewedTotal = year * 12 + month;
  const todayTotal = today.year * 12 + today.month;

  if (viewedTotal < todayTotal) {
    return {
      kind: 'overdue',
      label: 'Vencido',
      daysDiff,
    };
  }

  if (viewedTotal > todayTotal) {
    return {
      kind: 'future_month',
      label: `Vence el día ${Math.min(dueDay, getDaysInMonth(year, month))}`,
      daysDiff,
    };
  }

  // Mes actual
  if (daysDiff < 0) {
    const overdueDays = Math.abs(daysDiff);
    return {
      kind: 'overdue',
      label: overdueDays === 1 ? 'Vencido hace 1 día' : `Vencido hace ${overdueDays} días`,
      daysDiff,
    };
  }

  if (daysDiff === 0) {
    return {
      kind: 'due_today',
      label: 'Vence hoy',
      daysDiff: 0,
    };
  }

  return {
    kind: 'upcoming',
    label: daysDiff === 1 ? 'Vence mañana' : `Vence en ${daysDiff} días`,
    daysDiff,
  };
}
