"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import MonthSwitcher from "@/components/MonthSwitcher";
import { useFamily } from "@/components/FamilyProvider";
import {
  AlertIcon,
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  ChartIcon,
} from "@/components/icons";
import { fetchExpenses } from "@/lib/api";
import { byCategory, byMembers, byTags, dailyTotals, sumExpenses } from "@/lib/analytics";
import {
  monthName,
  monthPrepositional,
  monthRange,
  shiftMonth,
  startOfMonth,
} from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { formatCount, formatMoney } from "@/lib/format";
import { trackEvent } from "@/lib/tracker";
import {
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";
import type { Expense } from "@/lib/types";

export default function AnalyticsView() {
  const { family, members, categories, tags } = useFamily();
  const familyId = family?.id ?? "";

  const [month, setMonth] = useState<Date>(() => startOfMonth());
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [prevTotal, setPrevTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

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
      setError(null);
      try {
        const currentRange = monthRange(month);
        const previousRange = monthRange(shiftMonth(month, -1));
        const [current, previous] = await Promise.all([
          fetchExpenses(currentRange.start, currentRange.end),
          fetchExpenses(previousRange.start, previousRange.end),
        ]);
        if (cancelled) {
          return;
        }
        setExpenses(current);
        setPrevTotal(sumExpenses(previous));
        setLoading(false);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(translateError(err, "Не удалось загрузить аналитику"));
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [familyId, month, reloadTick]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        setReloadTick((tick) => tick + 1);
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const total = useMemo(() => sumExpenses(expenses), [expenses]);
  const categorySlices = useMemo(() => byCategory(expenses, categories), [expenses, categories]);
  const tagSlices = useMemo(() => byTags(expenses, tags), [expenses, tags]);
  const memberSlices = useMemo(() => byMembers(expenses, members), [expenses, members]);
  const days = useMemo(() => dailyTotals(expenses, month), [expenses, month]);
  const maxDayTotal = useMemo(() => Math.max(0, ...days.map((day) => day.total)), [days]);

  const prevMonth = shiftMonth(month, -1);
  const prevLabel =
    prevMonth.getFullYear() !== month.getFullYear()
      ? `${monthPrepositional(prevMonth)} ${prevMonth.getFullYear()}`
      : monthPrepositional(prevMonth);

  let deltaText: string | null = null;
  let deltaTone: "up" | "down" | "same" | null = null;
  if (!loading && !error) {
    if (prevTotal > 0) {
      const diff = (total - prevTotal) / prevTotal;
      if (Math.abs(diff) < 0.005) {
        deltaText = `Столько же, сколько в ${prevLabel}`;
        deltaTone = "same";
      } else {
        const more = diff > 0;
        deltaText = `На ${Math.round(Math.abs(diff) * 100)}% ${more ? "больше" : "меньше"}, чем в ${prevLabel}`;
        deltaTone = more ? "up" : "down";
      }
    } else if (total > 0) {
      deltaText = `В ${prevLabel} расходов не было`;
      deltaTone = "same";
    }
  }

  const deltaClass =
    deltaTone === "up"
      ? "text-red-600 dark:text-red-400"
      : deltaTone === "down"
        ? "text-emerald-600 dark:text-emerald-400"
        : "text-foreground/50";

  return (
    <div className="flex flex-col gap-5">
      <section className={`${cardClass} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <MonthSwitcher
            month={month}
            onChange={(next) => {
              trackEvent("month_changed", {
                screen: "analytics",
                properties: { direction: next < month ? "prev" : "next" },
              });
              setMonth(next);
            }}
          />
        </div>

        <div className="mt-5">
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Потрачено за {monthName(month)}
          </p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
            {loading || error ? "…" : formatMoney(total)}
          </p>
          {deltaText && (
            <p className={`mt-2 inline-flex items-center gap-1 text-sm font-medium ${deltaClass}`}>
              {deltaTone === "up" && <ArrowUpRightIcon className="h-4 w-4" />}
              {deltaTone === "down" && <ArrowDownRightIcon className="h-4 w-4" />}
              {deltaText}
            </p>
          )}
        </div>

        {!loading && !error && expenses.length > 0 && (
          <div className="mt-6">
            <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
              Расходы по дням
            </p>
            <div className="mt-3 flex h-28 items-end gap-[2px] sm:gap-1">
              {days.map(({ day, total: dayTotal }) => {
                const heightPercent = maxDayTotal > 0 ? (dayTotal / maxDayTotal) * 100 : 0;
                return (
                  <div
                    key={day}
                    className="group flex h-full flex-1 flex-col justify-end"
                    title={`${day} ${monthName(month)} — ${formatMoney(dayTotal)}`}
                  >
                    <div
                      className={`w-full rounded-t-[3px] transition-colors ${
                        dayTotal > 0
                          ? "bg-foreground/25 group-hover:bg-foreground/60"
                          : "bg-foreground/[0.05]"
                      }`}
                      style={{
                        height:
                          dayTotal > 0
                            ? `max(${Math.max(heightPercent, 4)}%, 4px)`
                            : "3px",
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex gap-[2px] sm:gap-1">
              {days.map(({ day }) => (
                <span
                  key={day}
                  className="flex-1 text-center text-[10px] tabular-nums text-foreground/40"
                >
                  {day === 1 || day % 5 === 0 || day === days.length ? day : ""}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {loading ? (
        <AnalyticsSkeleton />
      ) : error ? (
        <div className={`${cardClass} flex flex-col items-center px-6 py-10 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
            <AlertIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold">Не удалось загрузить аналитику</h2>
          <p className="mt-1 max-w-sm text-sm text-foreground/55">{error}</p>
          <button
            type="button"
            onClick={() => setReloadTick((tick) => tick + 1)}
            className={`${secondaryButtonClass} mt-4`}
          >
            Попробовать снова
          </button>
        </div>
      ) : expenses.length === 0 ? (
        <div className={`${cardClass} flex flex-col items-center px-6 py-12 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground/5 text-foreground/50">
            <ChartIcon className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold tracking-tight">
            За {monthName(month)} пока нечего считать
          </h2>
          <p className="mt-1 max-w-sm text-sm leading-relaxed text-foreground/55">
            Добавьте расходы за этот месяц — и здесь появятся итоги по категориям, тегам,
            участникам и по дням.
          </p>
          <Link href="/" className={`${primaryButtonClass} mt-5`}>
            Перейти к расходам
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${cardClass} bg-background p-5 sm:p-6`}>
            <h2 className="text-base font-semibold tracking-tight">По категориям</h2>
            <p className="mt-0.5 text-xs text-foreground/50">
              Куда ушла основная часть денег за {monthName(month)}
            </p>
            <div className="mt-5 flex flex-col gap-4">
              {categorySlices.map((slice) => (
                <SliceRow
                  key={slice.categoryId ?? "none"}
                  name={slice.name}
                  color={slice.color}
                  total={slice.total}
                  count={slice.count}
                  share={slice.share}
                />
              ))}
            </div>
          </section>

          <section className={`${cardClass} bg-background p-5 sm:p-6`}>
            <h2 className="text-base font-semibold tracking-tight">По тегам</h2>
            <p className="mt-0.5 text-xs text-foreground/50">
              Сквозные метки: «отпуск», «дети», «ремонт» и любые другие
            </p>
            {tagSlices.length === 0 ? (
              <p className="mt-5 rounded-xl border border-dashed border-foreground/15 px-4 py-5 text-sm leading-relaxed text-foreground/55">
                Пока ни один расход не отмечен тегом. Теги можно добавлять прямо в форме
                расхода или в{" "}
                <Link href="/settings/" className="underline underline-offset-2 hover:text-foreground">
                  настройках
                </Link>
                .
              </p>
            ) : (
              <>
                <div className="mt-5 flex flex-col gap-4">
                  {tagSlices.map((slice) => (
                    <SliceRow
                      key={slice.tagId}
                      name={`#${slice.name}`}
                      color={null}
                      total={slice.total}
                      count={slice.count}
                      share={slice.share}
                    />
                  ))}
                </div>
                <p className="mt-5 text-xs leading-relaxed text-foreground/45">
                  У одного расхода может быть несколько тегов, поэтому сумма по тегам бывает
                  больше общего итога.
                </p>
              </>
            )}
          </section>

          {members.length > 1 && (
            <section className={`${cardClass} bg-background p-5 sm:p-6 md:col-span-2`}>
              <h2 className="text-base font-semibold tracking-tight">По участникам</h2>
              <p className="mt-0.5 text-xs text-foreground/50">Кто сколько потратил</p>
              <div className="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-2">
                {memberSlices.map((slice) => (
                  <SliceRow
                    key={slice.userId ?? "none"}
                    name={slice.name}
                    color={null}
                    total={slice.total}
                    count={slice.count}
                    share={slice.share}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

type SliceRowProps = {
  name: string;
  /** null — нейтральный цвет (теги, участники). */
  color: string | null;
  total: number;
  count: number;
  share: number;
};

function SliceRow({ name, color, total, count, share }: SliceRowProps) {
  const width = Math.max(share * 100, 2);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${color ? "" : "bg-foreground/50"}`}
            style={color ? { backgroundColor: color } : undefined}
          />
          <span className="truncate font-medium">{name}</span>
        </span>
        <span className="shrink-0 font-semibold tabular-nums">{formatMoney(total)}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-foreground/[0.07]">
        <div
          className={`h-full rounded-full ${color ? "" : "bg-foreground/50"}`}
          style={{ width: `${width}%`, backgroundColor: color ?? undefined }}
        />
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-foreground/45">
        <span>{formatCount(count, "операция", "операции", "операций")}</span>
        <span className="tabular-nums">{Math.round(share * 100)}%</span>
      </div>
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
      {[0, 1].map((card) => (
        <div key={card} className={`${cardClass} bg-background p-5 sm:p-6`}>
          <div className="h-4 w-36 animate-pulse rounded bg-foreground/[0.07]" />
          <div className="mt-2 h-3 w-48 animate-pulse rounded bg-foreground/[0.05]" />
          <div className="mt-6 flex flex-col gap-5">
            {[0, 1, 2, 3].map((row) => (
              <div key={row}>
                <div className="flex justify-between gap-4">
                  <div className="h-3.5 w-1/3 animate-pulse rounded bg-foreground/[0.06]" />
                  <div className="h-3.5 w-20 animate-pulse rounded bg-foreground/[0.06]" />
                </div>
                <div className="mt-2 h-2 w-full animate-pulse rounded-full bg-foreground/[0.05]" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
