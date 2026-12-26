"use client";

import { useState } from "react";
import AuthDialog, { type AuthMode } from "@/components/AuthDialog";
import Brand from "@/components/Brand";
import ThemeToggle from "@/components/ThemeToggle";
import {
  ArrowDownRightIcon,
  ChartIcon,
  TagIcon,
  UploadIcon,
  UsersIcon,
} from "@/components/icons";
import { isApiConfigured } from "@/lib/apiClient";
import { errorBoxClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";

const PREVIEW_CATEGORIES = [
  { name: "Продукты", amount: "15 240 ₽", percent: 100, color: "#22c55e" },
  { name: "Жильё", amount: "12 000 ₽", percent: 79, color: "#f59e0b" },
  { name: "Кафе и рестораны", amount: "5 100 ₽", percent: 34, color: "#f97316" },
  { name: "Транспорт", amount: "3 250 ₽", percent: 21, color: "#3b82f6" },
];

const PREVIEW_EXPENSES = [
  { title: "Пятёрочка", meta: "Продукты · #дом", amount: "1 250 ₽", color: "#22c55e" },
  { title: "Аренда квартиры", meta: "Жильё", amount: "35 000 ₽", color: "#f59e0b" },
  { title: "Такси до аэропорта", meta: "Транспорт · #отпуск", amount: "1 420 ₽", color: "#3b82f6" },
];

const FEATURES = [
  {
    icon: UsersIcon,
    title: "Общий журнал расходов",
    text: "Несколько аккаунтов на одну семью: каждый со своего телефона добавляет траты, а все видят общую картину.",
  },
  {
    icon: TagIcon,
    title: "Категории и теги",
    text: "Категория отвечает на вопрос «на что», а теги — сквозные метки вроде «отпуск», «дети» или «ремонт».",
  },
  {
    icon: ChartIcon,
    title: "Аналитика по месяцам",
    text: "Итоги по категориям, тегам и участникам, расходы по дням и сравнение с прошлым месяцем.",
  },
  {
    icon: UploadIcon,
    title: "Импорт выписок",
    text: "Загрузите CSV или Excel из интернет-банка — приложение найдёт расходы и не задвоит уже загруженное.",
  },
];

export default function Landing() {
  const [dialogMode, setDialogMode] = useState<AuthMode | null>(null);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5">
        <Brand />
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setDialogMode("signin")}
            className="rounded-full px-3.5 py-2 text-sm font-medium text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground sm:px-4"
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => setDialogMode("signup")}
            className="hidden rounded-full bg-foreground px-3.5 py-2 text-sm font-medium text-background transition-opacity hover:opacity-85 sm:inline-flex sm:px-4"
          >
            Создать аккаунт
          </button>
        </div>
      </header>

      {!isApiConfigured && (
        <div className="mx-auto w-full max-w-5xl px-4 pb-2 sm:px-6">
          <p className={errorBoxClass}>
            Подключение к API не настроено: скопируйте <code>.env.example</code> в{" "}
            <code>.env.local</code> и укажите <code>NEXT_PUBLIC_API_URL</code>.
          </p>
        </div>
      )}

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-5xl gap-10 px-4 pb-14 pt-8 sm:px-6 sm:pt-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-12 lg:pb-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-foreground/10 bg-foreground/[0.03] px-3 py-1 text-xs font-medium text-foreground/65">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Для всей семьи — с любого устройства
            </span>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Все расходы семьи — в одном месте
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-foreground/60 sm:text-lg">
              Записывайте траты с телефона или компьютера, раскладывайте по категориям и
              тегам, а раз в месяц загружайте выписки из банка. Приложение посчитает
              итоги и покажет, куда уходят деньги.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setDialogMode("signup")}
                className={`${primaryButtonClass} px-5 py-3 text-[15px]`}
              >
                Начать вести бюджет
              </button>
              <button
                type="button"
                onClick={() => setDialogMode("signin")}
                className={`${secondaryButtonClass} px-5 py-3 text-[15px]`}
              >
                У меня уже есть аккаунт
              </button>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
            <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-emerald-400/15 via-transparent to-indigo-400/15 blur-2xl" />
            <div className="rounded-[1.75rem] border border-foreground/10 bg-background p-4 shadow-2xl shadow-black/10 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-foreground/45">
                    Декабрь 2026
                  </p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                    48 320 ₽
                  </p>
                </div>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <ArrowDownRightIcon className="h-3.5 w-3.5" />
                  12% к ноябрю
                </span>
              </div>

              <div className="mt-5 space-y-3.5">
                {PREVIEW_CATEGORIES.map((category) => (
                  <div key={category.name}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2 text-foreground/80">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: category.color }}
                        />
                        {category.name}
                      </span>
                      <span className="font-medium tabular-nums">{category.amount}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${category.percent}%`,
                          backgroundColor: category.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 space-y-3 border-t border-foreground/10 pt-4">
                {PREVIEW_EXPENSES.map((expense) => (
                  <div key={expense.title} className="flex items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold text-foreground/75"
                      style={{ backgroundColor: `${expense.color}26` }}
                    >
                      {expense.title[0]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {expense.title}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-foreground/50">
                        {expense.meta}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {expense.amount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-foreground/10 bg-foreground/[0.015]">
          <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 sm:py-16">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-foreground/45">
              Что уже умеет
            </p>
            <h2 className="mt-2 max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl">
              Ничего лишнего, только то, что помогает управлять бюджетом
            </h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {FEATURES.map((feature) => (
                <li
                  key={feature.title}
                  className="rounded-2xl border border-foreground/10 bg-background p-5"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
                    <feature.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-foreground/60">
                    {feature.text}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-foreground/10">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-5 text-xs text-foreground/45 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Семейный бюджет · данные на сервере Timeweb Cloud</span>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <a href="/privacy/" className="transition-colors hover:text-foreground">
              Политика конфиденциальности
            </a>
            <a href="/terms/" className="transition-colors hover:text-foreground">
              Условия использования
            </a>
          </span>
        </div>
      </footer>

      {dialogMode && (
        <AuthDialog initialMode={dialogMode} onClose={() => setDialogMode(null)} />
      )}
    </div>
  );
}
