"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { isFutureMonth, monthTitle, shiftMonth } from "@/lib/dates";

type MonthSwitcherProps = {
  month: Date;
  onChange: (next: Date) => void;
  className?: string;
};

const arrowButtonClass =
  "inline-flex h-9 w-9 items-center justify-center rounded-full border border-foreground/10 bg-background text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-background";

export default function MonthSwitcher({ month, onChange, className = "" }: MonthSwitcherProps) {
  const canGoNext = !isFutureMonth(month);

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        aria-label="Предыдущий месяц"
        onClick={() => onChange(shiftMonth(month, -1))}
        className={arrowButtonClass}
      >
        <ChevronLeftIcon className="h-5 w-5" />
      </button>
      <span className="min-w-[8.5rem] text-center text-sm font-semibold tracking-tight sm:min-w-[10rem] sm:text-base">
        {monthTitle(month)}
      </span>
      <button
        type="button"
        aria-label="Следующий месяц"
        onClick={() => onChange(shiftMonth(month, 1))}
        disabled={!canGoNext}
        className={arrowButtonClass}
      >
        <ChevronRightIcon className="h-5 w-5" />
      </button>
    </div>
  );
}
