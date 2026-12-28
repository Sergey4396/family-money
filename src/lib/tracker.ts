"use client";

import { apiRequest, setApiErrorHandler } from "@/lib/apiClient";

const INSTALL_KEY = "family-money:analytics-install:v1";
const SESSION_KEY = "family-money:analytics-session:v1";

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getInstallId(): string {
  try {
    let value = window.localStorage.getItem(INSTALL_KEY);
    if (!value) {
      value = randomId();
      window.localStorage.setItem(INSTALL_KEY, value);
    }
    return value;
  } catch {
    return "";
  }
}

function getSessionId(): string {
  try {
    let value = window.sessionStorage.getItem(SESSION_KEY);
    if (!value) {
      value = randomId();
      window.sessionStorage.setItem(SESSION_KEY, value);
    }
    return value;
  } catch {
    return "";
  }
}

export function trackEvent(
  eventName: string,
  options: { screen?: string; properties?: Record<string, string | number | boolean | null> } = {},
): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const event = {
      app: "family_money",
      event_name: eventName,
      screen: options.screen,
      platform: "web",
      app_version: "1.0.0",
      os_version: navigator.platform.slice(0, 64),
      install_id: getInstallId(),
      session_id: getSessionId(),
      properties: options.properties ?? {},
      occurred_at: new Date().toISOString(),
    };
    void apiRequest("/api/analytics/events", {
      method: "POST",
      body: { events: [event] },
    }).catch(() => {
      // Аналитика не должна ломать интерфейс при недоступном API.
    });
  } catch {
    // ignore
  }
}

function endpointGroup(path: string): string {
  if (path.startsWith("/api/auth")) return "auth";
  if (path.startsWith("/api/family")) return "family";
  if (path.startsWith("/api/categories")) return "categories";
  if (path.startsWith("/api/tags")) return "tags";
  if (path.startsWith("/api/expenses")) return "expenses";
  return "other";
}

setApiErrorHandler((path, error) => {
  trackEvent("api_error", {
    properties: {
      endpoint: endpointGroup(path),
      status: error.status,
      code: error.code,
      network: error.status === 0,
    },
  });
});
