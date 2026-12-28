"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import MonthSwitcher from "@/components/MonthSwitcher";
import ExpenseFormDialog from "@/components/expenses/ExpenseFormDialog";
import { useFamily } from "@/components/FamilyProvider";
import { AlertIcon, PlusIcon, SearchIcon, WalletIcon } from "@/components/icons";
import { fetchExpenses } from "@/lib/api";
import { FALLBACK_CATEGORY_COLOR } from "@/lib/constants";
import {
  defaultSpentDate,
  formatDayHeading,
  isSameMonth,
  monthName,
  monthRange,
  parseISODate,
  startOfMonth,
} from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { formatCount, formatMoney } from "@/lib/format";
import { trackEvent } from "@/lib/tracker";
import {
  cardClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  selectClass,
} from "@/lib/styles";
import type { Category, Expense } from "@/lib/types";

type DialogState = { mode: "create" } | { mode: "edit"; expense: Expense } | null;

type Filters = {
  categoryId: string;
  tagId: string;
  memberId: string;
  query: string;
};

const DEFAULT_FILTERS: Filters = {
  categoryId: "all",
  tagId: "all",
  memberId: "all",
  query: "",
};

export default function ExpensesView() {
  const { family, members, categories, tags } = useFamily();
  const familyId = family?.id ?? "";

  const [month, setMonth] = useState<Date>(() => startOfMonth());
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [dialog, setDialog] = useState<DialogState>(null);

  const reload = useCallback(() => setReloadTick((tick) => tick + 1), []);
  const closeDialog = useCallback(() => setDialog(null), []);

  const handleSaved = useCallback((spentAt: string) => {
    const savedMonth = startOfMonth(parseISODate(spentAt));
    setMonth((prev) => (isSameMonth(prev, savedMonth) ? prev : savedMonth));
    setReloadTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (!familyId) {
      return;
    }

    let cancelled = false;

    async function load() {
      await Promise.resolve();
      if (cancelled) {
        return;
      }
      setLoading(true);
      setLoadError(null);
      try {
        const { start, end } = monthRange(month);
        const data = await fetchExpenses(start, end);
        if (cancelled) {
          return;
        }
        setExpenses(data);
        setLoading(false);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setLoadError(translateError(err, "Не удалось загрузить расходы"));
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [familyId, month, reloadTick]);

  // Когда вкладка снова становится активной, подтягиваем свежие данные
  // (например, расходы, которые добавили с другого телефона).
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        setReloadTick((tick) => tick + 1);
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const categoryById = useMemo(
    () => new Map<string, Category>(categories.map((category) => [category.id, category])),
    [categories],
  );
  const tagById = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag.name])),
    [tags],
  );
  const memberById = useMemo(
    () => new Map(members.map((member) => [member.userId, member.displayName])),
    [members],
  );

  const hasActiveFilters =
    filters.categoryId !== "all" ||
    filters.tagId !== "all" ||
    filters.memberId !== "all" ||
    filters.query.trim() !== "";

  const visibleExpenses = useMemo(() => {
    const query = filters.query.trim().toLowerCase();
    return expenses.filter((expense) => {
      if (filters.categoryId !== "all" && expense.categoryId !== filters.categoryId) {
        return false;
      }
      if (filters.tagId !== "all" && !expense.tagIds.includes(filters.tagId)) {
        return false;
      }
      if (filters.memberId !== "all" && expense.userId !== filters.memberId) {
        return false;
      }
      if (query && !expense.note.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [expenses, filters]);

  const total = useMemo(
    () => visibleExpenses.reduce((sum, expense) => sum + expense.amount, 0),
    [visibleExpenses],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const expense of visibleExpenses) {
      const list = map.get(expense.spentAt);
      if (list) {
        list.push(expense);
      } else {
        map.set(expense.spentAt, [expense]);
      }
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [visibleExpenses]);

  const countText = hasActiveFilters
    ? `${formatCount(visibleExpenses.length, "операция", "операции", "операций")} из ${formatCount(expenses.length, "операция", "операции", "операций")}`
    : formatCount(expenses.length, "операция", "операции", "операций");

  return (
    <div className="flex flex-col gap-5">
      <section className={`${cardClass} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <MonthSwitcher
            month={month}
            onChange={(next) => {
              trackEvent("month_changed", {
                screen: "expenses",
                properties: { direction: next < month ? "prev" : "next" },
              });
              setMonth(next);
            }}
          />
          <button
            type="button"
            onClick={() => setDialog({ mode: "create" })}
            className={`${primaryButtonClass} w-full sm:w-auto`}
          >
            <PlusIcon className="h-4 w-4" />
            Добавить расход
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
              {hasActiveFilters ? "Сумма по фильтру" : "Потрачено за месяц"}
            </p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
              {loading || loadError ? "…" : formatMoney(total)}
            </p>
          </div>
          {!loading && !loadError && (
            <p className="pb-1.5 text-sm text-foreground/55">{countText}</p>
          )}
        </div>
      </section>

      {!loading && !loadError && expenses.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" />
              <input
                type="search"
                value={filters.query}
                onChange={(event) => {
                  const next = event.target.value;
                  setFilters((prev) => {
                    const before = prev.query.trim() !== "";
                    const after = next.trim() !== "";
                    if (before !== after) {
                      trackEvent("expense_filter_used", {
                        screen: "expenses",
                        properties: { filter: "search", enabled: after },
                      });
                    }
                    return { ...prev, query: next };
                  });
                }}
                placeholder="Поиск по описанию"
                aria-label="Поиск по описанию"
                className={`${inputClass} pl-9`}
              />
            </div>

            {categories.length > 0 && (
              <select
                aria-label="Категория"
                value={filters.categoryId}
                onChange={(event) => {
                  const value = event.target.value;
                  trackEvent("expense_filter_used", {
                    screen: "expenses",
                    properties: { filter: "category", enabled: value !== "all" },
                  });
                  setFilters((prev) => ({ ...prev, categoryId: value }));
                }}
                className={selectClass}
              >
                <option value="all">Все категории</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            )}

            {tags.length > 0 && (
              <select
                aria-label="Тег"
                value={filters.tagId}
                onChange={(event) => {
                  const value = event.target.value;
                  trackEvent("expense_filter_used", {
                    screen: "expenses",
                    properties: { filter: "tag", enabled: value !== "all" },
                  });
                  setFilters((prev) => ({ ...prev, tagId: value }));
                }}
                className={selectClass}
              >
                <option value="all">Все теги</option>
                {tags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    #{tag.name}
                  </option>
                ))}
              </select>
            )}

            {members.length > 1 && (
              <select
                aria-label="Участник"
                value={filters.memberId}
                onChange={(event) => {
                  const value = event.target.value;
                  trackEvent("expense_filter_used", {
                    screen: "expenses",
                    properties: { filter: "member", enabled: value !== "all" },
                  });
                  setFilters((prev) => ({ ...prev, memberId: value }));
                }}
                className={selectClass}
              >
                <option value="all">Все участники</option>
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName}
                  </option>
                ))}
              </select>
            )}
          </div>

          {hasActiveFilters && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="text-xs font-medium text-foreground/50 underline-offset-2 transition-colors hover:text-foreground hover:underline"
              >
                Сбросить фильтры
              </button>
            </div>
          )}
        </section>
      )}

      {loading ? (
        <ListSkeleton />
      ) : loadError ? (
        <div className={`${cardClass} flex flex-col items-center px-6 py-10 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
            <AlertIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold">Не удалось загрузить расходы</h2>
          <p className="mt-1 max-w-sm text-sm text-foreground/55">{loadError}</p>
          <button type="button" onClick={reload} className={`${secondaryButtonClass} mt-4`}>
            Попробовать снова
          </button>
        </div>
      ) : expenses.length === 0 ? (
        <EmptyMonth month={month} onAdd={() => setDialog({ mode: "create" })} />
      ) : visibleExpenses.length === 0 ? (
        <div className={`${cardClass} flex flex-col items-center px-6 py-10 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground/5 text-foreground/50">
            <SearchIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold">Ничего не найдено</h2>
          <p className="mt-1 max-w-sm text-sm text-foreground/55">
            Попробуйте изменить фильтры или поисковый запрос.
          </p>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className={`${secondaryButtonClass} mt-4`}
          >
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {grouped.map(([date, dayExpenses]) => {
            const dayTotal = dayExpenses.reduce((sum, expense) => sum + expense.amount, 0);
            return (
              <section key={date}>
                <div className="flex items-baseline justify-between gap-3 px-1 pb-1.5">
                  <h3 className="text-xs font-medium uppercase tracking-wider text-foreground/45">
                    {formatDayHeading(date)}
                  </h3>
                  <span className="text-xs font-medium tabular-nums text-foreground/45">
                    {formatMoney(dayTotal)}
                  </span>
                </div>
                <ul className="divide-y divide-foreground/[0.06] overflow-hidden rounded-2xl border border-foreground/10 bg-background">
                  {dayExpenses.map((expense) => (
                    <ExpenseRow
                      key={expense.id}
                      expense={expense}
                      category={
                        expense.categoryId ? categoryById.get(expense.categoryId) : undefined
                      }
                      tagNames={expense.tagIds
                        .map((id) => tagById.get(id))
                        .filter((name): name is string => Boolean(name))}
                      memberName={
                        memberById.get(expense.userId ?? "") ??
                        expense.spenderName ??
                        "Не указан"
                      }
                      showMember={members.length > 1}
                      onEdit={() => setDialog({ mode: "edit", expense })}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {dialog && (
        <ExpenseFormDialog
          expense={dialog.mode === "edit" ? dialog.expense : null}
          defaultDate={defaultSpentDate(month)}
          onClose={closeDialog}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

type ExpenseRowProps = {
  expense: Expense;
  category: Category | undefined;
  tagNames: string[];
  memberName: string;
  showMember: boolean;
  onEdit: () => void;
};

function ExpenseRow({
  expense,
  category,
  tagNames,
  memberName,
  showMember,
  onEdit,
}: ExpenseRowProps) {
  const color = category?.color ?? FALLBACK_CATEGORY_COLOR;
  const categoryName = category?.name ?? "Без категории";
  const title = expense.note.trim() || categoryName;
  const initial = (category?.name ?? "Б").trim().charAt(0).toUpperCase() || "Б";

  return (
    <li>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Изменить расход: ${title}, ${formatMoney(expense.amount)}`}
        className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-foreground/[0.03] sm:px-4"
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-foreground/75"
          style={{ backgroundColor: `${color}26` }}
          aria-hidden="true"
        >
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground/55">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: color }}
              />
              {categoryName}
            </span>
            {tagNames.map((name) => (
              <span
                key={name}
                className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-[11px]"
              >
                #{name}
              </span>
            ))}
            {showMember && <span>{memberName}</span>}
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {formatMoney(expense.amount)}
        </span>
      </button>
    </li>
  );
}

function EmptyMonth({ month, onAdd }: { month: Date; onAdd: () => void }) {
  const isCurrent = isSameMonth(month, new Date());
  return (
    <div className={`${cardClass} flex flex-col items-center px-6 py-12 text-center`}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground/5 text-foreground/50">
        <WalletIcon className="h-6 w-6" />
      </span>
      <h2 className="mt-4 text-base font-semibold tracking-tight">
        {isCurrent
          ? "Пока нет расходов"
          : `За ${monthName(month)} ${month.getFullYear()} расходов нет`}
      </h2>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-foreground/55">
        {isCurrent
          ? "Добавьте первый расход — он появится здесь, а аналитика начнёт собираться автоматически."
          : "Можно добавить расход за этот месяц или вернуться к текущему месяцу."}
      </p>
      <button type="button" onClick={onAdd} className={`${primaryButtonClass} mt-5`}>
        <PlusIcon className="h-4 w-4" />
        Добавить расход
      </button>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-hidden="true">
      {[0, 1].map((group) => (
        <div key={group}>
          <div className="mb-2 h-3 w-36 animate-pulse rounded bg-foreground/[0.07]" />
          <div className="overflow-hidden rounded-2xl border border-foreground/10">
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="flex items-center gap-3 border-b border-foreground/[0.06] px-4 py-3.5 last:border-b-0"
              >
                <div className="h-10 w-10 animate-pulse rounded-xl bg-foreground/[0.06]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-foreground/[0.06]" />
                  <div className="h-2.5 w-1/3 animate-pulse rounded bg-foreground/[0.05]" />
                </div>
                <div className="h-3.5 w-16 animate-pulse rounded bg-foreground/[0.06]" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
