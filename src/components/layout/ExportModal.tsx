import React from 'react';
import { Calendar, CalendarRange, FileSpreadsheet, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { formatYearMonthLabel } from '../../lib/dates';
import { exportFinanceToExcel, type ExportScope } from '../../lib/exportExcel';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ open, onClose }) => {
  const {
    selectedYM,
    fixedExpenses,
    fixedPayments,
    dailyExpenses,
    bankLedgerWithBalance,
    kpis,
    showToast,
  } = useFinance();

  if (!open) return null;

  const handleExport = async (scope: ExportScope) => {
    const fileName = await exportFinanceToExcel({
      scope,
      selectedYM,
      fixedExpenses,
      fixedPayments,
      dailyExpenses,
      bankLedgerWithBalance,
      currentBankBalance: kpis.currentBankBalance,
    });
    showToast(`Archivo descargado: ${fileName}`, 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#030303] text-white flex items-center justify-center">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">Exportar a Excel (.xlsx)</h2>
              <p className="text-xs text-neutral-500">4 pestañas estructuradas en formato CLP</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <button
            type="button"
            onClick={() => handleExport('month')}
            className="w-full text-left rounded-xl border border-[#030303] bg-[#F8F9FA] hover:bg-neutral-200/70 p-4 transition-colors group"
          >
            <div className="flex items-start gap-3">
              <Calendar className="h-5 w-5 text-[#030303] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-[#030303]">
                  Mes Seleccionado ({formatYearMonthLabel(selectedYM)})
                </p>
                <p className="text-xs text-neutral-600 mt-1">
                  Incluye Resumen del Mes, Gastos Fijos, Gastos Diarios y Movimientos Banco solo de{' '}
                  {formatYearMonthLabel(selectedYM)}.
                </p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleExport('year')}
            className="w-full text-left rounded-xl border border-neutral-300 bg-white hover:border-[#030303] hover:bg-[#F8F9FA] p-4 transition-colors"
          >
            <div className="flex items-start gap-3">
              <CalendarRange className="h-5 w-5 text-[#030303] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-[#030303]">Todo el Año ({selectedYM.year})</p>
                <p className="text-xs text-neutral-600 mt-1">
                  Consolida los 12 meses de {selectedYM.year} con balance anual, gastos fijos mes a
                  mes, gastos diarios y cartola bancaria.
                </p>
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
