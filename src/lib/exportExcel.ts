import type ExcelJSType from 'exceljs';
import type {
  BankTransactionWithBalance,
  DailyExpense,
  FixedExpense,
  FixedExpensePayment,
  YearMonth,
} from '../types/finance';
import { PAYMENT_METHOD_LABELS } from '../types/finance';
import {
  formatFullDateCL,
  getMonthName,
  getWeekdayName,
  isDateInYear,
  isDateInYearMonth,
  toISODate,
} from './dates';

export type ExportScope = 'month' | 'year';

interface ExportExcelParams {
  scope: ExportScope;
  selectedYM: YearMonth;
  fixedExpenses: FixedExpense[];
  fixedPayments: FixedExpensePayment[];
  dailyExpenses: DailyExpense[];
  bankLedgerWithBalance: BankTransactionWithBalance[];
  currentBankBalance: number;
}

const CLP_NUM_FMT = '"$"#,##0;-"$"#,##0;"$"0';

/**
 * Mitiga CSV / Excel Formula Injection anteponiendo un apóstrofo
 * si un texto ingresado por el usuario inicia con caracteres de fórmula.
 */
function sanitizeExcelText(value: string): string {
  const trimmed = value ?? '';
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function styleHeaderRow(row: ExcelJSType.Row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF030303' },
  };
  row.alignment = { vertical: 'middle' };
  row.height = 22;
}

function downloadBufferAsFile(buffer: ArrayBuffer, fileName: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportFinanceToExcel({
  scope,
  selectedYM,
  fixedExpenses,
  fixedPayments,
  dailyExpenses,
  bankLedgerWithBalance,
  currentBankBalance,
}: ExportExcelParams): Promise<string> {
  const { year, month } = selectedYM;
  const monthName = getMonthName(month);

  const filteredDaily = dailyExpenses
    .filter((d) =>
      scope === 'month'
        ? isDateInYearMonth(d.expense_date, selectedYM)
        : isDateInYear(d.expense_date, year)
    )
    .sort((a, b) => a.expense_date.localeCompare(b.expense_date));

  const filteredBank = bankLedgerWithBalance.filter((t) =>
    scope === 'month'
      ? isDateInYearMonth(t.transaction_date, selectedYM)
      : isDateInYear(t.transaction_date, year)
  );

  const monthsToInclude = scope === 'month' ? [month] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const fixedRows: Array<{
    periodo: string;
    nombre: string;
    categoria: string;
    vencimiento: string;
    estado: string;
    estimado: number;
    pagado: number;
    fechaPago: string;
  }> = [];

  let totalFixedPaid = 0;
  let totalFixedPending = 0;

  const activeTemplates = [...fixedExpenses]
    .filter((f) => f.active)
    .sort((a, b) => a.due_day - b.due_day);

  for (const m of monthsToInclude) {
    for (const tpl of activeTemplates) {
      const payment = fixedPayments.find(
        (p) =>
          p.fixed_expense_id === tpl.id && p.year === year && p.month === m && p.status === 'paid'
      );
      const dueIso = toISODate(year, m, tpl.due_day);
      const isPaid = Boolean(payment);
      const paidAmt = payment ? payment.paid_amount : 0;

      if (isPaid) {
        totalFixedPaid += paidAmt;
      } else {
        totalFixedPending += tpl.estimated_amount;
      }

      fixedRows.push({
        periodo: `${getMonthName(m)} ${year}`,
        nombre: sanitizeExcelText(tpl.name),
        categoria: sanitizeExcelText(tpl.category),
        vencimiento: formatFullDateCL(dueIso),
        estado: isPaid ? 'Pagado' : 'Pendiente',
        estimado: tpl.estimated_amount,
        pagado: paidAmt,
        fechaPago: payment ? formatFullDateCL(payment.paid_date) : '—',
      });
    }
  }

  const totalDaily = filteredDaily.reduce((acc, item) => acc + item.amount, 0);
  const totalSpent = totalFixedPaid + totalDaily;
  const totalIncome = filteredBank
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const netBalance = totalIncome - totalSpent;

  const categoryMap = new Map<string, number>();
  for (const row of fixedRows) {
    if (row.estado === 'Pagado') {
      categoryMap.set(row.categoria, (categoryMap.get(row.categoria) ?? 0) + row.pagado);
    }
  }
  for (const d of filteredDaily) {
    const safeCat = sanitizeExcelText(d.category);
    categoryMap.set(safeCat, (categoryMap.get(safeCat) ?? 0) + d.amount);
  }
  const categoryEntries = Array.from(categoryMap.entries()).sort((a, b) => b[1] - a[1]);

  const ExcelJSModule = await import('exceljs');
  const ExcelJS =
    (ExcelJSModule as unknown as { default?: typeof ExcelJSType }).default ?? ExcelJSModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CasaFinanzas';
  workbook.created = new Date();

  // 1. Pestaña: Resumen del Mes
  const wsSummary = workbook.addWorksheet('Resumen del Mes');
  wsSummary.columns = [
    { width: 44 },
    { width: 22 },
    { width: 16 },
  ];

  const titleRow = wsSummary.addRow([
    scope === 'month'
      ? `RESUMEN FINANCIERO DEL HOGAR — ${monthName.toUpperCase()} ${year}`
      : `RESUMEN FINANCIERO DEL HOGAR — AÑO ${year}`,
  ]);
  titleRow.font = { bold: true, size: 13 };
  wsSummary.addRow(['Moneda: Pesos Chilenos (CLP)']);
  wsSummary.addRow([]);

  const kpiHeader = wsSummary.addRow(['INDICADORES PRINCIPALES (KPIs)', 'MONTO (CLP)']);
  styleHeaderRow(kpiHeader);

  const kpiRows: Array<[string, number]> = [
    ['Saldo Actual en Banco (Acumulado)', currentBankBalance],
    ['Ingresos del Periodo', totalIncome],
    ['Gastos Fijos Pagados', totalFixedPaid],
    ['Gastos Diarios (Variables)', totalDaily],
    ['Gasto Total del Periodo', totalSpent],
    ['Gastos Fijos Pendientes', totalFixedPending],
    ['Balance Neto del Periodo (Ingresos - Gastos)', netBalance],
  ];
  for (const [label, value] of kpiRows) {
    const r = wsSummary.addRow([label, value]);
    r.getCell(2).numFmt = CLP_NUM_FMT;
  }

  wsSummary.addRow([]);
  const catHeader = wsSummary.addRow([
    'DESGLOSE DE GASTOS POR CATEGORÍA',
    'MONTO (CLP)',
    '% DEL TOTAL',
  ]);
  styleHeaderRow(catHeader);

  if (categoryEntries.length === 0) {
    const emptyRow = wsSummary.addRow(['Sin gastos registrados en este periodo', 0, '0%']);
    emptyRow.getCell(2).numFmt = CLP_NUM_FMT;
  } else {
    for (const [cat, amt] of categoryEntries) {
      const pct = totalSpent > 0 ? `${((amt / totalSpent) * 100).toFixed(1)}%` : '0%';
      const r = wsSummary.addRow([cat, amt, pct]);
      r.getCell(2).numFmt = CLP_NUM_FMT;
    }
    const totalRow = wsSummary.addRow(['TOTAL GASTADO', totalSpent, '100%']);
    totalRow.font = { bold: true };
    totalRow.getCell(2).numFmt = CLP_NUM_FMT;
  }

  // 2. Pestaña: Gastos Fijos
  const wsFixed = workbook.addWorksheet('Gastos Fijos');
  wsFixed.columns = [
    { header: 'Periodo', key: 'periodo', width: 18 },
    { header: 'Nombre', key: 'nombre', width: 28 },
    { header: 'Categoría', key: 'categoria', width: 20 },
    { header: 'Fecha Vencimiento', key: 'vencimiento', width: 18 },
    { header: 'Estado', key: 'estado', width: 14 },
    { header: 'Monto Estimado (CLP)', key: 'estimado', width: 22 },
    { header: 'Monto Real Pagado (CLP)', key: 'pagado', width: 22 },
    { header: 'Fecha de Pago', key: 'fechaPago', width: 16 },
  ];
  styleHeaderRow(wsFixed.getRow(1));

  if (fixedRows.length === 0) {
    wsFixed.addRow({
      periodo: scope === 'month' ? `${monthName} ${year}` : `${year}`,
      nombre: 'Sin gastos fijos registrados',
      categoria: '—',
      vencimiento: '—',
      estado: '—',
      estimado: 0,
      pagado: 0,
      fechaPago: '—',
    });
  } else {
    for (const row of fixedRows) {
      const added = wsFixed.addRow(row);
      added.getCell(6).numFmt = CLP_NUM_FMT;
      added.getCell(7).numFmt = CLP_NUM_FMT;
    }
  }

  // 3. Pestaña: Gastos Diarios
  const wsDaily = workbook.addWorksheet('Gastos Diarios');
  wsDaily.columns = [
    { header: 'Fecha', key: 'fecha', width: 14 },
    { header: 'Día de la Semana', key: 'dia', width: 18 },
    { header: 'Comercio / Descripción', key: 'comercio', width: 32 },
    { header: 'Categoría', key: 'categoria', width: 20 },
    { header: 'Medio de Pago', key: 'medio', width: 24 },
    { header: 'Monto (CLP)', key: 'monto', width: 18 },
  ];
  styleHeaderRow(wsDaily.getRow(1));

  if (filteredDaily.length === 0) {
    wsDaily.addRow({
      fecha: '—',
      dia: '—',
      comercio: 'Sin gastos diarios en este periodo',
      categoria: '—',
      medio: '—',
      monto: 0,
    });
  } else {
    for (const d of filteredDaily) {
      const added = wsDaily.addRow({
        fecha: formatFullDateCL(d.expense_date),
        dia: getWeekdayName(d.expense_date),
        comercio: sanitizeExcelText(d.description),
        categoria: sanitizeExcelText(d.category),
        medio: PAYMENT_METHOD_LABELS[d.payment_method] ?? d.payment_method,
        monto: d.amount,
      });
      added.getCell(6).numFmt = CLP_NUM_FMT;
    }
  }

  // 4. Pestaña: Movimientos Banco
  const wsBank = workbook.addWorksheet('Movimientos Banco');
  wsBank.columns = [
    { header: 'Fecha', key: 'fecha', width: 14 },
    { header: 'Tipo', key: 'tipo', width: 12 },
    { header: 'Categoría', key: 'categoria', width: 22 },
    { header: 'Concepto', key: 'concepto', width: 36 },
    { header: 'Monto (CLP)', key: 'monto', width: 18 },
    { header: 'Saldo Acumulado (CLP)', key: 'saldo', width: 22 },
  ];
  styleHeaderRow(wsBank.getRow(1));

  if (filteredBank.length === 0) {
    const added = wsBank.addRow({
      fecha: '—',
      tipo: '—',
      categoria: '—',
      concepto: 'Sin movimientos bancarios en este periodo',
      monto: 0,
      saldo: currentBankBalance,
    });
    added.getCell(5).numFmt = CLP_NUM_FMT;
    added.getCell(6).numFmt = CLP_NUM_FMT;
  } else {
    for (const t of filteredBank) {
      const added = wsBank.addRow({
        fecha: formatFullDateCL(t.transaction_date),
        tipo: t.type === 'income' ? 'Ingreso' : 'Egreso',
        categoria: sanitizeExcelText(t.category),
        concepto: sanitizeExcelText(t.concept),
        monto: t.type === 'income' ? t.amount : -t.amount,
        saldo: t.runningBalance,
      });
      added.getCell(5).numFmt = CLP_NUM_FMT;
      added.getCell(6).numFmt = CLP_NUM_FMT;
    }
  }

  const fileName =
    scope === 'month'
      ? `Finanzas_Hogar_${monthName}_${year}.xlsx`
      : `Finanzas_Hogar_Anual_${year}.xlsx`;

  const buffer = await workbook.xlsx.writeBuffer();
  downloadBufferAsFile(buffer, fileName);
  return fileName;
}
