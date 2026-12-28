"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import BrandMark from "@/components/BrandMark";
import Landing from "@/components/Landing";
import Onboarding from "@/components/Onboarding";
import ThemeToggle from "@/components/ThemeToggle";
import ExpensesView from "@/components/expenses/ExpensesView";
import AnalyticsView from "@/components/analytics/AnalyticsView";
import ImportView from "@/components/import/ImportView";
import SettingsView from "@/components/settings/SettingsView";
import {
  ChartIcon,
  LogOutIcon,
  SlidersIcon,
  UploadIcon,
  WalletIcon,
} from "@/components/icons";
import { trackEvent } from "@/lib/tracker";
import { getInitials } from "@/lib/format";
import { primaryButtonClass, secondaryButtonClass } from "@/lib/styles";

export type ViewKey = "expenses" | "analytics" | "import" | "settings";

const NAV_ITEMS: Array<{
  key: ViewKey;
  href: string;
  label: string;
  icon: typeof WalletIcon;
}> = [
  { key: "expenses", href: "/", label: "Расходы", icon: WalletIcon },
  { key: "analytics", href: "/analytics/", label: "Аналитика", icon: ChartIcon },
  { key: "import", href: "/import/", label: "Импорт", icon: UploadIcon },
  { key: "settings", href: "/settings/", label: "Настройки", icon: SlidersIcon },
];

export default function AppShell({ view }: { view: ViewKey }) {
  const { user, loading: authLoading } = useAuth();
  const { family, loading: familyLoading, error, refreshFamily } = useFamily();

  const prevScreenRef = useRef<string | null>(null);

  useEffect(() => {
    trackEvent("app_open", { properties: { platform: "web" } });
    function handleVisibility() {
      trackEvent(document.visibilityState === "hidden" ? "app_background" : "app_resume");
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }
    let screen: string | null = null;
    if (!user) {
      screen = "welcome";
    } else if (!familyLoading && !family) {
      screen = "onboarding";
    } else if (family) {
      screen = view;
    }
    if (!screen) {
      return;
    }
    const previous = prevScreenRef.current;
    trackEvent("screen_view", {
      screen,
      properties: previous && previous !== screen ? { from_screen: previous } : {},
    });
    prevScreenRef.current = screen;
  }, [authLoading, user, familyLoading, family, view]);

  if (authLoading) {
    return <FullScreenSpinner text="Загружаем…" />;
  }

  if (!user) {
    return <Landing />;
  }

  if (familyLoading) {
    return <FullScreenSpinner text="Загружаем данные семьи…" />;
  }

  if (error && !family) {
    return <LoadErrorScreen message={error} onRetry={() => void refreshFamily()} />;
  }

  if (!family) {
    return <Onboarding />;
  }

  return <Workspace view={view} />;
}

function FullScreenSpinner({ text }: { text: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <BrandMark />
      <span
        className="h-5 w-5 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground/70"
        aria-hidden="true"
      />
      <p className="text-sm text-foreground/50">{text}</p>
    </div>
  );
}

function LoadErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { signOut } = useAuth();
  const showSetupHint =
    message.includes("API") ||
    message.includes("настроен") ||
    message.includes("сервер");

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-foreground/10 bg-background p-6 text-center shadow-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/10 text-2xl text-red-500">
          !
        </span>
        <h1 className="mt-4 text-lg font-semibold tracking-tight">
          Не удалось загрузить данные
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-foreground/60">{message}</p>
        {showSetupHint && (
          <p className="mt-3 rounded-lg border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-xs leading-relaxed text-foreground/50">
            Проверьте, что рядом с сайтом работает API семейного бюджета и что в
            настройках сборки указан <code className="font-mono">NEXT_PUBLIC_API_URL</code>.
          </p>
        )}
        <div className="mt-5 flex flex-col-reverse justify-center gap-2 sm:flex-row">
          <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>
            Выйти
          </button>
          <button type="button" onClick={onRetry} className={primaryButtonClass}>
            Повторить
          </button>
        </div>
      </div>
    </div>
  );
}

function Workspace({ view }: { view: ViewKey }) {
  const { user, displayName, signOut } = useAuth();
  const { family, members } = useFamily();

  if (!family) {
    return null;
  }

  const myName = members.find((member) => member.userId === user?.id)?.displayName ?? displayName;
  const initials = getInitials(myName);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-foreground/10 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
          >
            <BrandMark />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold tracking-tight">
                Семейный бюджет
              </span>
              <span className="block truncate text-[11px] font-medium text-foreground/45">
                {family.name}
              </span>
            </span>
          </Link>

          <nav
            aria-label="Разделы"
            className="hidden items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.02] p-1 lg:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = item.key === view;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-foreground text-background"
                      : "text-foreground/60 hover:bg-foreground/5 hover:text-foreground"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link
              href="/settings/"
              aria-label="Профиль и настройки"
              title={myName}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/10 text-xs font-semibold text-foreground/75 transition-colors hover:bg-foreground/15 lg:hidden"
            >
              {initials}
            </Link>
            <span className="hidden items-center gap-1.5 lg:flex">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/10 text-[11px] font-semibold text-foreground/75"
                title={myName}
              >
                {initials}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Выйти из аккаунта"
                title="Выйти из аккаунта"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/45 transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                <LogOutIcon className="h-4 w-4" />
              </button>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pt-8 lg:pb-16">
        {view === "expenses" && <ExpensesView />}
        {view === "analytics" && <AnalyticsView />}
        {view === "import" && <ImportView />}
        {view === "settings" && <SettingsView />}
      </main>

      <nav
        aria-label="Разделы"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-foreground/10 bg-background/90 backdrop-blur-md lg:hidden"
      >
        <div
          className="grid grid-cols-4"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {NAV_ITEMS.map((item) => {
            const active = item.key === view;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  active ? "text-foreground" : "text-foreground/45 hover:text-foreground/75"
                }`}
              >
                <item.icon className={`h-5 w-5 ${active ? "" : "opacity-80"}`} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
