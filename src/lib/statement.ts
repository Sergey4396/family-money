import { toISODate } from "@/lib/dates";

export type RawCell = string | number | Date | boolean | null | undefined;

export type ParsedSheet = {
  /** Названия столбцов (или «Столбец N», если заголовок пустой). */
  headers: string[];
  /** Строки таблицы без строки заголовков. */
  rows: RawCell[][];
};

/** Индексы столбцов; -1 означает «не выбран». */
export type ColumnMapping = {
  dateCol: number;
  amountCol: number;
  expenseCol: number;
  noteCol: number;
};

export type ImportItem = {
  date: string;
  amount: number;
  note: string;
};

export type ExtractedExpenses = {
  items: ImportItem[];
  skipped: number;
};

export type KeyedImportItem = ImportItem & { importKey: string };

// ---------------------------------------------------------------------------
// Чтение файла
// ---------------------------------------------------------------------------

function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^\uFEFF/, "");
  } catch {
    try {
      return new TextDecoder("windows-1251").decode(buffer);
    } catch {
      return new TextDecoder("utf-8").decode(buffer).replace(/^\uFEFF/, "");
    }
  }
}

function countOutsideQuotes(line: string, char: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === char) {
      count++;
    }
  }
  return count;
}

export function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .slice(0, 25);

  if (lines.length === 0) {
    return ";";
  }

  const candidates = [";", "\t", ","];
  let best = ";";
  let bestScore = -1;

  candidates.forEach((candidate, order) => {
    const frequency = new Map<number, number>();
    for (const line of lines) {
      const count = countOutsideQuotes(line, candidate);
      if (count > 0) {
        frequency.set(count, (frequency.get(count) ?? 0) + 1);
      }
    }
    for (const [count, times] of frequency) {
      // Чаще всего встречающееся число разделителей важнее их количества:
      // запятые внутри описаний не должны перебивать настоящий разделитель.
      const score = times * 1000 + count * 10 - order;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
  });

  return best;
}

/** Разбор CSV с поддержкой кавычек, удвоенных кавычек и переводов строк в полях. */
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field === "") {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function isBlank(cell: RawCell): boolean {
  return (
    cell === null ||
    cell === undefined ||
    (typeof cell === "string" && cell.trim() === "")
  );
}

const HEADER_KEYWORDS = [
  "дата",
  "date",
  "сумма",
  "amount",
  "расход",
  "приход",
  "описание",
  "назначение",
  "комментарий",
  "категория",
  "контрагент",
  "остаток",
  "баланс",
  "статус",
  "валюта",
  "номер",
];

function normalizeCell(cell: RawCell): RawCell {
  if (typeof cell === "string") {
    return cell.trim();
  }
  return cell;
}

function cellToText(cell: RawCell): string {
  if (cell === null || cell === undefined) {
    return "";
  }
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? "" : toISODate(cell);
  }
  return String(cell).replace(/\s+/g, " ").trim();
}

/**
 * Превращает «сырую» таблицу в лист с заголовками: находит строку заголовков
 * (выписки часто начинаются с шапки банка), убирает пустые строки и столбцы.
 */
export function buildSheet(table: RawCell[][]): ParsedSheet {
  const cleaned = table
    .map((row) => row.map(normalizeCell))
    .filter((row) => row.some((cell) => !isBlank(cell)));

  if (cleaned.length === 0) {
    throw new Error("Файл пустой или в нём нет таблицы");
  }

  const maxCols = cleaned.reduce((max, row) => Math.max(max, row.length), 0);
  const padded: RawCell[][] = cleaned.map((row) => {
    const copy = row.slice();
    while (copy.length < maxCols) {
      copy.push(null);
    }
    return copy;
  });

  const scanLimit = Math.min(padded.length, 40);
  let headerIndex = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < scanLimit; i++) {
    const texts = padded[i].map((cell) => cellToText(cell).toLowerCase());
    const nonEmpty = padded[i].filter((cell) => !isBlank(cell)).length;
    const hasDate = texts.some((text) => /дат|date|период/.test(text));
    const hasMoney = texts.some((text) =>
      /сумма|amount|расход|списан|приход|поступ|оборот|debit|credit/.test(text),
    );

    let score = 0;
    if (hasDate && hasMoney) {
      score += 100;
    } else if (hasDate || hasMoney) {
      score += 10;
    }
    score += texts.filter((text) =>
      HEADER_KEYWORDS.some((keyword) => text.includes(keyword)),
    ).length;
    if (nonEmpty < 2) {
      score -= 50;
    }

    if (score > bestScore) {
      bestScore = score;
      headerIndex = i;
    }
  }

  // Если ни одна строка не похожа на заголовки, берём самую «широкую» из первых.
  if (bestScore < 2) {
    let widest = -1;
    for (let i = 0; i < Math.min(padded.length, 10); i++) {
      const nonEmpty = padded[i].filter((cell) => !isBlank(cell)).length;
      if (nonEmpty > widest) {
        widest = nonEmpty;
        headerIndex = i;
      }
    }
  }

  const headerRow = padded[headerIndex];
  const dataRows = padded.slice(headerIndex + 1);

  // Оставляем только столбцы, в которых есть данные или заголовок.
  const keepIndexes: number[] = [];
  for (let col = 0; col < maxCols; col++) {
    const hasHeader = !isBlank(headerRow[col]);
    const hasData = dataRows.some((row) => !isBlank(row[col]));
    if (hasHeader || hasData) {
      keepIndexes.push(col);
    }
  }

  const headers = keepIndexes.map((col) => {
    const text = cellToText(headerRow[col]);
    return text || `Столбец ${col + 1}`;
  });

  const rows = dataRows.map((row) => keepIndexes.map((col) => row[col] ?? null));

  return { headers, rows };
}

/** Читает CSV или Excel (.xlsx/.xls) и возвращает лист с заголовками. */
export async function parseStatementFile(file: File): Promise<ParsedSheet> {
  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();
  let table: RawCell[][];

  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    const imported = await import("xlsx");
    const XLSX =
      (imported as unknown as { default?: typeof imported }).default ?? imported;
    const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error("В файле нет листов");
    }
    const sheet = workbook.Sheets[sheetName];
    table = XLSX.utils.sheet_to_json<RawCell[]>(sheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: false,
    });
  } else {
    const text = decodeText(buffer);
    const delimiter = detectDelimiter(text);
    table = parseDelimited(text, delimiter);
  }

  return buildSheet(table);
}

// ---------------------------------------------------------------------------
// Разбор значений
// ---------------------------------------------------------------------------

const MONTH_NAMES: Record<string, number> = {
  янв: 1,
  фев: 2,
  мар: 3,
  апр: 4,
  май: 5,
  мая: 5,
  июн: 6,
  июл: 7,
  авг: 8,
  сен: 9,
  окт: 10,
  ноя: 11,
  дек: 12,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function makeISO(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 100) {
    year += 2000;
  }
  if (year < 1990 || year > 2100) {
    return null;
  }
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return toISODate(date);
}

function excelSerialToISO(serial: number): string | null {
  const whole = Math.floor(serial);
  if (whole < 1 || whole > 2958465) {
    return null;
  }
  // 25569 — количество дней от 1899-12-30 (система дат Excel) до 1970-01-01.
  const utc = new Date(Math.round((whole - 25569) * 86400 * 1000));
  if (Number.isNaN(utc.getTime())) {
    return null;
  }
  return makeISO(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
}

/** Понимает Date из Excel, ISO, ДД.ММ.ГГГГ, ДД/ММ/ГГГГ, «23 декабря 2026» и т.п. */
export function parseDateCell(cell: RawCell): string | null {
  if (cell === null || cell === undefined || cell === "") {
    return null;
  }

  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) {
      return null;
    }
    return makeISO(cell.getFullYear(), cell.getMonth() + 1, cell.getDate());
  }

  if (typeof cell === "number") {
    if (cell >= 19000101 && cell <= 21001231 && Number.isInteger(cell)) {
      const s = String(cell);
      return makeISO(Number(s.slice(0, 4)), Number(s.slice(4, 6)), Number(s.slice(6, 8)));
    }
    if (cell >= 20000 && cell <= 80000) {
      return excelSerialToISO(cell);
    }
    return null;
  }

  if (typeof cell === "boolean") {
    return null;
  }

  const text = cell.trim();
  if (!text) {
    return null;
  }

  let match = text.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T\s].*)?$/);
  if (match) {
    return makeISO(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  match = text.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{2,4})(?:\s+.*)?$/);
  if (match) {
    return makeISO(Number(match[3]), Number(match[2]), Number(match[1]));
  }

  match = text.match(/^(\d{1,2})\s+([A-Za-zА-Яа-яЁё]+)\.?\s+(\d{4})(?:\s+.*)?$/);
  if (match) {
    const token = match[2].toLowerCase().slice(0, 3);
    const month = MONTH_NAMES[token];
    if (month) {
      return makeISO(Number(match[3]), month, Number(match[1]));
    }
  }

  match = text.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (match) {
    return makeISO(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  return null;
}

/** Разбирает число из ячейки: «-1 234,50», «1,234.50», «(500)», «100,00-». */
export function parseNumberCell(cell: RawCell): number | null {
  if (typeof cell === "number") {
    return Number.isFinite(cell) ? cell : null;
  }
  if (cell === null || cell === undefined || cell instanceof Date || typeof cell === "boolean") {
    return null;
  }

  let text = cell.trim();
  if (!text) {
    return null;
  }

  text = text
    .replace(/[\s\u00A0\u202F]/g, "")
    .replace(/₽|руб\.?|rub|rur|eur|usd|\$/gi, "");

  let negative = false;

  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (text.endsWith("-")) {
    negative = !negative;
    text = text.slice(0, -1);
  }
  if (text.startsWith("-")) {
    negative = !negative;
    text = text.slice(1);
  } else if (text.startsWith("+")) {
    text = text.slice(1);
  }

  const hasComma = text.includes(",");
  const hasDot = text.includes(".");

  if (hasComma && hasDot) {
    if (text.lastIndexOf(",") > text.lastIndexOf(".")) {
      // 1.234,56 — точки как разделители тысяч
      text = text.replace(/\./g, "").replace(",", ".");
    } else {
      // 1,234.56 — запятые как разделители тысяч
      text = text.replace(/,/g, "");
    }
  } else if (hasComma) {
    if (text.split(",").length > 2) {
      text = text.replace(/,/g, "");
    } else {
      text = text.replace(",", ".");
    }
  } else if (hasDot) {
    const parts = text.split(".");
    if (parts.length > 2) {
      // 1.234.567 — скорее всего разделители тысяч
      text = parts.join("");
    }
  }

  if (!/^\d+(\.\d+)?$/.test(text)) {
    return null;
  }

  const value = Number(text);
  if (!Number.isFinite(value)) {
    return null;
  }

  return negative ? -value : value;
}

// ---------------------------------------------------------------------------
// Подбор столбцов и извлечение расходов
// ---------------------------------------------------------------------------

function findColumn(headers: string[], patterns: RegExp[], exclude: RegExp[] = []): number {
  const lower = headers.map((header) => header.toLowerCase());
  for (const pattern of patterns) {
    const index = lower.findIndex(
      (header) => pattern.test(header) && !exclude.some((re) => re.test(header)),
    );
    if (index >= 0) {
      return index;
    }
  }
  return -1;
}

export function guessMapping(headers: string[]): ColumnMapping {
  const dateCol = findColumn(
    headers,
    [/дата\s*операц|дата\s*платеж|date\s*of\s*operation|operation\s*date/, /дата|date/],
    [/выписк|формир|обработ|report|created|печат/],
  );

  const expenseCol = findColumn(
    headers,
    [/^расход/, /расход/, /списан|debit|снятие|выдача/],
    [/баланс|остаток/],
  );

  const amountCol = findColumn(
    headers,
    [/сумма\s*операц|сумма\s*платеж|сумма\s*в\s*валюте|amount|сумма/, /итог/],
    [/баланс|остаток|комисс|расход|приход|поступ/],
  );

  const noteCol = findColumn(headers, [
    /описан|назначен|комментар|memo|description|детали/,
    /контрагент|получател/,
    /категор/,
  ]);

  return { dateCol, amountCol, expenseCol, noteCol };
}

/**
 * Оставляет только расходы:
 *  - из столбца «Расход» (если выбран) — берётся сумма по модулю;
 *  - иначе из столбца «Сумма» — только отрицательные значения.
 * Строки без даты или без суммы расхода считаются пропущенными.
 */
export function extractExpenses(rows: RawCell[][], mapping: ColumnMapping): ExtractedExpenses {
  const items: ImportItem[] = [];
  let skipped = 0;

  for (const row of rows) {
    if (!row.some((cell) => !isBlank(cell))) {
      continue;
    }

    const date = mapping.dateCol >= 0 ? parseDateCell(row[mapping.dateCol]) : null;
    if (!date) {
      skipped++;
      continue;
    }

    let amount: number | null = null;

    if (mapping.expenseCol >= 0) {
      const value = parseNumberCell(row[mapping.expenseCol]);
      if (value !== null && Math.abs(value) > 0) {
        amount = Math.abs(value);
      }
    }

    if (amount === null && mapping.amountCol >= 0) {
      const value = parseNumberCell(row[mapping.amountCol]);
      if (value !== null && value < 0) {
        amount = -value;
      }
    }

    if (amount === null || !(amount > 0) || amount >= 1_000_000_000) {
      skipped++;
      continue;
    }

    const noteRaw = mapping.noteCol >= 0 ? row[mapping.noteCol] : null;
    const note = cellToText(noteRaw).slice(0, 500);

    items.push({
      date,
      amount: Math.round(amount * 100) / 100,
      note,
    });
  }

  return { items, skipped };
}

// ---------------------------------------------------------------------------
// Ключи дедупликации
// ---------------------------------------------------------------------------

/** Быстрый 53-битный хеш строки (cyrb53) в hex. */
export function hashString(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;

  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  return (
    (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")
  );
}

/**
 * Стабильные ключи для дедупликации: одинаковые операции из одного файла
 * получают разные ключи (по порядку), а повторная загрузка того же файла —
 * те же самые ключи и пропускается.
 */
export function assignImportKeys(items: ImportItem[], userId: string): KeyedImportItem[] {
  const seen = new Map<string, number>();

  return items.map((item) => {
    const noteNorm = item.note.toLowerCase().replace(/\s+/g, " ").trim();
    const base = `${userId}|${item.date}|${item.amount.toFixed(2)}|${noteNorm}`;
    const occurrence = (seen.get(base) ?? 0) + 1;
    seen.set(base, occurrence);
    return {
      ...item,
      importKey: `${userId}:${hashString(base)}:${occurrence}`,
    };
  });
}
