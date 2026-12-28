"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { ApiError, apiRequest } from "@/lib/apiClient";
import { translateError } from "@/lib/errors";
import {
  cardClass,
  dangerButtonClass,
  errorBoxClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  successBoxClass,
} from "@/lib/styles";

type VipEntry = {
  email: string;
  isActive: boolean;
  activeNow: boolean;
  expiresAt: string | null;
  source: string;
  note: string;
  createdAt: string;
  updatedAt: string;
};

type AdminUser = {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  isPremium: boolean;
  premiumUntil: string | null;
  familyName: string | null;
  familyMembers: number;
  expenseCount: number;
  createdAt: string;
};

type AuditEntry = {
  id: string;
  action: string;
  targetEmail: string | null;
  details: Record<string, unknown>;
  createdAt: string;
  adminEmail: string | null;
};

type Duration = "forever" | "30" | "90" | "365" | "date";

function formatDate(iso: string | null): string {
  if (!iso) return "бессрочно";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso ?? "";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function AdminVip() {
  const { user, loading: authLoading, signIn, signOut } = useAuth();

  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [duration, setDuration] = useState<Duration>("forever");
  const [customDate, setCustomDate] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [vipQuery, setVipQuery] = useState("");
  const [vipEntries, setVipEntries] = useState<VipEntry[]>([]);
  const [usersQuery, setUsersQuery] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async (vipSearch: string, userSearch: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [vipData, usersData, auditData] = await Promise.all([
        apiRequest<VipEntry[]>(
          `/api/admin/vip${vipSearch.trim() ? `?query=${encodeURIComponent(vipSearch.trim())}` : ""}`,
        ),
        apiRequest<AdminUser[]>(
          `/api/admin/users${userSearch.trim() ? `?query=${encodeURIComponent(userSearch.trim())}` : ""}`,
        ),
        apiRequest<AuditEntry[]>("/api/admin/audit?limit=20"),
      ]);
      setVipEntries(vipData);
      setUsers(usersData);
      setAudit(auditData);
    } catch (err) {
      setLoadError(translateError(err, "Не удалось загрузить данные"));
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
        await loadAll("", "");
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [user, loadAll]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      await signIn(loginEmail.trim(), loginPassword);
    } catch (err) {
      setLoginError(translateError(err, "Не удалось войти"));
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormMessage(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setFormError("Укажите email.");
      return;
    }
    let expiresAt: string | null = null;
    if (duration === "30" || duration === "90" || duration === "365") {
      expiresAt = new Date(Date.now() + Number(duration) * 86400000).toISOString();
    } else if (duration === "date") {
      if (!customDate) {
        setFormError("Выберите дату окончания.");
        return;
      }
      const date = new Date(`${customDate}T23:59:59`);
      if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
        setFormError("Дата окончания должна быть в будущем.");
        return;
      }
      expiresAt = date.toISOString();
    }
    setFormBusy(true);
    try {
      await apiRequest("/api/admin/vip", {
        method: "POST",
        body: { email: cleanEmail, active: true, expiresAt, note: note.trim() },
      });
      setFormMessage(`VIP выдан для ${cleanEmail}`);
      setEmail("");
      setNote("");
      setCustomDate("");
      setDuration("forever");
      await loadAll(vipQuery, usersQuery);
    } catch (err) {
      setFormError(translateError(err, "Не удалось выдать VIP"));
    } finally {
      setFormBusy(false);
    }
  }

  async function handleRevoke(targetEmail: string) {
    if (!window.confirm(`Снять VIP с ${targetEmail}?`)) {
      return;
    }
    setFormError(null);
    setFormMessage(null);
    try {
      await apiRequest(`/api/admin/vip/${encodeURIComponent(targetEmail)}`, {
        method: "DELETE",
      });
      setFormMessage(`VIP снят с ${targetEmail}`);
      await loadAll(vipQuery, usersQuery);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setFormError("VIP для этого email уже не найден.");
        await loadAll(vipQuery, usersQuery);
      } else {
        setFormError(translateError(err, "Не удалось снять VIP"));
      }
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
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                required
                autoComplete="email"
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Пароль
              <input
                type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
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

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Админ-панель
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">VIP-доступ</h1>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/analytics/" className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}>
            Аналитика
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

      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-foreground/55">
        VIP хранится в общем списке по email и действует во всех продуктах, подключённых к
        этому списку. Для «Семейного бюджета» он сразу снимает лимит 200 расходов и даёт
        бейдж VIP.
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
        <section className={`${cardClass} bg-background p-5 sm:p-6`}>
          <h2 className="text-base font-semibold tracking-tight">Выдать VIP</h2>
          <p className="mt-0.5 text-xs text-foreground/50">
            Email может быть не зарегистрирован в «Семейном бюджете» — VIP применится,
            когда аккаунт с этим email появится.
          </p>
          <form onSubmit={handleGrant} className="mt-4 flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Email пользователя
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                placeholder="user@example.com"
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Срок
              <select
                value={duration}
                onChange={(event) => setDuration(event.target.value as Duration)}
                className={inputClass}
              >
                <option value="forever">Бессрочно</option>
                <option value="30">30 дней</option>
                <option value="90">90 дней</option>
                <option value="365">1 год</option>
                <option value="date">До даты…</option>
              </select>
            </label>
            {duration === "date" && (
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Дата окончания
                <input
                  type="date"
                  value={customDate}
                  onChange={(event) => setCustomDate(event.target.value)}
                  className={inputClass}
                />
              </label>
            )}
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Заметка
              <input
                type="text"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={200}
                placeholder="Например: друг, промо, поддержка"
                className={inputClass}
              />
            </label>
            {formError && (
              <p role="alert" className={errorBoxClass}>
                {formError}
              </p>
            )}
            {formMessage && (
              <p role="status" className={successBoxClass}>
                {formMessage}
              </p>
            )}
            <button type="submit" disabled={formBusy} className={primaryButtonClass}>
              {formBusy ? "Сохраняем…" : "Выдать VIP"}
            </button>
          </form>
        </section>

        <section className={`${cardClass} bg-background p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold tracking-tight">Пользователи приложения</h2>
              <p className="mt-0.5 text-xs text-foreground/50">
                Нажмите «Выбрать», чтобы подставить email в форму слева.
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="search"
              value={usersQuery}
              onChange={(event) => setUsersQuery(event.target.value)}
              placeholder="Поиск по email или имени"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => void loadAll(vipQuery, usersQuery)}
              className={`${secondaryButtonClass} shrink-0 px-3.5 py-2 text-xs`}
            >
              Найти
            </button>
          </div>
          <div className="mt-3 max-h-[380px] overflow-y-auto rounded-xl border border-foreground/10">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-foreground/10 bg-foreground/[0.03] uppercase tracking-wider text-foreground/45">
                <tr>
                  <th className="px-3 py-2 font-medium">Пользователь</th>
                  <th className="px-3 py-2 font-medium">VIP</th>
                  <th className="px-3 py-2 font-medium">Семья</th>
                  <th className="px-3 py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground/[0.06]">
                {users.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5">
                      <span className="block truncate font-medium text-foreground/80">
                        {item.displayName}
                      </span>
                      <span className="block truncate text-foreground/45">{item.email}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {item.isPremium ? (
                        <span className="text-amber-700 dark:text-amber-300">
                          {item.premiumUntil ? `до ${formatDate(item.premiumUntil)}` : "активен"}
                        </span>
                      ) : (
                        <span className="text-foreground/40">нет</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-foreground/55">
                      {item.familyName
                        ? `${item.familyName} · ${item.expenseCount} расх.`
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(item.email);
                          setFormError(null);
                          setFormMessage(null);
                        }}
                        className="text-xs font-medium text-foreground/60 underline-offset-2 hover:text-foreground hover:underline"
                      >
                        Выбрать
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-foreground/45">
                      Пользователи не найдены.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className={`${cardClass} mt-4 overflow-hidden bg-background`}>
        <div className="flex flex-wrap items-center justify-between gap-2 p-5 sm:p-6">
          <div>
            <h2 className="text-base font-semibold tracking-tight">VIP-список</h2>
            <p className="mt-0.5 text-xs text-foreground/50">
              Активные и истёкшие записи. Снятие VIP удаляет запись из списка.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="search"
              value={vipQuery}
              onChange={(event) => setVipQuery(event.target.value)}
              placeholder="Поиск по email"
              className={`${inputClass} w-48`}
            />
            <button
              type="button"
              onClick={() => void loadAll(vipQuery, usersQuery)}
              className={`${secondaryButtonClass} shrink-0 px-3.5 py-2 text-xs`}
            >
              Найти
            </button>
          </div>
        </div>
        {loadError && (
          <p role="alert" className={`${errorBoxClass} mx-5 mb-4 sm:mx-6`}>
            {loadError}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-y border-foreground/10 bg-foreground/[0.02] uppercase tracking-wider text-foreground/45">
              <tr>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">Статус</th>
                <th className="px-4 py-2 font-medium">Срок</th>
                <th className="px-4 py-2 font-medium">Заметка</th>
                <th className="px-4 py-2 font-medium">Изменён</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/[0.06]">
              {vipEntries.map((entry) => (
                <tr key={entry.email}>
                  <td className="px-4 py-3 font-medium text-foreground/80">{entry.email}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {entry.activeNow ? (
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-400">
                        активен
                      </span>
                    ) : entry.isActive ? (
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                        истёк
                      </span>
                    ) : (
                      <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-foreground/50">
                        отключён
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-foreground/60">
                    {formatDate(entry.expiresAt)}
                  </td>
                  <td className="max-w-[220px] truncate px-4 py-3 text-foreground/55">
                    {entry.note || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground/45">
                    {formatDateTime(entry.updatedAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleRevoke(entry.email)}
                      className={`${dangerButtonClass} px-2.5 py-1.5 text-[11px]`}
                    >
                      Снять VIP
                    </button>
                  </td>
                </tr>
              ))}
              {vipEntries.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-foreground/45">
                    {loading ? "Загружаем…" : "VIP-записей пока нет."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${cardClass} mt-4 bg-background p-5 sm:p-6`}>
        <h2 className="text-base font-semibold tracking-tight">Последние действия админов</h2>
        <div className="mt-3 flex flex-col gap-2 text-xs">
          {audit.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-baseline justify-between gap-2 border-b border-foreground/[0.06] pb-2 last:border-0 last:pb-0"
            >
              <span>
                <span className="font-mono text-foreground/75">{entry.action}</span>{" "}
                <span className="text-foreground/55">{entry.targetEmail ?? "—"}</span>
              </span>
              <span className="text-foreground/40">
                {formatDateTime(entry.createdAt)}
                {entry.adminEmail ? ` · ${entry.adminEmail}` : ""}
              </span>
            </div>
          ))}
          {audit.length === 0 && <p className="text-foreground/45">Действий пока нет.</p>}
        </div>
      </section>
    </div>
  );
}
