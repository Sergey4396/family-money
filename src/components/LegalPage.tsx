import Link from "next/link";
import type { ReactNode } from "react";
import Brand from "@/components/Brand";
import ThemeToggle from "@/components/ThemeToggle";

type LegalPageProps = {
  title: string;
  updated: string;
  children: ReactNode;
};

export default function LegalPage({ title, updated, children }: LegalPageProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-foreground/10">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-foreground/20">
            <Brand />
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link
              href="/"
              className="text-sm font-medium text-foreground/55 transition-colors hover:text-foreground"
            >
              ← На главную
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-foreground/45">
            Правовые документы
          </p>
          <a
            href="#english"
            className="rounded-full border border-foreground/10 px-3 py-1 text-xs font-medium text-foreground/55 transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            English version ↓
          </a>
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-foreground/50">Редакция от {updated}</p>

        <div className="legal-doc mt-8">{children}</div>
      </main>

      <footer className="border-t border-foreground/10">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 py-5 text-xs text-foreground/45 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© 2026 «Семейный бюджет» · Riabinin Sergey</span>
          <span className="flex flex-wrap gap-4">
            <Link href="/privacy/" className="hover:text-foreground">
              Политика конфиденциальности
            </Link>
            <Link href="/terms/" className="hover:text-foreground">
              Условия использования
            </Link>
            <a href="mailto:info@riabinin.net" className="hover:text-foreground">
              info@riabinin.net
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
