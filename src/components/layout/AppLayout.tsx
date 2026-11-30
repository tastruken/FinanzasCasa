import React, { useState } from 'react';
import {
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  LogOut,
  Plus,
  ReceiptText,
  Repeat,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFinance } from '../../context/FinanceContext';
import { formatTodayBanner, formatYearMonthLabel, MONTHS_ES } from '../../lib/dates';
import type { NavSection } from '../../types/finance';
import { ExportModal } from './ExportModal';

interface AppLayoutProps {
  activeSection: NavSection;
  onChangeSection: (section: NavSection) => void;
  onOpenQuickExpense: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Inicio', icon: LayoutDashboard },
  { id: 'fixed', label: 'Gastos Fijos', shortLabel: 'Fijos', icon: Repeat },
  { id: 'daily', label: 'Gastos Diarios', shortLabel: 'Diarios', icon: ReceiptText },
  { id: 'bank', label: 'Flujo Bancario', shortLabel: 'Banco', icon: Landmark },
];

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeSection,
  onChangeSection,
  onOpenQuickExpense,
  children,
}) => {
  const { user, signOut } = useAuth();
  const {
    today,
    selectedYM,
    isViewingCurrentMonth,
    setSelectedYM,
    goToToday,
    goToPrevMonth,
    goToNextMonth,
    toast,
  } = useFinance();

  const [exportOpen, setExportOpen] = useState(false);

  const yearOptions = Array.from({ length: 7 }, (_, idx) => today.year - 3 + idx);

  return (
    <div className="min-h-screen bg-white text-[#030303] flex">
      {/* Barra lateral limpia (Escritorio) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-neutral-200 bg-white z-30">
        <div className="px-6 py-5 border-b border-neutral-200 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#030303] text-white flex items-center justify-center shrink-0">
            <Wallet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-bold tracking-tight text-base leading-none">CasaFinanzas</p>
            <p className="text-[11px] text-neutral-500 mt-1 truncate">
              {user?.mode === 'supabase' ? 'Supabase Cloud' : 'Modo Local'}
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#030303] text-white font-semibold'
                    : 'text-neutral-600 hover:bg-[#F8F9FA] hover:text-[#030303]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-200 space-y-3">
          <button
            type="button"
            onClick={onOpenQuickExpense}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#030303] text-white py-2.5 px-4 text-sm font-semibold hover:bg-neutral-800 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Gasto</span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#030303] truncate">{user?.email}</p>
              <p className="text-[11px] text-neutral-400">Zona: America/Santiago</p>
            </div>
            <button
              type="button"
              onClick={signOut}
              title="Cerrar sesión"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 hover:text-[#030303]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Contenedor principal */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-24 lg:pb-10">
        {/* Barra superior de contexto */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-neutral-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            {/* Fecha actual detectada automáticamente */}
            <div className="flex items-center justify-between sm:justify-start gap-3">
              <div className="flex items-center gap-2.5">
                <div className="lg:hidden h-8 w-8 rounded-lg bg-[#030303] text-white flex items-center justify-center">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#030303]">
                    <CalendarCheck2 className="h-3.5 w-3.5 text-neutral-500" />
                    <span>{formatTodayBanner(today)}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 hidden sm:block">
                    Viendo periodo: <strong className="text-[#030303]">{formatYearMonthLabel(selectedYM)}</strong>
                  </p>
                </div>
              </div>

              {/* Botón cerrar sesión en móvil */}
              <button
                type="button"
                onClick={signOut}
                title="Cerrar sesión"
                className="lg:hidden h-8 w-8 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>

            {/* Selector rápido de Mes / Año + Volver a hoy + Exportar Excel */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-neutral-300 bg-[#F8F9FA] p-0.5">
                <button
                  type="button"
                  onClick={goToPrevMonth}
                  aria-label="Mes anterior"
                  className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-white text-[#030303] transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <select
                  aria-label="Seleccionar mes"
                  value={selectedYM.month}
                  onChange={(e) =>
                    setSelectedYM({ ...selectedYM, month: Number(e.target.value) })
                  }
                  className="bg-transparent text-xs sm:text-sm font-semibold text-[#030303] px-1.5 py-1 focus:outline-none cursor-pointer"
                >
                  {MONTHS_ES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Seleccionar año"
                  value={selectedYM.year}
                  onChange={(e) =>
                    setSelectedYM({ ...selectedYM, year: Number(e.target.value) })
                  }
                  className="bg-transparent text-xs sm:text-sm font-semibold text-[#030303] pr-1.5 py-1 focus:outline-none cursor-pointer"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={goToNextMonth}
                  aria-label="Mes siguiente"
                  className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-white text-[#030303] transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {!isViewingCurrentMonth && (
                <button
                  type="button"
                  onClick={goToToday}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#030303] bg-white px-3 py-2 text-xs font-semibold text-[#030303] hover:bg-neutral-100 transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Volver a hoy</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#030303] text-white px-3.5 py-2 text-xs font-semibold hover:bg-neutral-800 transition-colors ml-auto sm:ml-0"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Exportar Excel (.xlsx)</span>
                <span className="sm:hidden">Excel</span>
              </button>
            </div>
          </div>
        </header>

        {/* Contenido principal */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>

      {/* Botón flotante + Nuevo Gasto accesible desde cualquier pantalla */}
      <button
        type="button"
        onClick={onOpenQuickExpense}
        className="fixed bottom-20 right-4 lg:bottom-7 lg:right-7 z-30 inline-flex items-center gap-2 rounded-full bg-[#030303] text-white px-4 py-3.5 shadow-xl hover:bg-neutral-800 active:scale-95 transition-all"
        aria-label="Nuevo Gasto"
      >
        <Plus className="h-5 w-5" />
        <span className="text-sm font-semibold pr-1">Nuevo Gasto</span>
      </button>

      {/* Navegación inferior (Móviles) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-neutral-200 px-2 py-1.5">
        <div className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                  active ? 'bg-[#030303] text-white' : 'text-neutral-500 hover:text-[#030303]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="text-[11px] font-medium mt-0.5">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast notification */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm">
          <div
            className={`rounded-xl px-4 py-3 text-xs font-semibold shadow-lg border ${
              toast.tone === 'success'
                ? 'bg-[#030303] text-white border-[#030303]'
                : toast.tone === 'error'
                  ? 'bg-red-600 text-white border-red-700'
                  : 'bg-white text-[#030303] border-neutral-300'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
};
