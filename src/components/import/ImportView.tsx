"use client";

import { useMemo, useState, type ChangeEvent, type DragEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import { CheckIcon, FileTextIcon, UploadIcon } from "@/components/icons";
import PremiumOfferDialog from "@/components/PremiumOfferDialog";
import { insertImportedExpenses, type ImportExpenseRow } from "@/lib/api";
import { ApiError } from "@/lib/apiClient";
import { trackEvent } from "@/lib/tracker";
import { MAX_NOTE_LENGTH } from "@/lib/constants";
import { formatShortDate } from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { formatCount, formatMoney } from "@/lib/format";
import {
  assignImportKeys,
  extractExpenses,
  guessMapping,
  parseStatementFile,
  type ColumnMapping,
  type ParsedSheet,
} from "@/lib/statement";
import {
  cardClass,
  errorBoxClass,
  primaryButtonClass,
  secondaryButtonClass,
  selectClass,
} from "@/lib/styles";

type ImportResult = {
  added: number;
  duplicates: number;
  total: number;
  amount: number;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export default function ImportView() {
  const { user } = useAuth();
  const { family, members, categories, refreshFamily } = useFamily();

  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [userId, setUserId] = useState(user?.id ?? "");
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [premiumOpen, setPremiumOpen] = useState(false);

  const mappingReady = Boolean(
    mapping && mapping.dateCol >= 0 && (mapping.amountCol >= 0 || mapping.expenseCol >= 0),
  );

  const extracted = useMemo(() => {
    if (!sheet || !mapping || !mappingReady) {
      return null;
    }
    return extractExpenses(sheet.rows, mapping);
  }, [sheet, mapping, mappingReady]);

  const extractedTotal = useMemo(
    () => (extracted ? extracted.items.reduce((sum, item) => sum + item.amount, 0) : 0),
    [extracted],
  );

  function resetFile() {
    setSheet(null);
    setFileName("");
    setMapping(null);
    setParseError(null);
    setImportError(null);
    setResult(null);
  }

  async function handleFile(file: File) {
    if (parsing || importing) {
      return;
    }
    setParseError(null);
    setImportError(null);
    setResult(null);

    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
      setSheet(null);
      setMapping(null);
      setParseError("Поддерживаются файлы CSV и Excel (.xlsx, .xls).");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setSheet(null);
      setMapping(null);
      setParseError("Файл слишком большой — максимум 10 МБ.");
      return;
    }

    setParsing(true);
    try {
      const parsed = await parseStatementFile(file);
      if (parsed.rows.length === 0) {
        throw new Error("В файле нет строк с операциями");
      }
      setSheet(parsed);
      setFileName(file.name);
      setMapping(guessMapping(parsed.headers));
      setCategoryId(
        (prev) =>
          prev ||
          categories.find((category) => category.name.toLowerCase() === "прочее")?.id ||
          categories[0]?.id ||
          "",
      );
      setUserId((prev) => prev || user?.id || members[0]?.userId || "");
    } catch (err) {
      setSheet(null);
      setMapping(null);
      setParseError(translateError(err, "Не удалось прочитать файл"));
    } finally {
      setParsing(false);
    }
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void handleFile(file);
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  }

  function updateMapping(key: keyof ColumnMapping, value: string) {
    setMapping((prev) => (prev ? { ...prev, [key]: Number(value) } : prev));
  }

  async function handleImport() {
    if (!family || !extracted || !mappingReady || importing) {
      return;
    }
    if (!categoryId || !userId || extracted.items.length === 0) {
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      const keyed = assignImportKeys(extracted.items, userId);
      const rows: ImportExpenseRow[] = keyed.map((item) => ({
        family_id: family.id,
        category_id: categoryId,
        user_id: userId,
        amount: item.amount,
        spent_at: item.date,
        note: item.note.slice(0, MAX_NOTE_LENGTH),
        source: "import",
        import_key: item.importKey,
      }));
      const added = await insertImportedExpenses(rows);
      trackEvent("import_completed", { properties: { added } });
      void refreshFamily();
      setResult({
        added,
        duplicates: rows.length - added,
        total: rows.length,
        amount: extractedTotal,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === "expense_limit_reached") {
        trackEvent("expense_limit_reached", { screen: "import" });
        setImportError(null);
        setPremiumOpen(true);
      } else {
        setImportError(translateError(err, "Не удалось импортировать расходы"));
      }
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Импорт выписки</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-foreground/55">
          Загрузите выписку из интернет-банка в формате CSV или Excel — приложение найдёт
          расходы и добавит их в журнал. Повторная загрузка того же файла не создаст
          дубликатов.
        </p>
      </div>

      {result ? (
        <section className={`${cardClass} flex flex-col items-center bg-background px-6 py-12 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-tight">
            {result.added > 0 ? "Импорт завершён" : "Новых расходов нет"}
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-foreground/60">
            {result.added === 0
              ? `Все ${formatCount(result.total, "расход", "расхода", "расходов")} из файла уже были загружены ранее — ничего не добавили.`
              : result.duplicates === 0
                ? `Добавлено ${formatCount(result.added, "расход", "расхода", "расходов")} на сумму ${formatMoney(result.amount)}.`
                : `Добавлено ${formatCount(result.added, "расход", "расхода", "расходов")}. Ещё ${formatCount(result.duplicates, "операция", "операции", "операций")} уже были загружены ранее и пропущены.`}
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link href="/" className={primaryButtonClass}>
              Перейти к расходам
            </Link>
            <button type="button" onClick={resetFile} className={secondaryButtonClass}>
              Загрузить другой файл
            </button>
          </div>
        </section>
      ) : !sheet ? (
        <section className={`${cardClass} bg-background p-5 sm:p-6`}>
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-within:ring-2 focus-within:ring-foreground/20 ${
              dragActive
                ? "border-foreground/50 bg-foreground/[0.04]"
                : "border-foreground/15 hover:border-foreground/30 hover:bg-foreground/[0.02]"
            }`}
          >
            <input
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleFileInput}
              disabled={parsing}
              className="sr-only"
            />
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground/5 text-foreground/60">
              {parsing ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground" />
              ) : (
                <UploadIcon className="h-6 w-6" />
              )}
            </span>
            <span className="mt-4 text-sm font-medium">
              {parsing ? "Читаем файл…" : "Выберите файл или перетащите его сюда"}
            </span>
            <span className="mt-1.5 block text-xs text-foreground/45">
              CSV или Excel (.xlsx, .xls) · до 10 МБ
            </span>
          </label>

          {parseError && (
            <p role="alert" className={`${errorBoxClass} mt-4`}>
              {parseError}
            </p>
          )}

          <div className="mt-6 grid gap-3 border-t border-foreground/10 pt-5 text-sm text-foreground/60 sm:grid-cols-3">
            <div>
              <p className="font-medium text-foreground/80">1. Найдите таблицу</p>
              <p className="mt-1 text-xs leading-relaxed text-foreground/50">
                Приложение само найдёт строку заголовков и определит разделитель CSV.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground/80">2. Проверьте столбцы</p>
              <p className="mt-1 text-xs leading-relaxed text-foreground/50">
                Дата, «Расход» или «Сумма» со знаком минус, описание — можно поправить
                вручную.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground/80">3. Импортируйте</p>
              <p className="mt-1 text-xs leading-relaxed text-foreground/50">
                Доходы и уже загруженные ранее операции будут пропущены.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className={`${cardClass} bg-background p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-foreground/70">
                <FileTextIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{fileName}</p>
                <p className="text-xs text-foreground/45">
                  {formatCount(sheet.rows.length, "строка", "строки", "строк")} ·{" "}
                  {formatCount(sheet.headers.length, "столбец", "столбца", "столбцов")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={resetFile}
              disabled={importing}
              className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}
            >
              Другой файл
            </button>
          </div>

          {mapping && (
            <>
              <div className="mt-6">
                <h2 className="text-sm font-semibold">Столбцы выписки</h2>
                <p className="mt-0.5 text-xs text-foreground/50">
                  Мы угадали по названиям — проверьте и поправьте, если нужно.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Дата операции
                    <select
                      value={mapping.dateCol}
                      onChange={(event) => updateMapping("dateCol", event.target.value)}
                      className={selectClass}
                    >
                      <option value={-1}>— не выбран —</option>
                      {sheet.headers.map((header, index) => (
                        <option key={index} value={index}>
                          {index + 1}. {header}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Расход (отдельный столбец)
                    <select
                      value={mapping.expenseCol}
                      onChange={(event) => updateMapping("expenseCol", event.target.value)}
                      className={selectClass}
                    >
                      <option value={-1}>— нет такого столбца —</option>
                      {sheet.headers.map((header, index) => (
                        <option key={index} value={index}>
                          {index + 1}. {header}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Сумма со знаком
                    <select
                      value={mapping.amountCol}
                      onChange={(event) => updateMapping("amountCol", event.target.value)}
                      className={selectClass}
                    >
                      <option value={-1}>— нет такого столбца —</option>
                      {sheet.headers.map((header, index) => (
                        <option key={index} value={index}>
                          {index + 1}. {header}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    Описание
                    <select
                      value={mapping.noteCol}
                      onChange={(event) => updateMapping("noteCol", event.target.value)}
                      className={selectClass}
                    >
                      <option value={-1}>— без описания —</option>
                      {sheet.headers.map((header, index) => (
                        <option key={index} value={index}>
                          {index + 1}. {header}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-foreground/45">
                  В столбце «Сумма со знаком» расходы должны быть отрицательными —
                  положительные поступления мы пропустим. Если в выписке есть отдельный
                  столбец «Расход», выберите его: сумма берётся по модулю. Можно указать
                  оба столбца.
                </p>
              </div>

              {!mappingReady ? (
                <p className={`${errorBoxClass} mt-5`}>
                  Выберите столбец с датой и хотя бы один столбец с расходом или суммой.
                </p>
              ) : extracted ? (
                <>
                  <div className="mt-6 border-t border-foreground/10 pt-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="text-sm font-semibold">Что будет добавлено</h2>
                      {extracted.items.length > 0 && (
                        <p className="text-sm text-foreground/60">
                          Найдено:{" "}
                          <span className="font-medium text-foreground">
                            {formatCount(
                              extracted.items.length,
                              "расход",
                              "расхода",
                              "расходов",
                            )}
                          </span>{" "}
                          на {formatMoney(extractedTotal)}
                        </p>
                      )}
                    </div>

                    {extracted.skipped > 0 && (
                      <p className="mt-1 text-xs text-foreground/45">
                        Пропущено строк: {extracted.skipped} — поступления, переводы или
                        строки без даты и суммы расхода.
                      </p>
                    )}

                    {extracted.items.length === 0 ? (
                      <p className={`${errorBoxClass} mt-3`}>
                        Расходы не найдены. Проверьте выбранные столбцы: дата должна
                        распознаваться, а суммы расходов — быть отрицательными (или
                        лежать в столбце «Расход»).
                      </p>
                    ) : (
                      <>
                        <div className="mt-3 overflow-x-auto rounded-xl border border-foreground/10">
                          <table className="w-full min-w-[420px] text-left text-sm">
                            <thead className="bg-foreground/[0.03] text-xs uppercase tracking-wider text-foreground/45">
                              <tr>
                                <th className="px-3 py-2 font-medium">Дата</th>
                                <th className="px-3 py-2 font-medium">Описание</th>
                                <th className="px-3 py-2 text-right font-medium">Сумма</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-foreground/[0.06]">
                              {extracted.items.slice(0, 6).map((item, index) => (
                                <tr key={`${item.date}-${index}`}>
                                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-foreground/70">
                                    {formatShortDate(item.date)}
                                  </td>
                                  <td
                                    className="max-w-[260px] truncate px-3 py-2 text-foreground/75"
                                    title={item.note}
                                  >
                                    {item.note || (
                                      <span className="text-foreground/35">Без описания</span>
                                    )}
                                  </td>
                                  <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">
                                    {formatMoney(item.amount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {extracted.items.length > 6 && (
                          <p className="mt-2 text-xs text-foreground/45">
                            …и ещё{" "}
                            {formatCount(
                              extracted.items.length - 6,
                              "операция",
                              "операции",
                              "операций",
                            )}
                            . В таблице показаны первые 6.
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {extracted.items.length > 0 && (
                    <>
                      <div className="mt-5 grid gap-3 border-t border-foreground/10 pt-5 sm:grid-cols-2">
                        {categories.length > 0 ? (
                          <label className="flex flex-col gap-1.5 text-sm font-medium">
                            Категория для всех расходов
                            <select
                              value={categoryId}
                              onChange={(event) => setCategoryId(event.target.value)}
                              className={selectClass}
                            >
                              {categories.map((category) => (
                                <option key={category.id} value={category.id}>
                                  {category.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : (
                          <p className="text-sm leading-relaxed text-foreground/60 sm:col-span-2">
                            Категорий пока нет.{" "}
                            <Link
                              href="/settings/"
                              className="underline underline-offset-2 hover:text-foreground"
                            >
                              Добавьте хотя бы одну в настройках
                            </Link>
                            , чтобы импортировать расходы.
                          </p>
                        )}

                        {members.length > 1 && (
                          <label className="flex flex-col gap-1.5 text-sm font-medium">
                            Кто потратил
                            <select
                              value={userId}
                              onChange={(event) => setUserId(event.target.value)}
                              className={selectClass}
                            >
                              {members.map((member) => (
                                <option key={member.userId} value={member.userId}>
                                  {member.displayName}
                                  {member.userId === user?.id ? " (вы)" : ""}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-foreground/45">
                        Категорию, теги и участника можно будет поменять у каждого
                        расхода после импорта.
                      </p>

                      <div className="mt-5 flex flex-col gap-3">
                        {importError && (
                          <p role="alert" className={errorBoxClass}>
                            {importError}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleImport()}
                            disabled={
                              importing ||
                              !mappingReady ||
                              extracted.items.length === 0 ||
                              !categoryId ||
                              !userId
                            }
                            className={primaryButtonClass}
                          >
                            {importing
                              ? "Импортируем…"
                              : `Импортировать ${formatCount(
                                  extracted.items.length,
                                  "расход",
                                  "расхода",
                                  "расходов",
                                )}`}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              ) : null}
            </>
          )}
        </section>
      )}

      {premiumOpen && (
        <PremiumOfferDialog limitReached onClose={() => setPremiumOpen(false)} />
      )}
    </div>
  );
}
