import Link from "next/link";

const LINKS = [
  {
    href: "/privacy/",
    title: "Политика конфиденциальности",
    text: "Какие данные хранятся в локальном и облачном режиме и как удалить аккаунт.",
  },
  {
    href: "/terms/",
    title: "Условия использования",
    text: "Правила работы с сервисом «Семейный бюджет».",
  },
];

export default function LegalCard() {
  return (
    <section className="rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path d="M12 3 4 6v6c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V6l-8-3Z" />
            <path d="m9.5 12 1.8 1.8 3.4-3.6" />
          </svg>
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Правовая информация</h2>
          <p className="mt-0.5 text-sm text-foreground/55">
            Документы сервиса и данные об операторе
          </p>
        </div>
      </div>

      <div className="mt-5 divide-y divide-foreground/10 rounded-xl border border-foreground/10">
        {LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-start justify-between gap-4 p-4 transition-colors hover:bg-foreground/[0.03]"
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium">{item.title}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-foreground/55">
                {item.text}
              </span>
            </span>
            <span aria-hidden="true" className="mt-0.5 text-foreground/40">
              →
            </span>
          </Link>
        ))}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-foreground/45">
        Оператор сервиса — Sergey Riabinin. Вопросы и запросы по данным:{" "}
        <a href="mailto:info@riabinin.net" className="underline underline-offset-2 hover:text-foreground">
          info@riabinin.net
        </a>
      </p>
    </section>
  );
}
