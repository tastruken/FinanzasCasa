import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  formatFullDateCL,
  formatReadableDateCL,
  formatYearMonthLabel,
  toISODate,
} from '../../lib/dates';
import { formatCLP, formatCLPInput, parseCLPInput } from '../../lib/format';
import {
  INCOME_CATEGORIES,
  MANUAL_BANK_EXPENSE_CATEGORIES,
  type BankTransaction,
  type BankTransactionType,
} from '../../types/finance';
import { EmptyState } from '../common/EmptyState';
import { ImportStatementModal } from './ImportStatementModal';

export const BankLedgerView: React.FC = () => {
  const {
    today,
    selectedYM,
    isViewingCurrentMonth,
    monthlyBankTransactions,
    kpis,
    addBankTransaction,
    editBankTransaction,
    removeBankTransaction,
  } = useFinance();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<BankTransaction | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [txType, setTxType] = useState<BankTransactionType>('income');
  const [category, setCategory] = useState<string>(INCOME_CATEGORIES[0]);
  const [concept, setConcept] = useState('');
  const [amountDisplay, setAmountDisplay] = useState('');
  const [txDate, setTxDate] = useState(today.iso);
  const [saving, setSaving] = useState(false);

  const openModal = (type: BankTransactionType) => {
    setEditingTx(null);
    setTxType(type);
    setCategory(type === 'income' ? INCOME_CATEGORIES[0] : MANUAL_BANK_EXPENSE_CATEGORIES[0]);
    setConcept('');
    setAmountDisplay('');
    setTxDate(
      isViewingCurrentMonth ? today.iso : toISODate(selectedYM.year, selectedYM.month, 1)
    );
    setModalOpen(true);
  };

  const openEditModal = (tx: BankTransaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setCategory(tx.category);
    setConcept(tx.concept);
    setAmountDisplay(formatCLPInput(tx.amount));
    setTxDate(tx.transaction_date);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseCLPInput(amountDisplay);
    if (amount <= 0 || !concept.trim()) return;

    setSaving(true);
    try {
      const payload = {
        type: txType,
        category,
        concept: concept.trim(),
        amount,
        transaction_date: txDate,
      };
      if (editingTx) {
        await editBankTransaction(editingTx.id, payload);
      } else {
        await addBankTransaction(payload);
      }
      setModalOpen(false);
      setEditingTx(null);
    } finally {
      setSaving(false);
    }
  };

  const monthlyIncome = monthlyBankTransactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyOutflow = monthlyBankTransactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const otherMonthsNet = kpis.currentBankBalance - (monthlyIncome - monthlyOutflow);

  // Mostrar en orden cronológico inverso en pantalla (más reciente arriba) conservando el saldo acumulado real
  const displayRows = [...monthlyBankTransactions].reverse();

  const sourceBadge = (sourceType: string) => {
    if (sourceType === 'fixed_expense') return 'Gasto fijo';
    if (sourceType === 'daily_expense') return 'Gasto diario';
    return 'Manual';
  };

  const categoryList = txType === 'income' ? INCOME_CATEGORIES : MANUAL_BANK_EXPENSE_CATEGORIES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Flujo Bancario (Cartola)</h1>
          <p className="text-sm text-neutral-500">
            Movimientos de cuenta en{' '}
            <span className="font-semibold text-[#030303]">{formatYearMonthLabel(selectedYM)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-[#F8F9FA] text-[#030303] px-4 py-2.5 text-xs sm:text-sm font-semibold hover:border-[#030303] hover:bg-neutral-200/70 transition-colors"
          >
            <Upload className="h-4 w-4" />
            <span>Cargar Cartola</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('income')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#030303] text-white px-4 py-2.5 text-xs sm:text-sm font-semibold hover:bg-neutral-800 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar Ingreso</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('expense')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#030303] bg-white text-[#030303] px-4 py-2.5 text-xs sm:text-sm font-semibold hover:bg-neutral-100 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Egreso Manual</span>
          </button>
        </div>
      </div>

      {/* Tarjetas resumen del banco */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#030303] bg-[#030303] text-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Saldo Actual en Banco
            </p>
            <Landmark className="h-4 w-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-bold tabular-nums mt-2">
            {formatCLP(kpis.currentBankBalance)}
          </p>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            {otherMonthsNet === 0
              ? 'Saldo acumulado total histórico'
              : `Incluye ${formatCLP(otherMonthsNet, { showSign: true })} de otros meses`}
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Ingresos del Mes
          </p>
          <p className="text-2xl font-bold tabular-nums text-emerald-700 mt-2">
            +{formatCLP(monthlyIncome)}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Sueldos, honorarios y abonos
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Egresos Bancarios del Mes
          </p>
          <p className="text-2xl font-bold tabular-nums text-red-600 mt-2">
            -{formatCLP(monthlyOutflow)}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Fijos pagados, débito y transferencias
          </p>
        </div>
      </div>

      {/* Libro mayor */}
      {displayRows.length === 0 ? (
        <EmptyState
          title={`Sin movimientos bancarios en ${formatYearMonthLabel(selectedYM)}`}
          description="Sube tu cartola bancaria (.xlsx o .csv) para cargar todo el mes de una vez, o registra ingresos y egresos manualmente."
          onPrimaryAction={() => openModal('income')}
          primaryLabel="Registrar primer ingreso"
          onSecondaryAction={() => setImportOpen(true)}
          secondaryLabel="Cargar Cartola Bancaria"
        />
      ) : (
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Concepto</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Origen</th>
                  <th className="py-3 px-4 text-right">Monto</th>
                  <th className="py-3 px-4 text-right">Saldo Acumulado</th>
                  <th className="py-3 px-3 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {displayRows.map((tx) => {
                  const isIncome = tx.type === 'income';
                  return (
                    <tr key={tx.id} className="hover:bg-[#F8F9FA]/70 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium text-neutral-600 tabular-nums">
                        {formatFullDateCL(tx.transaction_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                              isIncome
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-600'
                            }`}
                          >
                            {isIncome ? (
                              <ArrowUpRight className="h-4 w-4" />
                            ) : (
                              <ArrowDownLeft className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#030303] truncate max-w-[180px] sm:max-w-xs">
                              {tx.concept}
                            </p>
                            <p className="text-[11px] text-neutral-500">{tx.category}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 hidden sm:table-cell whitespace-nowrap">
                        <span className="inline-flex rounded-md border border-neutral-200 bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                          {sourceBadge(tx.source_type)}
                        </span>
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right whitespace-nowrap font-bold tabular-nums ${
                          isIncome ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {isIncome ? `+${formatCLP(tx.amount)}` : `-${formatCLP(tx.amount)}`}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-semibold tabular-nums text-[#030303]">
                        {formatCLP(tx.runningBalance)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {tx.source_type === 'manual' && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(tx)}
                              title="Editar movimiento manual"
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:bg-neutral-200/70 hover:text-[#030303]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`¿Eliminar el movimiento "${tx.concept}"?`)) {
                                  removeBankTransaction(tx.id);
                                }
                              }}
                              title="Eliminar movimiento manual"
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Registrar Ingreso / Egreso Manual */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px] p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200">
              <h2 className="text-base font-bold">
                {editingTx
                  ? 'Editar Movimiento Bancario'
                  : txType === 'income'
                    ? 'Registrar Ingreso Bancario'
                    : 'Registrar Egreso Manual'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {/* Toggle tipo */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F8F9FA] border border-neutral-200">
                <button
                  type="button"
                  onClick={() => {
                    setTxType('income');
                    setCategory(INCOME_CATEGORIES[0]);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    txType === 'income'
                      ? 'bg-[#030303] text-white'
                      : 'text-neutral-600 hover:text-[#030303]'
                  }`}
                >
                  Ingreso (+)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxType('expense');
                    setCategory(MANUAL_BANK_EXPENSE_CATEGORIES[0]);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    txType === 'expense'
                      ? 'bg-[#030303] text-white'
                      : 'text-neutral-600 hover:text-[#030303]'
                  }`}
                >
                  Egreso (-)
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                  Monto (CLP)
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
                    value={amountDisplay}
                    onChange={(e) => setAmountDisplay(formatCLPInput(e.target.value))}
                    placeholder="1.450.000"
                    className="w-full rounded-xl border border-[#030303] bg-[#F8F9FA] pl-9 pr-4 py-2.5 text-xl font-bold tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#030303]"
                  />
                </div>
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
                  {categoryList.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                  Concepto / Descripción
                </label>
                <input
                  type="text"
                  required
                  value={concept}
                  onChange={(e) => setConcept(e.target.value)}
                  placeholder={
                    txType === 'income'
                      ? 'Ej. Sueldo mensual, Bono, Transferencia...'
                      : 'Ej. Transferencia ahorro, Pago tarjeta...'
                  }
                  className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                  Fecha del movimiento
                </label>
                <input
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                />
                {txDate && (
                  <p className="mt-1 text-[11px] text-neutral-500">
                    {formatReadableDateCL(txDate)}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#030303] text-white px-5 py-2 text-sm font-semibold hover:bg-neutral-800 disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : editingTx ? 'Guardar cambios' : 'Guardar movimiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ImportStatementModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
};
