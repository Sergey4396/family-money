"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  parseThemePreference,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

type ThemeState = {
  /** Что выбрал пользователь: системная, светлая или тёмная. */
  preference: ThemePreference;
  /** Итоговая тема после применения системной настройки. */
  resolved: ResolvedTheme;
};

type ThemeContextValue = ThemeState & {
  setPreference: (preference: ThemePreference) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

// На сервере и при гидратации всегда отдаём light/system, а на клиенте
// подставляем сохранённый выбор. Класс .dark на <html> выставляет ещё и
// inline-скрипт в <head>, поэтому вспышки светлой темы нет.
const SERVER_STATE: ThemeState = { preference: "system", resolved: "light" };

let state: ThemeState = SERVER_STATE;
const listeners = new Set<() => void>();
let initialized = false;

function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === "dark") {
    return "dark";
  }
  if (preference === "light") {
    return "light";
  }
  return systemPrefersDark() ? "dark" : "light";
}

function applyTheme(resolved: ResolvedTheme): void {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.theme = resolved;
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function updateTheme(preference: ThemePreference): void {
  const resolved = resolveTheme(preference);
  if (state.preference === preference && state.resolved === resolved) {
    return;
  }
  state = { preference, resolved };
  applyTheme(resolved);
  emit();
}

function ensureInitialized(): void {
  if (initialized || typeof window === "undefined") {
    return;
  }
  initialized = true;

  let stored: ThemePreference = "system";
  try {
    stored = parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    // localStorage может быть недоступен (приватный режим).
  }
  state = { preference: stored, resolved: resolveTheme(stored) };
  applyTheme(state.resolved);

  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (state.preference === "system") {
        updateTheme("system");
      }
    });

  // Синхронизируем выбор между открытыми вкладками.
  window.addEventListener("storage", (event) => {
    if (event.key === THEME_STORAGE_KEY) {
      updateTheme(parseThemePreference(event.newValue));
    }
  });
}

if (typeof window !== "undefined") {
  ensureInitialized();
}

function subscribe(listener: () => void): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ThemeState {
  ensureInitialized();
  return state;
}

function getServerSnapshot(): ThemeState {
  return SERVER_STATE;
}

function setPreferenceValue(next: ThemePreference): void {
  ensureInitialized();
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Без localStorage выбор действует до перезагрузки.
  }
  updateTheme(next);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceValue(next);
  }, []);

  const toggle = useCallback(() => {
    setPreferenceValue(current.resolved === "dark" ? "light" : "dark");
  }, [current.resolved]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference: current.preference,
      resolved: current.resolved,
      setPreference,
      toggle,
    }),
    [current, setPreference, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside <ThemeProvider>");
  }
  return context;
}
