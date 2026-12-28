"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest } from "@/lib/apiClient";
import { translateError } from "@/lib/errors";
import {
  cardClass,
  errorBoxClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";

type NameCount = { name: string; count: number };
type DailyRow = { day: string; events: number; actors: number };
type RecentEvent = {
  id: string;
  app: string;
  eventName: string;
  screen: string | null;
  platform: string | null;
  appVersion: string | null;
  osVersion: string | null;
  installId: string | null;
  userId: string | null;
  email: string | null;
  properties: Record<string, unknown>;
  occurredAt: string;
  createdAt: string;
};

type Summary = {
  days: number;
  totals: { events: number; actors: number; active24h: number; active7d: number };
  daily: DailyRow[];
  events: NameCount[];
  screens: NameCount[];
  platforms: NameCount[];
  recent: RecentEvent[];
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function NameCountList({ title, items }: { title: string; items: NameCount[] }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <section className={`${cardClass} bg-background p-5 sm:p-6`}>
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-foreground/50">Пока нет данных.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-2.5">
          {items.map((item) => (
            <div key={item.name}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-mono text-xs text-foreground/75">{item.name}</span>
                <span className="shrink-0 tabular-nums text-foreground/55">{item.count}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
                <div
                  className="h-full rounded-full bg-foreground/40"
                  style={{ width: `${Math.max(2, (item.count / max) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function AdminAnalytics() {
  const { user, loading: authLoading, signIn, signOut } = useAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const load = useCallback(async (nextDays: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiRequest<Summary>(
        `/api/admin/analytics/summary?days=${nextDays}`,
      );
      setData(result);
    } catch (err) {
      setError(translateError(err, "Не удалось загрузить аналитику"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.isAdmin) {
      return;
    }
    let cancelled = false;
    async function start() {
      await Promise.resolve();
      if (!cancelled) {
        await load(days);
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [user, days, load]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setLoginError(translateError(err, "Не удалось войти"));
    } finally {
      setLoginBusy(false);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-foreground/50">
        Загружаем…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 py-10">
        <section className={`${cardClass} w-full max-w-sm bg-background p-6`}>
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Админ-панель
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">Вход администратора</h1>
          <form onSubmit={handleLogin} className="mt-5 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoComplete="email"
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Пароль
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="current-password"
                className={inputClass}
              />
            </label>
            {loginError && (
              <p role="alert" className={errorBoxClass}>
                {loginError}
              </p>
            )}
            <button type="submit" disabled={loginBusy} className={`${primaryButtonClass} w-full`}>
              {loginBusy ? "Входим…" : "Войти"}
            </button>
          </form>
          <p className="mt-4 text-center text-xs text-foreground/45">
            <Link href="/" className="underline underline-offset-2 hover:text-foreground">
              На сайт
            </Link>
          </p>
        </section>
      </div>
    );
  }

  if (!user.isAdmin) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 py-10">
        <section className={`${cardClass} w-full max-w-sm bg-background p-6 text-center`}>
          <h1 className="text-lg font-semibold tracking-tight">Нет доступа</h1>
          <p className="mt-2 text-sm text-foreground/55">
            Эта страница доступна только администратору.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link href="/" className={secondaryButtonClass}>
              На сайт
            </Link>
            <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>
              Выйти
            </button>
          </div>
        </section>
      </div>
    );
  }

  const maxDailyEvents = Math.max(1, ...(data?.daily.map((row) => row.events) ?? [1]));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Админ-панель
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Аналитика поведения</h1>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/vip/" className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}>
            VIP
          </Link>
          <Link href="/" className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}>
            На сайт
          </Link>
          <button
            type="button"
            onClick={() => void signOut()}
            className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}
          >
            Выйти
          </button>
        </div>
      </header>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {[7, 30, 90].map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setDays(value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              days === value
                ? "bg-foreground text-background"
                : "border border-foreground/10 text-foreground/60 hover:bg-foreground/5 hover:text-foreground"
            }`}
          >
            {value} дней
          </button>
        ))}
        <span className="ml-auto text-xs text-foreground/45">
          {loading ? "Обновляем…" : "Данные с продакшена"}
        </span>
      </div>

      {error && (
        <p role="alert" className={`${errorBoxClass} mt-4`}>
          {error}
        </p>
      )}

      {data && (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Активны за 24 часа", value: data.totals.active24h },
              { label: "Активны за 7 дней", value: data.totals.active7d },
              { label: "Уникальных за период", value: data.totals.actors },
              { label: "Событий за период", value: data.totals.events },
            ].map((item) => (
              <div key={item.label} className={`${cardClass} bg-background p-4`}>
                <p className="text-xs text-foreground/50">{item.label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{item.value}</p>
              </div>
            ))}
          </div>

          <section className={`${cardClass} mt-4 bg-background p-5 sm:p-6`}>
            <h2 className="text-base font-semibold tracking-tight">Активность по дням</h2>
            {data.daily.length === 0 ? (
              <p className="mt-2 text-sm text-foreground/50">Событий пока нет.</p>
            ) : (
              <div className="mt-5 flex h-40 items-end gap-1">
                {data.daily.map((row) => (
                  <div
                    key={row.day}
                    className="group relative flex h-full min-w-[8px] flex-1 items-end"
                    title={`${row.day}: ${row.events} событий, ${row.actors} пользователей`}
                  >
                    <div
                      className="w-full rounded-t bg-foreground/45 transition-colors group-hover:bg-foreground/70"
                      style={{ height: `${Math.max(3, (row.events / maxDailyEvents) * 100)}%` }}
                    />
                  </div>
                ))}
              </div>
            )}
            {data.daily.length > 0 && (
              <div className="mt-2 flex justify-between text-[10px] text-foreground/40">
                <span>{data.daily[0]?.day}</span>
                <span>{data.daily[data.daily.length - 1]?.day}</span>
              </div>
            )}
          </section>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <NameCountList title="Топ событий" items={data.events} />
            <NameCountList title="Топ экранов" items={data.screens} />
            <NameCountList title="Платформы" items={data.platforms} />
          </div>

          <section className={`${cardClass} mt-4 overflow-hidden bg-background`}>
            <div className="p-5 sm:p-6">
              <h2 className="text-base font-semibold tracking-tight">Последние события</h2>
              <p className="mt-0.5 text-xs text-foreground/45">
                Последние 100 событий. Суммы, заметки и фото чеков сюда не попадают.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="border-y border-foreground/10 bg-foreground/[0.02] uppercase tracking-wider text-foreground/45">
                  <tr>
                    <th className="px-4 py-2 font-medium">Время</th>
                    <th className="px-4 py-2 font-medium">Событие</th>
                    <th className="px-4 py-2 font-medium">Экран</th>
                    <th className="px-4 py-2 font-medium">Платформа</th>
                    <th className="px-4 py-2 font-medium">Пользователь</th>
                    <th className="px-4 py-2 font-medium">Свойства</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-foreground/[0.06]">
                  {data.recent.map((event) => (
                    <tr key={event.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-foreground/55">
                        {formatDateTime(event.occurredAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-foreground/80">
                        {event.eventName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-foreground/60">
                        {event.screen ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-foreground/60">
                        {[event.platform, event.appVersion].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-2.5 text-foreground/60">
                        {event.email ?? event.installId ?? "аноним"}
                      </td>
                      <td className="max-w-[240px] truncate px-4 py-2.5 font-mono text-foreground/45">
                        {Object.keys(event.properties).length > 0
                          ? JSON.stringify(event.properties)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                  {data.recent.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-foreground/50">
                        Событий пока нет.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
