"use client";

import { useTheme } from "@/components/ThemeProvider";
import { MonitorIcon, MoonIcon, PaletteIcon, SunIcon } from "@/components/icons";
import { trackEvent } from "@/lib/tracker";
import type { ThemePreference } from "@/lib/theme";

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: typeof MonitorIcon;
}> = [
  { value: "system", label: "Системная", icon: MonitorIcon },
  { value: "light", label: "Светлая", icon: SunIcon },
  { value: "dark", label: "Тёмная", icon: MoonIcon },
];

export default function AppearanceCard() {
  const { preference, resolved, setPreference } = useTheme();

  return (
    <section className="rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
          <PaletteIcon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Оформление</h2>
          <p className="mt-0.5 text-sm text-foreground/55">
            Тема интерфейса: системная, светлая или тёмная
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2" role="group" aria-label="Тема интерфейса">
        {OPTIONS.map((option) => {
          const active = preference === option.value;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setPreference(option.value);
                trackEvent("theme_changed", { properties: { mode: option.value } });
              }}
              aria-pressed={active}
              className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-3 text-xs font-medium transition-colors ${
                active
                  ? "border-foreground bg-foreground text-background"
                  : "border-foreground/10 text-foreground/60 hover:bg-foreground/[0.03] hover:text-foreground"
              }`}
            >
              <Icon className="h-5 w-5" />
              {option.label}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-foreground/45">
        Сейчас активна {resolved === "dark" ? "тёмная" : "светлая"} тема
        {preference === "system" ? " — выбрана системная настройка." : "."}
      </p>
    </section>
  );
}
