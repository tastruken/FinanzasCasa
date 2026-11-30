import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  Landmark,
  Scale,
  TrendingDown,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../../context/FinanceContext';
import { formatYearMonthLabel, getDaysInMonth, parseISODateParts } from '../../lib/dates';
import { formatCLP, formatPercent } from '../../lib/format';
import type { NavSection } from '../../types/finance';
import { EmptyState } from '../common/EmptyState';

interface DashboardViewProps {
  onOpenQuickExpense: () => void;
  onNavigate: (section: NavSection) => void;
}

const CHART_PALETTE = [
  '#030303',
  '#374151',
  '#525252',
  '#737373',
  '#059669',
  '#D97706',
  '#DC2626',
  '#9CA3AF',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenQuickExpense,
  onNavigate,
}) => {
  const {
    selectedYM,
    kpis,
    monthlyFixedInstances,
    monthlyDailyExpenses,
    isEmptyWorkspace,
    loading,
  } = useFinance();

  // Distribución de gastos por categoría (Fijos pagados + Diarios del mes)
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();

    for (const inst of monthlyFixedInstances) {
      if (inst.isPaid && inst.payment) {
        map.set(
          inst.template.category,
          (map.get(inst.template.category) ?? 0) + inst.payment.paid_amount
        );
      }
    }
    for (const d of monthlyDailyExpenses) {
      map.set(d.category, (map.get(d.category) ?? 0) + d.amount);
    }

    const total = Array.from(map.values()).reduce((a, b) => a + b, 0);
    return Array.from(map.entries())
      .map(([name, value]) => ({
        name,
        value,
        percentage: total > 0 ? (value / total) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [monthlyFixedInstances, monthlyDailyExpenses]);

  // Gasto día por día (1 al 30/31)
  const dailyBarData = useMemo(() => {
    const daysCount = getDaysInMonth(selectedYM.year, selectedYM.month);
    const buckets = Array.from({ length: daysCount }, (_, i) => ({
      day: i + 1,
      label: String(i + 1),
      amount: 0,
    }));

    for (const d of monthlyDailyExpenses) {
      const { day } = parseISODateParts(d.expense_date);
      if (day >= 1 && day <= daysCount) {
        buckets[day - 1].amount += d.amount;
      }
    }

    for (const inst of monthlyFixedInstances) {
      if (inst.isPaid && inst.payment) {
        const parts = parseISODateParts(inst.payment.paid_date);
        if (parts.year === selectedYM.year && parts.month === selectedYM.month) {
          if (parts.day >= 1 && parts.day <= daysCount) {
            buckets[parts.day - 1].amount += inst.payment.paid_amount;
          }
        }
      }
    }

    return buckets;
  }, [selectedYM, monthlyDailyExpenses, monthlyFixedInstances]);

  // Top 3 Comercios / Conceptos
  const topMerchants = useMemo(() => {
    const map = new Map<string, { name: string; amount: number; count: number }>();

    for (const d of monthlyDailyExpenses) {
      const key = d.description.trim().toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.amount += d.amount;
        existing.count += 1;
      } else {
        map.set(key, { name: d.description.trim(), amount: d.amount, count: 1 });
      }
    }

    for (const inst of monthlyFixedInstances) {
      if (inst.isPaid && inst.payment) {
        const key = `fixed:${inst.template.name.toLowerCase()}`;
        map.set(key, {
          name: inst.template.name,
          amount: inst.payment.paid_amount,
          count: 1,
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);
  }, [monthlyDailyExpenses, monthlyFixedInstances]);

  const urgentFixed = useMemo(
    () =>
      monthlyFixedInstances.filter(
        (i) => !i.isPaid && (i.dueStatus.kind === 'overdue' || i.dueStatus.kind === 'due_today')
      ),
    [monthlyFixedInstances]
  );

  const pendingFixedCount = useMemo(
    () => monthlyFixedInstances.filter((i) => !i.isPaid).length,
    [monthlyFixedInstances]
  );

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-[#F8F9FA] border border-neutral-200" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-[#F8F9FA] border border-neutral-200" />
      </div>
    );
  }

  if (isEmptyWorkspace) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Resumen Financiero</h1>
          <p className="text-sm text-neutral-500 mt-1">
            {formatYearMonthLabel(selectedYM)} · Pesos Chilenos (CLP)
          </p>
        </div>
        <EmptyState
          title="Tu panel financiero está listo para comenzar"
          description="Aún no tienes gastos ni movimientos bancarios registrados. Registra tu primer gasto diario o carga tu cartola bancaria en Flujo Bancario para comenzar."
          onPrimaryAction={onOpenQuickExpense}
          primaryLabel="Registrar primer gasto"
          onSecondaryAction={() => onNavigate('bank')}
          secondaryLabel="Ir a Cargar Cartola"
        />
      </div>
    );
  }

  const top3Categories = categoryBreakdown.slice(0, 3);
  const peakDay = [...dailyBarData].sort((a, b) => b.amount - a.amount)[0];

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard Analítico</h1>
          <p className="text-sm text-neutral-500">
            Resumen de <span className="font-semibold text-[#030303]">{formatYearMonthLabel(selectedYM)}</span>
          </p>
        </div>
        {urgentFixed.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate('fixed')}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors self-start sm:self-auto"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {urgentFixed.length === 1
                ? '1 gasto fijo vencido o vence hoy'
                : `${urgentFixed.length} gastos fijos vencidos o vencen hoy`}
            </span>
          </button>
        )}
      </div>

      {/* 4 Tarjetas KPI */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Saldo Actual en Banco */}
        <div className="rounded-2xl border border-[#030303] bg-[#030303] text-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Saldo Actual en Banco
            </span>
            <Landmark className="h-4 w-4 text-neutral-400" />
          </div>
          <div className="mt-4">
            <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
              {formatCLP(kpis.currentBankBalance)}
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              Ingresos acumulados menos egresos
            </p>
          </div>
        </div>

        {/* KPI 2: Gasto Total del Mes */}
        <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Gasto Total del Mes
            </span>
            <TrendingDown className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-4">
            <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[#030303]">
              {formatCLP(kpis.totalSpentMonth)}
            </p>
            <p className="text-xs text-neutral-500 mt-1 tabular-nums">
              Fijos {formatCLP(kpis.fixedPaidMonth)} · Diarios {formatCLP(kpis.dailySpentMonth)}
            </p>
          </div>
        </div>

        {/* KPI 3: Gastos Fijos Pendientes */}
        <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Fijos Pendientes
            </span>
            <CalendarClock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-4">
            <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[#030303]">
              {formatCLP(kpis.fixedPendingMonth)}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              {pendingFixedCount === 0
                ? 'Todo al día este mes'
                : `${pendingFixedCount} ${pendingFixedCount === 1 ? 'cuenta por pagar' : 'cuentas por pagar'}`}
            </p>
          </div>
        </div>

        {/* KPI 4: Balance Neto del Mes */}
        <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Balance Neto del Mes
            </span>
            <Scale className="h-4 w-4 text-neutral-500" />
          </div>
          <div className="mt-4">
            <p
              className={`text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${
                kpis.netBalanceMonth > 0
                  ? 'text-emerald-700'
                  : kpis.netBalanceMonth < 0
                    ? 'text-red-600'
                    : 'text-[#030303]'
              }`}
            >
              {formatCLP(kpis.netBalanceMonth, { showSign: true })}
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500 tabular-nums">
              <span className="inline-flex items-center gap-0.5 text-emerald-700">
                <ArrowUpRight className="h-3.5 w-3.5" />
                {formatCLP(kpis.incomeMonth)}
              </span>
              <span>vs</span>
              <span className="inline-flex items-center gap-0.5 text-red-600">
                <ArrowDownRight className="h-3.5 w-3.5" />
                {formatCLP(kpis.totalSpentMonth)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Gráficos principales */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Gráfico de barras diarias (1-30/31) */}
        <div className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-4">
            <div>
              <h2 className="text-sm font-bold tracking-tight">Gasto diario del mes</h2>
              <p className="text-xs text-neutral-500">
                Total gastado día por día (del 1 al {dailyBarData.length})
              </p>
            </div>
            {peakDay && peakDay.amount > 0 && (
              <span className="text-xs font-medium bg-[#F8F9FA] border border-neutral-200 rounded-lg px-2.5 py-1 text-neutral-700 tabular-nums self-start sm:self-auto">
                Día mayor gasto: <strong>Día {peakDay.day}</strong> ({formatCLP(peakDay.amount)})
              </span>
            )}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyBarData} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E5E7EB' }}
                  interval={2}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val: number) =>
                    val >= 1000 ? `$${Math.round(val / 1000)}k` : `$${val}`
                  }
                />
                <Tooltip
                  cursor={{ fill: '#F3F4F6' }}
                  formatter={(value: number) => [formatCLP(value), 'Gasto']}
                  labelFormatter={(label) => `Día ${label} de ${formatYearMonthLabel(selectedYM)}`}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E5E7EB',
                    fontSize: '12px',
                    boxShadow: '0 8px 20px rgba(0,0,0,0.06)',
                  }}
                />
                <Bar dataKey="amount" fill="#030303" radius={[4, 4, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico de dona por categoría */}
        <div className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-bold tracking-tight">Distribución por categoría</h2>
            <p className="text-xs text-neutral-500">
              Proporción de gastos fijos pagados y gastos diarios
            </p>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-neutral-400 py-12">
              Sin gastos registrados en {formatYearMonthLabel(selectedYM)}
            </div>
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
              <div className="h-52 w-52 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryBreakdown.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => formatCLP(value)}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E5E7EB',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="flex-1 w-full space-y-2 max-h-52 overflow-y-auto pr-1">
                {categoryBreakdown.map((item, idx) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                      />
                      <span className="truncate text-neutral-700 font-medium">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-semibold text-[#030303]">
                        {formatCLP(item.value)}
                      </span>
                      <span className="text-neutral-400 w-10 text-right">
                        {formatPercent(item.value, kpis.totalSpentMonth)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Widget "Dónde más gastas" */}
      <section className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-4">
          <div>
            <h2 className="text-base font-bold tracking-tight">Dónde más gastas</h2>
            <p className="text-xs text-neutral-500">
              Top 3 categorías y comercios/conceptos que concentran el presupuesto de{' '}
              {formatYearMonthLabel(selectedYM)}
            </p>
          </div>
          <span className="text-[11px] text-neutral-500">
            Alerta automática si una categoría supera el 30%
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Top 3 Categorías */}
          <div className="rounded-xl bg-white border border-neutral-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3">
              Top 3 Categorías
            </p>
            {top3Categories.length === 0 ? (
              <p className="text-xs text-neutral-400 py-4">Sin datos en este mes.</p>
            ) : (
              <div className="space-y-3.5">
                {top3Categories.map((cat, index) => {
                  const exceeds30 = cat.percentage > 30;
                  return (
                    <div key={cat.name}>
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-5 w-5 rounded-md bg-[#030303] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {index + 1}
                          </span>
                          <span className="font-semibold text-[#030303] truncate">{cat.name}</span>
                          {exceeds30 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-semibold text-amber-900 shrink-0">
                              <AlertTriangle className="h-3 w-3" />
                              &gt;30%
                            </span>
                          )}
                        </div>
                        <div className="tabular-nums shrink-0">
                          <span className="font-bold text-[#030303]">{formatCLP(cat.value)}</span>
                          <span className="text-neutral-500 ml-1.5">
                            ({cat.percentage.toFixed(1)}%)
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            exceeds30 ? 'bg-amber-500' : 'bg-[#030303]'
                          }`}
                          style={{ width: `${Math.min(100, cat.percentage)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top 3 Comercios / Conceptos */}
          <div className="rounded-xl bg-white border border-neutral-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3">
              Top 3 Comercios / Conceptos
            </p>
            {topMerchants.length === 0 ? (
              <p className="text-xs text-neutral-400 py-4">Sin datos en este mes.</p>
            ) : (
              <div className="space-y-3">
                {topMerchants.map((m, index) => {
                  const pct =
                    kpis.totalSpentMonth > 0 ? (m.amount / kpis.totalSpentMonth) * 100 : 0;
                  return (
                    <div
                      key={`${m.name}-${index}`}
                      className="flex items-center justify-between gap-3 py-1.5 border-b last:border-b-0 border-neutral-100"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-6 w-6 rounded-lg border border-neutral-300 text-xs font-bold flex items-center justify-center shrink-0 text-[#030303]">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#030303] truncate">{m.name}</p>
                          <p className="text-[11px] text-neutral-500">
                            {m.count} {m.count === 1 ? 'movimiento' : 'movimientos'} ·{' '}
                            {pct.toFixed(1)}% del mes
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-bold tabular-nums text-[#030303] shrink-0">
                        {formatCLP(m.amount)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
