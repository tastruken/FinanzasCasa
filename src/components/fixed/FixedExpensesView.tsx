import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { formatFullDateCL, formatReadableDateCL, formatYearMonthLabel, toISODate } from '../../lib/dates';
import { formatCLP, formatCLPInput, parseCLPInput } from '../../lib/format';
import {
  FIXED_CATEGORIES,
  type FixedExpense,
  type MonthlyFixedInstance,
} from '../../types/finance';
import { EmptyState } from '../common/EmptyState';

export const FixedExpensesView: React.FC = () => {
  const {
    today,
    selectedYM,
    isViewingCurrentMonth,
    monthlyFixedInstances,
    addFixedExpense,
    editFixedExpense,
    removeFixedExpense,
    payFixedExpense,
    undoFixedPayment,
  } = useFinance();

  // Modal de crear/editar plantilla
  const [formOpen, setFormOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<FixedExpense | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(FIXED_CATEGORIES[0]);
  const [estimatedDisplay, setEstimatedDisplay] = useState('');
  const [dueDay, setDueDay] = useState(5);
  const [savingForm, setSavingForm] = useState(false);

  // Modal de confirmar pago
  const [payingInstance, setPayingInstance] = useState<MonthlyFixedInstance | null>(null);
  const [paidAmountDisplay, setPaidAmountDisplay] = useState('');
  const [paidDate, setPaidDate] = useState(today.iso);
  const [savingPayment, setSavingPayment] = useState(false);

  const openCreateModal = () => {
    setEditingTemplate(null);
    setName('');
    setCategory(FIXED_CATEGORIES[0]);
    setEstimatedDisplay('');
    setDueDay(5);
    setFormOpen(true);
  };

  const openEditModal = (tpl: FixedExpense) => {
    setEditingTemplate(tpl);
    setName(tpl.name);
    setCategory(tpl.category);
    setEstimatedDisplay(formatCLPInput(tpl.estimated_amount));
    setDueDay(tpl.due_day);
    setFormOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseCLPInput(estimatedDisplay);
    if (!name.trim() || amount <= 0) return;

    setSavingForm(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        estimated_amount: amount,
        due_day: Math.min(31, Math.max(1, Number(dueDay) || 1)),
      };
      if (editingTemplate) {
        await editFixedExpense(editingTemplate.id, payload);
      } else {
        await addFixedExpense(payload);
      }
      setFormOpen(false);
    } finally {
      setSavingForm(false);
    }
  };

  const openPayModal = (inst: MonthlyFixedInstance) => {
    setPayingInstance(inst);
    setPaidAmountDisplay(formatCLPInput(inst.template.estimated_amount));
    setPaidDate(
      isViewingCurrentMonth
        ? today.iso
        : toISODate(selectedYM.year, selectedYM.month, inst.template.due_day)
    );
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInstance) return;
    const paidAmount = parseCLPInput(paidAmountDisplay);
    if (paidAmount <= 0) return;

    setSavingPayment(true);
    try {
      await payFixedExpense({
        fixedExpense: payingInstance.template,
        year: selectedYM.year,
        month: selectedYM.month,
        paid_amount: paidAmount,
        paid_date: paidDate,
      });
      setPayingInstance(null);
    } finally {
      setSavingPayment(false);
    }
  };

  const totalEstimated = monthlyFixedInstances.reduce(
    (sum, i) => sum + i.template.estimated_amount,
    0
  );
  const totalPaid = monthlyFixedInstances.reduce(
    (sum, i) => sum + (i.payment ? i.payment.paid_amount : 0),
    0
  );
  const totalPending = monthlyFixedInstances.reduce(
    (sum, i) => sum + (!i.isPaid ? i.template.estimated_amount : 0),
    0
  );
  const paidCount = monthlyFixedInstances.filter((i) => i.isPaid).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Gastos Fijos Mensuales</h1>
          <p className="text-sm text-neutral-500">
            Cuentas recurrentes de{' '}
            <span className="font-semibold text-[#030303]">{formatYearMonthLabel(selectedYM)}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#030303] text-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-800 transition-colors self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Nueva Plantilla Fija</span>
        </button>
      </div>

      {/* Resumen superior de fijos */}
      {monthlyFixedInstances.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Presupuesto Fijo Mensual
            </p>
            <p className="text-xl font-bold tabular-nums mt-1">{formatCLP(totalEstimated)}</p>
            <p className="text-xs text-neutral-500 mt-0.5">
              {paidCount} de {monthlyFixedInstances.length} cuentas pagadas
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Pagado en {formatYearMonthLabel(selectedYM)}
            </p>
            <p className="text-xl font-bold tabular-nums text-emerald-700 mt-1">
              {formatCLP(totalPaid)}
            </p>
            <p className="text-xs text-neutral-500 mt-0.5">Descontado del saldo bancario</p>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Pendiente por Pagar
            </p>
            <p className="text-xl font-bold tabular-nums text-amber-700 mt-1">
              {formatCLP(totalPending)}
            </p>
            <p className="text-xs text-neutral-500 mt-0.5">
              {monthlyFixedInstances.length - paidCount} pendientes
            </p>
          </div>
        </div>
      )}

      {monthlyFixedInstances.length === 0 ? (
        <EmptyState
          title="No tienes gastos fijos configurados"
          description="Crea tus cuentas recurrentes (Arriendo, Luz, Agua, Gas, Internet, Suscripciones) una sola vez y controla su pago cada mes con alertas automáticas de vencimiento."
          onPrimaryAction={openCreateModal}
          primaryLabel="Crear primer gasto fijo"
        />
      ) : (
        <div className="space-y-3">
          {monthlyFixedInstances.map((inst) => {
            const { template, payment, isPaid, dueStatus, effectiveDueDate } = inst;

            const badgeClasses =
              dueStatus.kind === 'paid'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : dueStatus.kind === 'overdue'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : dueStatus.kind === 'due_today'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-neutral-100 text-neutral-700 border-neutral-200';

            return (
              <div
                key={template.id}
                className={`rounded-2xl border p-4 sm:p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isPaid
                    ? 'bg-[#F8F9FA] border-neutral-200'
                    : dueStatus.kind === 'overdue'
                      ? 'bg-white border-red-200'
                      : dueStatus.kind === 'due_today'
                        ? 'bg-white border-amber-300'
                        : 'bg-white border-neutral-200'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${
                      isPaid
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : dueStatus.kind === 'overdue'
                          ? 'bg-red-50 border-red-200 text-red-600'
                          : dueStatus.kind === 'due_today'
                            ? 'bg-amber-100 border-amber-300 text-amber-800'
                            : 'bg-[#F8F9FA] border-neutral-200 text-[#030303]'
                    }`}
                  >
                    {isPaid ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : dueStatus.kind === 'overdue' ? (
                      <AlertCircle className="h-5 w-5" />
                    ) : (
                      <Clock className="h-5 w-5" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-sm sm:text-base font-bold tracking-tight ${
                          isPaid ? 'text-neutral-600' : 'text-[#030303]'
                        }`}
                      >
                        {template.name}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeClasses}`}
                      >
                        {dueStatus.label}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                      <span>{template.category}</span>
                      <span>·</span>
                      <span>Vencimiento: {formatFullDateCL(effectiveDueDate)}</span>
                      {isPaid && payment && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-700 font-medium">
                            Pagado el {formatFullDateCL(payment.paid_date)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 pt-3 sm:pt-0 border-neutral-100">
                  <div className="text-left sm:text-right tabular-nums">
                    <p className="text-base font-bold text-[#030303]">
                      {formatCLP(isPaid && payment ? payment.paid_amount : template.estimated_amount)}
                    </p>
                    {isPaid && payment && payment.paid_amount !== template.estimated_amount && (
                      <p className="text-[11px] text-neutral-500">
                        Estimado: {formatCLP(template.estimated_amount)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isPaid && payment ? (
                      <button
                        type="button"
                        onClick={() => undoFixedPayment(payment)}
                        title="Revertir a pendiente"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Deshacer</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openPayModal(inst)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#030303] text-white px-3.5 py-2 text-xs font-semibold hover:bg-neutral-800 transition-colors"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Marcar pagado</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(template)}
                      title="Editar plantilla"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-200/70 hover:text-[#030303]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`¿Eliminar "${template.name}" de tus gastos fijos?`)) {
                          removeFixedExpense(template.id);
                        }
                      }}
                      title="Eliminar plantilla"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Crear / Editar Plantilla */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px] p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200">
              <h2 className="text-base font-bold">
                {editingTemplate ? 'Editar gasto fijo' : 'Nueva plantilla de gasto fijo'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                  Nombre de la cuenta
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Arriendo, Luz Enel, Internet Fibra..."
                  className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                >
                  {FIXED_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                    Monto estimado (CLP)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-neutral-400">
                      $
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={estimatedDisplay}
                      onChange={(e) => setEstimatedDisplay(formatCLPInput(e.target.value))}
                      placeholder="45.000"
                      className="w-full rounded-xl border border-neutral-300 pl-7 pr-3 py-2.5 text-sm font-semibold tabular-nums focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                    Día vencimiento (1-31)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(Number(e.target.value))}
                    className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm font-semibold tabular-nums focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="rounded-xl bg-[#030303] text-white px-5 py-2 text-sm font-semibold hover:bg-neutral-800 disabled:opacity-50"
                >
                  {savingForm ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Pago */}
      {payingInstance && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px] p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200">
              <div>
                <h2 className="text-base font-bold">Confirmar pago de cuenta</h2>
                <p className="text-xs text-neutral-500">
                  {payingInstance.template.name} · {formatYearMonthLabel(selectedYM)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingInstance(null)}
                className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="p-5 space-y-4">
              <p className="text-xs text-neutral-600 bg-[#F8F9FA] border border-neutral-200 rounded-xl p-3">
                Puedes ajustar el monto real pagado si la boleta varió este mes. Se registrará
                automáticamente un egreso en tu <strong>Flujo Bancario</strong>.
              </p>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                  Monto real pagado (CLP)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-neutral-400">
                    $
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    required
                    value={paidAmountDisplay}
                    onChange={(e) => setPaidAmountDisplay(formatCLPInput(e.target.value))}
                    className="w-full rounded-xl border border-[#030303] bg-[#F8F9FA] pl-9 pr-4 py-2.5 text-xl font-bold tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#030303]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                  Fecha exacta de pago
                </label>
                <input
                  type="date"
                  required
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                />
                {paidDate && (
                  <p className="mt-1 text-[11px] text-neutral-500">
                    {formatReadableDateCL(paidDate)}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingInstance(null)}
                  className="rounded-xl border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="rounded-xl bg-[#030303] text-white px-5 py-2 text-sm font-semibold hover:bg-neutral-800 disabled:opacity-50"
                >
                  {savingPayment ? 'Registrando...' : 'Confirmar y descontar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
