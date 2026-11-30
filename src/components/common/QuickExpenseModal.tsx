import React, { useEffect, useState } from 'react';
import { Banknote, CreditCard, Landmark, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { formatReadableDateCL } from '../../lib/dates';
import { formatCLPInput, parseCLPInput } from '../../lib/format';
import {
  DAILY_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  type DailyExpense,
  type PaymentMethod,
} from '../../types/finance';

interface QuickExpenseModalProps {
  open: boolean;
  editingExpense?: DailyExpense | null;
  onClose: () => void;
}

export const QuickExpenseModal: React.FC<QuickExpenseModalProps> = ({
  open,
  editingExpense,
  onClose,
}) => {
  const { today, addDailyExpense, editDailyExpense } = useFinance();

  const [amountDisplay, setAmountDisplay] = useState('');
  const [category, setCategory] = useState<string>(DAILY_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [expenseDate, setExpenseDate] = useState(today.iso);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingExpense) {
      setAmountDisplay(formatCLPInput(editingExpense.amount));
      setCategory(editingExpense.category);
      setDescription(editingExpense.description);
      setExpenseDate(editingExpense.expense_date);
      setPaymentMethod(editingExpense.payment_method);
    } else {
      setAmountDisplay('');
      setCategory(DAILY_CATEGORIES[0]);
      setDescription('');
      setExpenseDate(today.iso);
      setPaymentMethod('bank');
    }
  }, [open, editingExpense, today.iso]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseCLPInput(amountDisplay);
    if (numericAmount <= 0) {
      setError('Ingresa un monto válido en CLP mayor a $0.');
      return;
    }
    if (!description.trim()) {
      setError('Ingresa una descripción o comercio.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        amount: numericAmount,
        category,
        description: description.trim(),
        expense_date: expenseDate,
        payment_method: paymentMethod,
      };
      if (editingExpense) {
        await editDailyExpense(editingExpense, payload);
      } else {
        await addDailyExpense(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el gasto');
    } finally {
      setSaving(false);
    }
  };

  const paymentOptions: Array<{
    value: PaymentMethod;
    short: string;
    icon: React.ReactNode;
  }> = [
    { value: 'bank', short: 'Banco / Débito', icon: <Landmark className="h-4 w-4" /> },
    { value: 'cash', short: 'Efectivo', icon: <Banknote className="h-4 w-4" /> },
    { value: 'credit_card', short: 'Crédito', icon: <CreditCard className="h-4 w-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px] p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden animate-in fade-in duration-150">
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              {editingExpense ? 'Editar gasto diario' : 'Nuevo gasto diario'}
            </h2>
            <p className="text-xs text-neutral-500">
              Si pagas con Banco / Débito se descuenta automáticamente del saldo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100 hover:text-[#030303]"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[85vh] overflow-y-auto">
          {/* Monto CLP destacado */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
              Monto (CLP)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-neutral-400">
                $
              </span>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={amountDisplay}
                onChange={(e) => setAmountDisplay(formatCLPInput(e.target.value))}
                placeholder="45.000"
                className="w-full rounded-xl border border-[#030303] bg-[#F8F9FA] pl-10 pr-4 py-3 text-2xl font-bold tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#030303]"
              />
            </div>
          </div>

          {/* Descripción / Comercio */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
              Descripción / Comercio
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Supermercado Líder, Copec, Farmacia..."
              className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
            />
          </div>

          {/* Categoría en chips */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
              Categoría
            </label>
            <div className="flex flex-wrap gap-2">
              {DAILY_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[#030303] text-white border-[#030303]'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#030303]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fecha y Medio de pago */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                Fecha
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
              />
              {expenseDate && (
                <p className="mt-1 text-[11px] text-neutral-500">
                  {formatReadableDateCL(expenseDate)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                Medio de pago
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {paymentOptions.map((opt) => {
                  const active = paymentMethod === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={PAYMENT_METHOD_LABELS[opt.value]}
                      onClick={() => setPaymentMethod(opt.value)}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 px-1.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#030303] text-white border-[#030303]'
                          : 'bg-[#F8F9FA] text-neutral-700 border-neutral-200 hover:border-neutral-400'
                      }`}
                    >
                      {opt.icon}
                      <span className="truncate max-w-full">{opt.short}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#030303] text-white px-5 py-2.5 text-sm font-semibold hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingExpense ? 'Guardar cambios' : 'Registrar gasto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
