import * as XLSX from "xlsx";
import {
  assignImportKeys,
  buildSheet,
  detectDelimiter,
  extractExpenses,
  guessMapping,
  parseDateCell,
  parseDelimited,
  parseNumberCell,
  parseStatementFile,
} from "../src/lib/statement";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.log(`FAIL  ${name} ${extra}`);
  }
}

console.log("parseDelimited / detectDelimiter");
const csv = `"Дата операции";"Сумма операции";"Описание"\r\n20.12.2026;-1234,50;"Пятёрочка, продукты"\r\n21.12.2026;+50000,00;"Зарплата"\r\n22.12.2026;-300,00;"Кофе ""Шоколадница"""\r\n`;
check("разделитель ;", detectDelimiter(csv) === ";");
const table = parseDelimited(csv, ";");
check("3 строки + заголовок", table.length === 4, JSON.stringify(table));
check("кавычки и запятая внутри поля", table[1][2] === "Пятёрочка, продукты");
check("удвоенные кавычки", table[3][2] === 'Кофе "Шоколадница"');

const sheet = buildSheet(table);
check("заголовки", sheet.headers.join("|") === "Дата операции|Сумма операции|Описание", sheet.headers.join("|"));
check("строк данных 3", sheet.rows.length === 3);
const mapping = guessMapping(sheet.headers);
check(
  "автоопределение столбцов",
  mapping.dateCol === 0 && mapping.amountCol === 1 && mapping.expenseCol === -1 && mapping.noteCol === 2,
  JSON.stringify(mapping),
);
const extracted = extractExpenses(sheet.rows, mapping);
check("расходы: 2, доход пропущен", extracted.items.length === 2 && extracted.skipped === 1, JSON.stringify(extracted));
check("сумма и дата расхода", extracted.items[0].amount === 1234.5 && extracted.items[0].date === "2026-12-20");
check("описание", extracted.items[0].note === "Пятёрочка, продукты");

console.log("\nВыписка с шапкой банка и столбцом «Расход»");
const bankTable = [
  ["ПАО Банк", null, null, null, null],
  ["Выписка по счёту за декабрь 2026", null, null, null, null],
  [null, null, null, null, null],
  ["Дата операции", "Категория", "Сумма", "Расход", "Комментарий"],
  ["01.12.2026", "Продукты", "-1500.00", "1500", "Магазин"],
  ["02.12.2026", "Зарплата", "80000.00", "", "Поступление"],
  ["03.12.2026", "Транспорт", "", "400,50", "Такси"],
];
const sheet2 = buildSheet(bankTable);
check("шапка найдена, лишние столбцы отброшены", sheet2.headers.length === 5 && sheet2.headers[0] === "Дата операции", JSON.stringify(sheet2.headers));
const m2 = guessMapping(sheet2.headers);
check("столбец «Расход» определён", m2.expenseCol === 3 && m2.amountCol === 2 && m2.dateCol === 0 && m2.noteCol === 4, JSON.stringify(m2));
const ex2 = extractExpenses(sheet2.rows, m2);
check("2 расхода, доход пропущен", ex2.items.length === 2 && ex2.items[0].amount === 1500 && ex2.items[1].amount === 400.5, JSON.stringify(ex2));
check("строка с пустым «Расход» берёт минус из «Сумма»", ex2.items[0].note === "Магазин");

console.log("\nДаты и числа");
check("Date", parseDateCell(new Date(2026, 11, 23)) === "2026-12-23");
check("ISO", parseDateCell("2026-12-23") === "2026-12-23");
check("ISO с временем", parseDateCell("2026-12-23T10:15:00") === "2026-12-23");
check("ДД.ММ.ГГГГ", parseDateCell("23.12.2026") === "2026-12-23");
check("ДД/ММ/ГГ", parseDateCell("23/12/26") === "2026-12-23");
check("ДД.ММ.ГГГГ ЧЧ:ММ", parseDateCell("23.12.2026 14:30") === "2026-12-23");
check("Excel serial", parseDateCell(46379) === "2026-12-23", String(parseDateCell(46379)));
check("русский месяц", parseDateCell("23 декабря 2026") === "2026-12-23");
check("несуществующая дата", parseDateCell("32.13.2026") === null);
check("мусор", parseDateCell("Итого") === null);
check("число -1234,50", parseNumberCell("-1234,50") === -1234.5);
check("пробелы и ₽", parseNumberCell("1 234,50 ₽") === 1234.5);
check("1,234.56", parseNumberCell("1,234.56") === 1234.56);
check("1.234,56", parseNumberCell("1.234,56") === 1234.56);
check("скобки", parseNumberCell("(500)") === -500);
check("минус в конце", parseNumberCell("100,00-") === -100);
check("плюс", parseNumberCell("+50000") === 50000);
check("«1 000 000»", parseNumberCell("1 000 000") === 1000000);
check("не число", parseNumberCell("нет данных") === null);
check("число", parseNumberCell(-42.5) === -42.5);
check("руб.", parseNumberCell("300 руб.") === 300);

console.log("\nДедупликация");
const items = [
  { date: "2026-12-20", amount: 300, note: "Кофе" },
  { date: "2026-12-20", amount: 300, note: "Кофе" },
  { date: "2026-12-20", amount: 300, note: "Кофе" },
];
const keys1 = assignImportKeys(items, "user-1").map((i) => i.importKey);
const keys2 = assignImportKeys(items, "user-1").map((i) => i.importKey);
check("ключи стабильны при повторном импорте", JSON.stringify(keys1) === JSON.stringify(keys2));
check("три одинаковых расхода получают разные ключи", new Set(keys1).size === 3, JSON.stringify(keys1));
const otherUser = assignImportKeys(items, "user-2").map((i) => i.importKey);
check("другой участник — другие ключи", otherUser[0] !== keys1[0]);

console.log("\nExcel .xlsx");
const ws = XLSX.utils.aoa_to_sheet([
  ["Выписка"],
  ["Дата операции", "Сумма", "Описание"],
  [new Date(2026, 11, 1), -250.75, "Аптека"],
  [new Date(2026, 11, 2), 1000, "Возврат"],
]);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, "Операции");
const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
const xlsxSheet = await parseStatementFile(new File([buf], "statement.xlsx"));
const xlsxMapping = guessMapping(xlsxSheet.headers);
const xlsxExtracted = extractExpenses(xlsxSheet.rows, xlsxMapping);
check("xlsx: заголовки", xlsxSheet.headers.join("|") === "Дата операции|Сумма|Описание", xlsxSheet.headers.join("|"));
check("xlsx: один расход", xlsxExtracted.items.length === 1 && xlsxExtracted.items[0].amount === 250.75 && xlsxExtracted.items[0].date === "2026-12-01", JSON.stringify(xlsxExtracted));

console.log("\nCSV как File");
const csvFile = new File([csv], "statement.csv");
const csvParsed = await parseStatementFile(csvFile);
check("CSV File читается", csvParsed.rows.length === 3 && csvParsed.headers[0] === "Дата операции");

console.log(`\nИтого: ${passed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
