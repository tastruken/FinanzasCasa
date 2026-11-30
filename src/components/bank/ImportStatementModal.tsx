import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckSquare,
  ClipboardPaste,
  FileSpreadsheet,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  buildParsedStatementRows,
  detectHeaderAndColumns,
  parseDelimitedText,
  readStatementFile,
  type ColumnMapping,
  type ParsedStatementRow,
  type RawSheetData,
} from '../../lib/bankStatementParser';
import { formatFullDateCL } from '../../lib/dates';
import { formatCLP, formatCLPInput, parseCLPInput } from '../../lib/format';
import {
  DAILY_CATEGORIES,
  INCOME_CATEGORIES,
  MANUAL_BANK_EXPENSE_CATEGORIES,
} from '../../types/finance';

interface ImportStatementModalProps {
  open: boolean;
  onClose: () => void;
}

const EXPENSE_CATEGORY_OPTIONS = [
  ...DAILY_CATEGORIES,
  ...MANUAL_BANK_EXPENSE_CATEGORIES.filter(
    (c) => !(DAILY_CATEGORIES as readonly string[]).includes(c)
  ),
];

export const ImportStatementModal: React.FC<ImportStatementModalProps> = ({ open, onClose }) => {
  const { selectedYM, bankTransactions, importStatement } = useFinance();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<'source' | 'review'>('source');
  const [sourceTab, setSourceTab] = useState<'file' | 'paste'>('file');
  const [pastedText, setPastedText] = useState('');
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rawSheet, setRawSheet] = useState<RawSheetData | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [rows, setRows] = useState<ParsedStatementRow[]>([]);
  const [showMapping, setShowMapping] = useState(false);
  const [openingBalanceDisplay, setOpeningBalanceDisplay] = useState('');

  const resetAll = () => {
    setStep('source');
    setSourceTab('file');
    setPastedText('');
    setFileName('');
    setParsing(false);
    setImporting(false);
    setError(null);
    setRawSheet(null);
    setMapping(null);
    setRows([]);
    setShowMapping(false);
    setOpeningBalanceDisplay('');
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const processMatrix = (matrix: string[][], label: string) => {
    const { sheet, mapping: detected } = detectHeaderAndColumns(matrix);
    const parsed = buildParsedStatementRows(
      sheet,
      detected,
      selectedYM.year,
      bankTransactions
    );
    if (parsed.length === 0) {
      throw new Error(
        'No se pudieron detectar movimientos con fecha y monto válidos. Ajusta el formato o revisa las columnas.'
      );
    }
    setFileName(label);
    setRawSheet(sheet);
    setMapping(detected);
    setRows(parsed);
    setStep('review');
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setParsing(true);
    try {
      const matrix = await readStatementFile(file);
      processMatrix(matrix, file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo');
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParsePasted = () => {
    setError(null);
    const matrix = parseDelimitedText(pastedText);
    if (matrix.length === 0) {
      setError('Pega al menos una fila con fecha, concepto y monto.');
      return;
    }
    try {
      processMatrix(matrix, 'Texto pegado');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo interpretar el texto pegado');
    }
  };

  const handleMappingChange = (next: ColumnMapping) => {
    setMapping(next);
    if (rawSheet) {
      const rebuilt = buildParsedStatementRows(
        rawSheet,
        next,
        selectedYM.year,
        bankTransactions
      );
      setRows(rebuilt);
    }
  };

  const updateRow = (rowId: string, patch: Partial<ParsedStatementRow>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let dailyCount = 0;
    for (const r of selectedRows) {
      if (r.type === 'income') income += r.amount;
      else {
        expense += r.amount;
        if (r.registerAsDailyExpense) dailyCount++;
      }
    }
    return { income, expense, dailyCount };
  }, [selectedRows]);

  const duplicateCount = useMemo(() => rows.filter((r) => r.isDuplicate).length, [rows]);

  const allSelected = rows.length > 0 && rows.every((r) => r.selected);

  const toggleAll = () => {
    const target = !allSelected;
    setRows((prev) => prev.map((r) => ({ ...r, selected: target })));
  };

  const handleImport = async () => {
    const openingBalance = parseCLPInput(openingBalanceDisplay);
    if (selectedRows.length === 0 && openingBalance <= 0) return;

    setImporting(true);
    setError(null);
    try {
      const itemsToSave = selectedRows.map((r) => ({
        type: r.type,
        category: r.category,
        concept: r.concept,
        amount: r.amount,
        transaction_date: r.transaction_date,
        registerAsDailyExpense: r.type === 'expense' && r.registerAsDailyExpense,
      }));

      // Si el usuario indicó un saldo inicial previo a la cartola, insertarlo con la fecha mínima
      if (openingBalance > 0) {
        const earliestDate =
          selectedRows.length > 0
            ? [...selectedRows]
                .map((r) => r.transaction_date)
                .sort((a, b) => a.localeCompare(b))[0]
            : `${selectedYM.year}-${String(selectedYM.month).padStart(2, '0')}-01`;

        itemsToSave.unshift({
          type: 'income',
          category: 'Otros ingresos',
          concept: 'Saldo inicial previo a cartola',
          amount: openingBalance,
          transaction_date: earliestDate,
          registerAsDailyExpense: false,
        });
      }

      await importStatement(itemsToSave);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al importar movimientos');
    } finally {
      setImporting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px] p-0 sm:p-4">
      <div className="w-full sm:max-w-4xl rounded-t-3xl sm:rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 shrink-0">
          <div className="flex items-center gap-3">
            {step === 'review' && (
              <button
                type="button"
                onClick={() => setStep('source')}
                className="h-8 w-8 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-600 hover:bg-neutral-100"
                title="Volver a elegir archivo"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="text-base font-bold tracking-tight">
                {step === 'source'
                  ? 'Cargar Cartola Bancaria'
                  : `Revisar Cartola (${fileName})`}
              </h2>
              <p className="text-xs text-neutral-500">
                {step === 'source'
                  ? 'Sube tu archivo .xlsx / .csv del banco o pega la tabla para importar el mes completo.'
                  : 'Verifica fechas, categorías y decide qué egresos alimentar al Dashboard.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {step === 'source' ? (
            <>
              {/* Tabs archivo vs pegar */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F8F9FA] border border-neutral-200 max-w-md">
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('file');
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    sourceTab === 'file'
                      ? 'bg-[#030303] text-white'
                      : 'text-neutral-600 hover:text-[#030303]'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Subir .xlsx o .csv</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('paste');
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    sourceTab === 'paste'
                      ? 'bg-[#030303] text-white'
                      : 'text-neutral-600 hover:text-[#030303]'
                  }`}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Pegar desde Excel / Web</span>
                </button>
              </div>

              {sourceTab === 'file' ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = e.dataTransfer.files?.[0];
                    handleFileChange(dropped);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer rounded-2xl border-2 border-dashed border-neutral-300 hover:border-[#030303] bg-[#F8F9FA] p-10 text-center transition-colors"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.csv,.tsv,.txt,.xls"
                    className="hidden"
                    onChange={(e) => handleFileChange(e.target.files?.[0])}
                  />
                  <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center shadow-sm">
                    <Upload className="h-5 w-5 text-[#030303]" />
                  </div>
                  <p className="text-sm font-bold text-[#030303]">
                    {parsing
                      ? 'Leyendo cartola...'
                      : 'Haz clic o arrastra tu cartola aquí (.xlsx o .csv)'}
                  </p>
                  <p className="text-xs text-neutral-500 mt-1.5 max-w-md mx-auto">
                    Detecta automáticamente cabeceras de bancos chilenos (Fecha, Descripción,
                    Cargos/Abonos o Monto) y clasifica comercios en CLP.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-neutral-600">
                    Copia las filas de tu cartola desde Excel o desde el sitio de tu banco y
                    pégalas aquí:
                  </label>
                  <textarea
                    rows={8}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={`Fecha\tDescripción\tCargo\tAbono\n01/11/2026\tSueldo Mensual\t\t1.450.000\n03/11/2026\tSupermercado Líder\t68.400\t\n05/11/2026\tCopec Estación\t45.000\t`}
                    className="w-full rounded-xl border border-neutral-300 bg-[#F8F9FA] p-3.5 text-xs font-mono focus:bg-white focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleParsePasted}
                      className="rounded-xl bg-[#030303] text-white px-5 py-2.5 text-xs font-semibold hover:bg-neutral-800"
                    >
                      Analizar filas pegadas
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                  {error}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Barra resumen de detección y botón de ajuste de columnas */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-[#F8F9FA] p-4">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <span className="text-neutral-500">Seleccionados:</span>{' '}
                    <strong className="text-[#030303]">
                      {selectedRows.length} / {rows.length}
                    </strong>
                  </div>
                  <div>
                    <span className="text-neutral-500">Ingresos:</span>{' '}
                    <strong className="text-emerald-700 tabular-nums">
                      +{formatCLP(summary.income)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-neutral-500">Egresos:</span>{' '}
                    <strong className="text-red-600 tabular-nums">
                      -{formatCLP(summary.expense)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-neutral-500">A Gastos Diarios:</span>{' '}
                    <strong className="text-[#030303]">{summary.dailyCount}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMapping((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:border-[#030303] self-start md:self-auto"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{showMapping ? 'Ocultar columnas' : 'Ajustar columnas'}</span>
                </button>
              </div>

              {/* Panel de mapeo manual de columnas */}
              {showMapping && rawSheet && mapping && (
                <div className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-3 text-xs">
                  <p className="font-bold text-[#030303]">Mapeo de columnas detectado</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                        Columna Fecha
                      </label>
                      <select
                        value={mapping.dateCol}
                        onChange={(e) =>
                          handleMappingChange({ ...mapping, dateCol: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5"
                      >
                        {rawSheet.headers.map((h, idx) => (
                          <option key={idx} value={idx}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                        Columna Descripción
                      </label>
                      <select
                        value={mapping.conceptCol}
                        onChange={(e) =>
                          handleMappingChange({ ...mapping, conceptCol: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5"
                      >
                        {rawSheet.headers.map((h, idx) => (
                          <option key={idx} value={idx}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                        Formato Montos
                      </label>
                      <select
                        value={mapping.amountMode}
                        onChange={(e) =>
                          handleMappingChange({
                            ...mapping,
                            amountMode: e.target.value as 'split' | 'single',
                          })
                        }
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5"
                      >
                        <option value="split">Cargos y Abonos separados</option>
                        <option value="single">Una sola columna Monto</option>
                      </select>
                    </div>

                    {mapping.amountMode === 'split' ? (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                            Columna Cargos (-)
                          </label>
                          <select
                            value={mapping.debitCol}
                            onChange={(e) =>
                              handleMappingChange({ ...mapping, debitCol: Number(e.target.value) })
                            }
                            className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5"
                          >
                            {rawSheet.headers.map((h, idx) => (
                              <option key={idx} value={idx}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                            Columna Abonos (+)
                          </label>
                          <select
                            value={mapping.creditCol}
                            onChange={(e) =>
                              handleMappingChange({
                                ...mapping,
                                creditCol: Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5"
                          >
                            {rawSheet.headers.map((h, idx) => (
                              <option key={idx} value={idx}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                          Columna Monto
                        </label>
                        <select
                          value={mapping.amountCol}
                          onChange={(e) =>
                            handleMappingChange({ ...mapping, amountCol: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5"
                        >
                          {rawSheet.headers.map((h, idx) => (
                            <option key={idx} value={idx}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {duplicateCount > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>
                    Se detectaron <strong>{duplicateCount}</strong> posibles movimientos ya existentes
                    y se desmarcaron automáticamente para evitar duplicados.
                  </span>
                </div>
              )}

              {/* Saldo inicial opcional + controles de selección */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={toggleAll}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#030303] hover:underline self-start"
                >
                  <CheckSquare className="h-4 w-4" />
                  <span>{allSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <label className="text-xs text-neutral-600 whitespace-nowrap">
                    Saldo inicial previo (opcional):
                  </label>
                  <div className="relative w-36">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">
                      $
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={openingBalanceDisplay}
                      onChange={(e) => setOpeningBalanceDisplay(formatCLPInput(e.target.value))}
                      placeholder="0"
                      className="w-full rounded-lg border border-neutral-300 pl-6 pr-2.5 py-1.5 text-xs font-semibold tabular-nums focus:border-[#030303] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Tabla de vista previa */}
              <div className="rounded-2xl border border-neutral-200 overflow-hidden">
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#F8F9FA] border-b border-neutral-200 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 z-10">
                      <tr>
                        <th className="py-2.5 px-3 w-8">Incluir</th>
                        <th className="py-2.5 px-3">Fecha</th>
                        <th className="py-2.5 px-3">Tipo</th>
                        <th className="py-2.5 px-3 min-w-[180px]">Concepto</th>
                        <th className="py-2.5 px-3">Categoría</th>
                        <th className="py-2.5 px-3 text-right">Monto</th>
                        <th className="py-2.5 px-3 text-center" title="Registrar también en Gastos Diarios para gráficos del Dashboard">
                          En Gastos Diarios
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {rows.map((r) => {
                        const categories =
                          r.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORY_OPTIONS;
                        return (
                          <tr
                            key={r.rowId}
                            className={r.selected ? 'bg-white' : 'bg-neutral-50/70 opacity-60'}
                          >
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={r.selected}
                                onChange={(e) =>
                                  updateRow(r.rowId, { selected: e.target.checked })
                                }
                                className="h-4 w-4 accent-[#030303] cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-neutral-600">
                              {formatFullDateCL(r.transaction_date)}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextType = r.type === 'income' ? 'expense' : 'income';
                                  updateRow(r.rowId, {
                                    type: nextType,
                                    category:
                                      nextType === 'income'
                                        ? INCOME_CATEGORIES[0]
                                        : 'Otros',
                                    registerAsDailyExpense: nextType === 'expense',
                                  });
                                }}
                                title="Clic para cambiar entre Ingreso y Egreso"
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${
                                  r.type === 'income'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-red-50 text-red-700 border-red-200'
                                }`}
                              >
                                {r.type === 'income' ? 'Ingreso' : 'Egreso'}
                              </button>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={r.concept}
                                  onChange={(e) =>
                                    updateRow(r.rowId, { concept: e.target.value })
                                  }
                                  className="w-full rounded-md border border-transparent hover:border-neutral-300 focus:border-[#030303] bg-transparent px-1.5 py-1 text-xs font-medium text-[#030303] focus:bg-white focus:outline-none"
                                />
                                {r.isDuplicate && (
                                  <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    Duplicado
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                value={r.category}
                                onChange={(e) =>
                                  updateRow(r.rowId, { category: e.target.value })
                                }
                                className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-xs focus:border-[#030303] focus:outline-none"
                              >
                                {categories.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right whitespace-nowrap font-bold tabular-nums ${
                                r.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {r.type === 'income'
                                ? `+${formatCLP(r.amount)}`
                                : `-${formatCLP(r.amount)}`}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {r.type === 'expense' ? (
                                <input
                                  type="checkbox"
                                  checked={r.registerAsDailyExpense}
                                  onChange={(e) =>
                                    updateRow(r.rowId, {
                                      registerAsDailyExpense: e.target.checked,
                                    })
                                  }
                                  className="h-4 w-4 accent-[#030303] cursor-pointer"
                                />
                              ) : (
                                <span className="text-neutral-300">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-neutral-200 bg-[#F8F9FA] flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-neutral-500 hidden sm:block">
            {step === 'review'
              ? 'Los egresos marcados "En Gastos Diarios" también alimentarán los gráficos del Dashboard.'
              : 'Compatible con archivos .xlsx, .csv o texto copiado de tu banco.'}
          </p>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-neutral-700 hover:bg-neutral-100"
            >
              Cancelar
            </button>
            {step === 'review' && (
              <button
                type="button"
                disabled={
                  importing ||
                  (selectedRows.length === 0 && parseCLPInput(openingBalanceDisplay) <= 0)
                }
                onClick={handleImport}
                className="rounded-xl bg-[#030303] text-white px-5 py-2 text-xs sm:text-sm font-semibold hover:bg-neutral-800 disabled:opacity-50"
              >
                {importing
                  ? 'Importando a Supabase...'
                  : `Importar ${selectedRows.length} ${selectedRows.length === 1 ? 'movimiento' : 'movimientos'}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
