import type ExcelJSType from 'exceljs';
import { getDaysInMonth, pad2 } from './dates';
import { DAILY_CATEGORIES, type BankTransaction, type BankTransactionType } from '../types/finance';

export interface ParsedStatementRow {
  rowId: string;
  selected: boolean;
  isDuplicate: boolean;
  transaction_date: string; // YYYY-MM-DD
  type: BankTransactionType;
  concept: string;
  amount: number;
  category: string;
  /** Si true y type === 'expense', se registra también en daily_expenses para alimentar el Dashboard */
  registerAsDailyExpense: boolean;
}

export interface RawSheetData {
  rows: string[][];
  headerRowIndex: number;
  headers: string[];
}

export interface ColumnMapping {
  dateCol: number;
  conceptCol: number;
  /** Modo 'split': columnas separadas Cargo/Abono. Modo 'single': una sola columna de monto (+ opcional tipo) */
  amountMode: 'split' | 'single';
  debitCol: number;
  creditCol: number;
  amountCol: number;
  typeCol: number;
}

const DAILY_CATEGORIES_FOR_BANK = new Set<string>(DAILY_CATEGORIES);

function normalizeHeaderText(val: string): string {
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function cellToString(val: unknown): string {
  if (val == null) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    // Usar UTC para fechas de celdas Excel y evitar desfase horario
    const y = val.getUTCFullYear();
    const m = pad2(val.getUTCMonth() + 1);
    const d = pad2(val.getUTCDate());
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.text === 'string') return obj.text.trim();
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((r) => String((r as { text?: string }).text ?? '')).join('').trim();
    }
    if (obj.result !== undefined) return cellToString(obj.result);
  }
  return String(val).trim();
}

/**
 * Parsea texto CSV / TSV / tabla pegada desde Excel o web bancaria.
 */
export function parseDelimitedText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  // Detectar delimitador predominante en las primeras 10 líneas
  const sample = lines.slice(0, 10).join('\n');
  const tabCount = (sample.match(/\t/g) ?? []).length;
  const semiCount = (sample.match(/;/g) ?? []).length;
  const commaCount = (sample.match(/,/g) ?? []).length;

  let delimiter = ',';
  if (tabCount >= semiCount && tabCount >= commaCount && tabCount > 0) {
    delimiter = '\t';
  } else if (semiCount >= commaCount && semiCount > 0) {
    delimiter = ';';
  }

  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

async function decodeTextFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return utf8;
  } catch {
    // Bancos chilenos antiguos suelen exportar CSV en Windows-1252 / ISO-8859-1
    return new TextDecoder('iso-8859-1').decode(buffer);
  }
}

/**
 * Lee un archivo .xlsx, .csv, .tsv o .txt y devuelve su matriz cruda de filas.
 */
export async function readStatementFile(file: File): Promise<string[][]> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.xls')) {
    throw new Error(
      'El formato .xls antiguo (Excel 97-2003) no es soportado directamente. Ábrelo en Excel o Google Sheets y guárdalo como .xlsx o .csv, o copia y pega las filas en la pestaña "Pegar texto".'
    );
  }

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
    const text = await decodeTextFile(file);
    return parseDelimitedText(text);
  }

  if (lowerName.endsWith('.xlsx')) {
    const ExcelJSModule = await import('exceljs');
    const ExcelJS =
      (ExcelJSModule as unknown as { default?: typeof ExcelJSType }).default ?? ExcelJSModule;
    const workbook = new ExcelJS.Workbook();
    const buffer = await file.arrayBuffer();
    await workbook.xlsx.load(buffer);

    // Elegir la hoja con más filas con contenido
    let bestSheet = workbook.worksheets[0];
    let bestCount = 0;
    for (const ws of workbook.worksheets) {
      if (ws.rowCount > bestCount) {
        bestCount = ws.rowCount;
        bestSheet = ws;
      }
    }

    if (!bestSheet) {
      throw new Error('El archivo Excel no contiene hojas legibles.');
    }

    const matrix: string[][] = [];
    bestSheet.eachRow({ includeEmpty: false }, (row: ExcelJSType.Row) => {
      const values = row.values as unknown[];
      // row.values en ExcelJS es 1-indexed (índice 0 vacío)
      const rowStrings = values.slice(1).map((cell) => cellToString(cell));
      if (rowStrings.some((s) => s.length > 0)) {
        matrix.push(rowStrings);
      }
    });
    return matrix;
  }

  throw new Error('Formato no soportado. Usa un archivo .xlsx, .csv, .tsv o pega las filas.');
}

/**
 * Encuentra la fila real de encabezados dentro de una cartola bancaria
 * (ignorando encabezados institucionales del banco arriba de la tabla).
 */
export function detectHeaderAndColumns(rows: string[][]): {
  sheet: RawSheetData;
  mapping: ColumnMapping;
} {
  if (rows.length === 0) {
    throw new Error('No se encontraron filas en la cartola.');
  }

  let bestRowIdx = 0;
  let bestScore = -1;

  const limit = Math.min(rows.length, 30);
  for (let i = 0; i < limit; i++) {
    const row = rows[i];
    if (row.filter((c) => c.trim().length > 0).length < 2) continue;

    let score = 0;
    for (const cell of row) {
      const h = normalizeHeaderText(cell);
      if (!h) continue;
      if (/\b(fecha|fec|date)\b/.test(h)) score += 3;
      if (/(descrip|detalle|glosa|concepto|movimiento|operacion|comercio)/.test(h)) score += 3;
      if (/(cargo|egreso|debito|giro|salida|cheque)/.test(h)) score += 2;
      if (/(abono|ingreso|credito|deposito|entrada)/.test(h)) score += 2;
      if (/(monto|importe|valor|total)/.test(h)) score += 2;
      if (/saldo/.test(h)) score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRowIdx = i;
    }
  }

  // Si no hubo encabezados claros, asumir fila 0 sin cabecera explícita si la fila 0 ya parece dato
  const hasExplicitHeader = bestScore >= 4;
  const headerRowIndex = hasExplicitHeader ? bestRowIdx : -1;

  const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const headers =
    headerRowIndex >= 0
      ? Array.from({ length: maxCols }, (_, idx) => rows[headerRowIndex][idx] || `Columna ${idx + 1}`)
      : Array.from({ length: maxCols }, (_, idx) => `Columna ${idx + 1}`);

  // Detectar índices de columnas por nombre
  let dateCol = -1;
  let conceptCol = -1;
  let debitCol = -1;
  let creditCol = -1;
  let amountCol = -1;
  let typeCol = -1;

  headers.forEach((rawH, idx) => {
    const h = normalizeHeaderText(rawH);
    if (dateCol === -1 && /(fecha|fec\.|date)/.test(h) && !/contable/.test(h)) {
      dateCol = idx;
    }
    if (conceptCol === -1 && /(descrip|detalle|glosa|concepto|movimiento|comercio|observ)/.test(h)) {
      conceptCol = idx;
    }
    if (debitCol === -1 && /(cargo|egreso|debito|giro|salida|cheque|retiro)/.test(h)) {
      debitCol = idx;
    }
    if (creditCol === -1 && /(abono|ingreso|credito|deposito|entrada)/.test(h)) {
      creditCol = idx;
    }
    if (amountCol === -1 && /(monto|importe|valor)/.test(h)) {
      amountCol = idx;
    }
    if (typeCol === -1 && /^(tipo|naturaleza|mov|signo)$/.test(h)) {
      typeCol = idx;
    }
  });

  // Fallback si la columna de fecha se llamaba "Fecha Contable" o similar
  if (dateCol === -1) {
    headers.forEach((rawH, idx) => {
      if (dateCol === -1 && /fecha|date/.test(normalizeHeaderText(rawH))) {
        dateCol = idx;
      }
    });
  }

  // Heurística por contenido si no hubo nombres claros
  const sampleDataRows = rows.slice(headerRowIndex + 1, headerRowIndex + 12);
  if (dateCol === -1) {
    for (let c = 0; c < maxCols; c++) {
      const hits = sampleDataRows.filter((r) => parseFlexibleDate(r[c] ?? '', 2026) !== null).length;
      if (hits >= Math.max(1, Math.floor(sampleDataRows.length / 2))) {
        dateCol = c;
        break;
      }
    }
  }
  if (dateCol === -1) dateCol = 0;

  if (conceptCol === -1) {
    let bestTextCol = -1;
    let bestLen = 0;
    for (let c = 0; c < maxCols; c++) {
      if (c === dateCol) continue;
      const avgLen =
        sampleDataRows.reduce((sum, r) => sum + (r[c]?.trim().length ?? 0), 0) /
        Math.max(1, sampleDataRows.length);
      const numericHits = sampleDataRows.filter((r) => parseFlexibleAmount(r[c] ?? '') !== null).length;
      if (avgLen > bestLen && numericHits < sampleDataRows.length * 0.7) {
        bestLen = avgLen;
        bestTextCol = c;
      }
    }
    conceptCol = bestTextCol !== -1 ? bestTextCol : Math.min(1, maxCols - 1);
  }

  const amountMode: 'split' | 'single' =
    debitCol !== -1 && creditCol !== -1 ? 'split' : 'single';

  if (amountMode === 'single' && amountCol === -1) {
    // Usar cargo, abono o primera columna numérica que no sea saldo
    if (debitCol !== -1) amountCol = debitCol;
    else if (creditCol !== -1) amountCol = creditCol;
    else {
      for (let c = 0; c < maxCols; c++) {
        if (c === dateCol || c === conceptCol) continue;
        if (/saldo/i.test(headers[c])) continue;
        const hits = sampleDataRows.filter((r) => parseFlexibleAmount(r[c] ?? '') !== null).length;
        if (hits > 0) {
          amountCol = c;
          break;
        }
      }
    }
  }

  return {
    sheet: { rows, headerRowIndex, headers },
    mapping: {
      dateCol,
      conceptCol,
      amountMode,
      debitCol: debitCol !== -1 ? debitCol : Math.min(2, maxCols - 1),
      creditCol: creditCol !== -1 ? creditCol : Math.min(3, maxCols - 1),
      amountCol: amountCol !== -1 ? amountCol : Math.min(2, maxCols - 1),
      typeCol,
    },
  };
}

/**
 * Parsea fechas en formatos chilenos e internacionales hacia YYYY-MM-DD.
 */
export function parseFlexibleDate(raw: string, fallbackYear: number): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD o YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (isValidYMD(year, month, day)) return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  // DD/MM/YYYY o DD-MM-YYYY o DD/MM/YY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (isValidYMD(year, month, day)) return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  // DD/MM o DD-MM (sin año, frecuente en cartolas de movimientos provisorios)
  m = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (isValidYMD(fallbackYear, month, day)) {
      return `${fallbackYear}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Serial numérico de Excel (ej. 46355)
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    if (serial > 30000 && serial < 70000) {
      const utcMs = Date.UTC(1899, 11, 30) + serial * 86400000;
      const dt = new Date(utcMs);
      return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
    }
  }

  return null;
}

function isValidYMD(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > getDaysInMonth(year, month)) return false;
  return true;
}

/**
 * Parsea un monto en CLP manteniendo signo negativo si existe (ej. "-$45.000", "(45.000)", "45.000,00").
 */
export function parseFlexibleAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s || s === '-' || s === '—') return null;

  let isNegative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    isNegative = true;
    s = s.slice(1, -1).trim();
  }
  if (s.includes('-')) {
    isNegative = true;
  }

  // Quitar símbolo moneda, espacios y signos
  s = s.replace(/[$\s+a-zA-Z-]/g, '');
  if (!s) return null;

  // Manejar decimales ",00" o ".00" al final
  if (/,\d{1,2}$/.test(s)) {
    s = s.replace(/,\d{1,2}$/, '');
  } else if (/\.\d{1,2}$/.test(s) && s.indexOf('.') === s.lastIndexOf('.')) {
    // Ej. "45000.00" (solo si hay un único punto y 2 dígitos finales)
    const afterDot = s.split('.')[1];
    if (afterDot.length <= 2) {
      s = s.split('.')[0];
    }
  }

  const digits = s.replace(/[.,]/g, '');
  if (!/^\d+$/.test(digits)) return null;

  const num = parseInt(digits, 10);
  if (!Number.isFinite(num) || num === 0) return null;
  return isNegative ? -num : num;
}

/**
 * Sugiere categoría y si debe contabilizarse como gasto diario en el Dashboard.
 */
export function inferCategoryForStatement(
  concept: string,
  type: BankTransactionType
): { category: string; registerAsDailyExpense: boolean } {
  const c = normalizeHeaderText(concept);

  if (type === 'income') {
    if (/(sueldo|remunerac|liquidac|haberes|salario|nomina)/.test(c)) {
      return { category: 'Sueldo', registerAsDailyExpense: false };
    }
    if (/(honorario|boleta|proyecto|asesor|freelance|factura)/.test(c)) {
      return { category: 'Proyectos/Honorarios', registerAsDailyExpense: false };
    }
    if (/(tef|transfer|abono|traspaso|deposito)/.test(c)) {
      return { category: 'Transferencias recibidas', registerAsDailyExpense: false };
    }
    return { category: 'Otros ingresos', registerAsDailyExpense: false };
  }

  // Egresos
  if (/(lider|jumbo|santa isabel|unimarc|tottus|acuenta|mayorista|supermerc|ekono)/.test(c)) {
    return { category: 'Supermercado', registerAsDailyExpense: true };
  }
  if (/(almacen|minimarket|bodega|botilleria|carniceria|ok market|oxxo|kiosco)/.test(c)) {
    return { category: 'Almacén', registerAsDailyExpense: true };
  }
  if (/(feria|verduleria|fruteria)/.test(c)) {
    return { category: 'Feria', registerAsDailyExpense: true };
  }
  if (/(uber eats|rappi|pedidosya|pedidos ya|restaur|cafe|starbucks|mcdonald|burger|pizza|sushi|almuerzo|panaderia|pasteleria|comida)/.test(c)) {
    return { category: 'Comida/Delivery', registerAsDailyExpense: true };
  }
  if (/(copec|shell|petrobras|aramco|bencina|combust|bip|metro|uber|cabify|didi|tag|autopista|peaje|estacionamiento)/.test(c)) {
    return { category: 'Transporte/Bencina', registerAsDailyExpense: true };
  }
  if (/(farmacia|cruz verde|salcobrand|ahumada|dr simi|clinica|isapre|fonasa|consulta|medico|dental|salud)/.test(c)) {
    return { category: 'Salud', registerAsDailyExpense: true };
  }
  if (/(vet|veterinar|mascota|pet|alimento perro|alimento gato)/.test(c)) {
    return { category: 'Mascota', registerAsDailyExpense: true };
  }
  if (/(sodimac|easy|ikea|casaideas|hogar|ferreteria|arriendo|dividendo|enel|cge|chilquinta|aguas|metrogas|lipigas|abastible|entel|movistar|wom|claro|vtr|mundo)/.test(c)) {
    return { category: 'Hogar', registerAsDailyExpense: true };
  }
  if (/(netflix|spotify|disney|hbo|max|prime video|youtube|cine|hoyts|cinemark|teatro|bar|pub)/.test(c)) {
    return { category: 'Ocio', registerAsDailyExpense: true };
  }
  if (/(pago tarjeta|pago tc|cmr|cuota tarjeta|credito)/.test(c)) {
    return { category: 'Pago Tarjeta de Crédito', registerAsDailyExpense: false };
  }
  if (/(comision|mantencion|seguro desgrav|impuesto)/.test(c)) {
    return { category: 'Comisión bancaria', registerAsDailyExpense: false };
  }
  if (/(tef|transfer|traspaso)/.test(c)) {
    return { category: 'Transferencia saliente', registerAsDailyExpense: false };
  }

  return { category: 'Otros', registerAsDailyExpense: true };
}

export function isDailyCompatibleCategory(category: string): boolean {
  return DAILY_CATEGORIES_FOR_BANK.has(category);
}

/**
 * Convierte filas crudas de la cartola usando el mapeo seleccionado y detecta duplicados.
 */
export function buildParsedStatementRows(
  sheet: RawSheetData,
  mapping: ColumnMapping,
  fallbackYear: number,
  existingTransactions: BankTransaction[]
): ParsedStatementRow[] {
  const dataRows = sheet.rows.slice(sheet.headerRowIndex + 1);
  const parsed: ParsedStatementRow[] = [];

  dataRows.forEach((row, idx) => {
    const rawDate = row[mapping.dateCol] ?? '';
    const isoDate = parseFlexibleDate(rawDate, fallbackYear);
    if (!isoDate) return;

    const rawConcept = (row[mapping.conceptCol] ?? '').trim();
    const concept = rawConcept || 'Movimiento cartola';

    // Ignorar filas típicas de resumen / saldo final en cartolas
    if (/^(saldo inicial|saldo final|saldo anterior|totales?)$/i.test(concept)) return;

    let type: BankTransactionType = 'expense';
    let amount = 0;

    if (mapping.amountMode === 'split') {
      const debitVal = parseFlexibleAmount(row[mapping.debitCol] ?? '');
      const creditVal = parseFlexibleAmount(row[mapping.creditCol] ?? '');

      if (creditVal !== null && Math.abs(creditVal) > 0 && (debitVal === null || debitVal === 0)) {
        type = 'income';
        amount = Math.abs(creditVal);
      } else if (debitVal !== null && Math.abs(debitVal) > 0) {
        type = 'expense';
        amount = Math.abs(debitVal);
      } else {
        return;
      }
    } else {
      const singleVal = parseFlexibleAmount(row[mapping.amountCol] ?? '');
      if (singleVal === null) return;

      amount = Math.abs(singleVal);

      if (mapping.typeCol >= 0) {
        const typeStr = normalizeHeaderText(row[mapping.typeCol] ?? '');
        if (/(abono|ingreso|cred|deposito|\+|c)/.test(typeStr)) {
          type = 'income';
        } else if (/(cargo|egreso|deb|giro|-|d)/.test(typeStr)) {
          type = 'expense';
        } else {
          type = singleVal > 0 ? 'income' : 'expense';
        }
      } else {
        // Si no hay columna tipo explícita, negativo = egreso, positivo = ingreso
        // (salvo que la columna elegida se llame "Cargo"/"Egreso")
        const headerNorm = normalizeHeaderText(sheet.headers[mapping.amountCol] ?? '');
        if (/(cargo|egreso|debito|giro)/.test(headerNorm)) {
          type = 'expense';
        } else if (/(abono|ingreso|credito|deposito)/.test(headerNorm)) {
          type = 'income';
        } else {
          type = singleVal < 0 ? 'expense' : 'income';
        }
      }
    }

    if (amount <= 0) return;

    const { category, registerAsDailyExpense } = inferCategoryForStatement(concept, type);
    const normalizedConcept = normalizeHeaderText(concept);

    const isDuplicate = existingTransactions.some(
      (ex) =>
        ex.transaction_date === isoDate &&
        ex.type === type &&
        ex.amount === amount &&
        (normalizeHeaderText(ex.concept) === normalizedConcept ||
          normalizeHeaderText(ex.concept).includes(normalizedConcept) ||
          normalizedConcept.includes(normalizeHeaderText(ex.concept)))
    );

    parsed.push({
      rowId: `stmt_${idx}_${isoDate}_${amount}`,
      selected: !isDuplicate,
      isDuplicate,
      transaction_date: isoDate,
      type,
      concept,
      amount,
      category,
      registerAsDailyExpense,
    });
  });

  return parsed;
}
