import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { formatYearMonthLabel, getDailyGroupHeading } from '../../lib/dates';
import { formatCLP } from '../../lib/format';
import {
  DAILY_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  type DailyExpense,
  type PaymentMethod,
} from '../../types/finance';
import { EmptyState } from '../common/EmptyState';

interface DailyExpensesViewProps {
  onOpenNewExpense: () => void;
  onEditExpense: (expense: DailyExpense) => void;
}

export const DailyExpensesView: React.FC<DailyExpensesViewProps> = ({
  onOpenNewExpense,
  onEditExpense,
}) => {
  const {
    today,
    selectedYM,
    monthlyDailyExpenses,
    removeDailyExpense,
  } = useFinance();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthlyDailyExpenses.filter((item) => {
      const matchesCat = selectedCategory === 'ALL' || item.category === selectedCategory;
      const matchesText =
        !q ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesText;
    });
  }, [monthlyDailyExpenses, searchQuery, selectedCategory]);

  // Agrupar por fecha exacta YYYY-MM-DD con subtotal diario
  const groupedByDay = useMemo(() => {
    const map = new Map<string, { date: string; subtotal: number; items: DailyExpense[] }>();

    for (const item of filtered) {
      const group = map.get(item.expense_date);
      if (group) {
        group.items.push(item);
        group.subtotal += item.amount;
      } else {
        map.set(item.expense_date, {
          date: item.expense_date,
          subtotal: item.amount,
          items: [item],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filtered]);

  const totalFiltered = filtered.reduce((sum, i) => sum + i.amount, 0);

  const renderPaymentBadge = (method: PaymentMethod) => {
    const Icon =
      method === 'bank' ? Landmark : method === 'cash' ? Banknote : CreditCard;
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#F8F9FA] border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
        <Icon className="h-3 w-3" />
        <span>{PAYMENT_METHOD_LABELS[method]}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Historial de Gastos Diarios</h1>
          <p className="text-sm text-neutral-500">
            {formatYearMonthLabel(selectedYM)} ·{' '}
            <span className="font-semibold text-[#030303] tabular-nums">
              {formatCLP(totalFiltered)}
            </span>{' '}
            en {filtered.length} {filtered.length === 1 ? 'movimiento' : 'movimientos'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewExpense}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#030303] text-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-800 transition-colors self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Gasto</span>
        </button>
      </div>

      {/* Buscador y filtro por categoría */}
      {monthlyDailyExpenses.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por comercio, descripción o categoría..."
              className="w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
            />
          </div>

          <select
            aria-label="Filtrar por categoría"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#030303] focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303] sm:w-56"
          >
            <option value="ALL">Todas las categorías</option>
            {DAILY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Lista agrupada por día */}
      {monthlyDailyExpenses.length === 0 ? (
        <EmptyState
          title={`Sin gastos diarios en ${formatYearMonthLabel(selectedYM)}`}
          description="Registra tus compras de supermercado, bencina, comida o gastos cotidianos en segundos y visualízalos agrupados automáticamente por día."
          onPrimaryAction={onOpenNewExpense}
          primaryLabel="Registrar gasto diario"
        />
      ) : groupedByDay.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-8 text-center">
          <p className="text-sm font-semibold text-[#030303]">Sin resultados para tu búsqueda</p>
          <p className="text-xs text-neutral-500 mt-1">
            Prueba cambiando el texto o limpiando el filtro de categoría.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByDay.map((group) => (
            <section key={group.date} className="space-y-2">
              {/* Encabezado dinámico de día + Subtotal diario */}
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold tracking-tight text-[#030303]">
                    {getDailyGroupHeading(group.date, today.iso)}
                  </h2>
                  <span className="text-xs text-neutral-400">{group.date}</span>
                </div>
                <span className="text-xs font-bold tabular-nums text-[#030303] bg-[#F8F9FA] border border-neutral-200 rounded-lg px-2.5 py-1">
                  Subtotal: {formatCLP(group.subtotal)}
                </span>
              </div>

              <div className="rounded-2xl border border-neutral-200 bg-white divide-y divide-neutral-100 overflow-hidden">
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8F9FA]/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#030303] truncate">
                        {item.description}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md bg-[#030303] text-white px-2 py-0.5 text-[11px] font-medium">
                          {item.category}
                        </span>
                        {renderPaymentBadge(item.payment_method)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <p className="text-base font-bold tabular-nums text-[#030303]">
                        -{formatCLP(item.amount)}
                      </p>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditExpense(item)}
                          title="Editar gasto"
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-200/70 hover:text-[#030303]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`¿Eliminar "${item.description}"?`)) {
                              removeDailyExpense(item);
                            }
                          }}
                          title="Eliminar gasto"
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
