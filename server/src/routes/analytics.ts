import { Router } from "express";
import { withTransaction } from "../db";
import { handle, HttpError } from "../http";

const router = Router();

type ParsedAnalyticsEvent = {
  app: string;
  installId: string | null;
  sessionId: string | null;
  eventName: string;
  screen: string | null;
  platform: string | null;
  appVersion: string | null;
  osVersion: string | null;
  properties: string;
  occurredAt: Date;
};

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const clean = value.trim().replace(/\s+/g, " ");
  if (!clean) {
    return null;
  }
  return clean.slice(0, max);
}

function cleanProperties(value: unknown): string {
  if (value === undefined || value === null) {
    return "{}";
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "invalid_event", "Некорректные свойства события.");
  }
  const result: Record<string, string | number | boolean | null> = {};
  let count = 0;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= 20) {
      break;
    }
    if (!/^[a-zA-Z0-9_]{1,40}$/.test(key)) {
      continue;
    }
    if (typeof raw === "string") {
      result[key] = raw.slice(0, 200);
    } else if (typeof raw === "number" && Number.isFinite(raw)) {
      result[key] = raw;
    } else if (typeof raw === "boolean" || raw === null) {
      result[key] = raw;
    } else {
      continue;
    }
    count += 1;
  }
  const json = JSON.stringify(result);
  return json.length <= 2000 ? json : "{}";
}

function cleanOccurredAt(value: unknown): Date {
  if (typeof value !== "string" || !value.trim()) {
    return new Date();
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    return new Date();
  }
  return date;
}

function parseEvents(body: unknown): ParsedAnalyticsEvent[] {
  const payload = (body ?? {}) as Record<string, unknown>;
  const rawEvents = payload.events;
  if (!Array.isArray(rawEvents) || rawEvents.length === 0) {
    throw new HttpError(400, "empty_events", "Нет событий аналитики.");
  }
  if (rawEvents.length > 100) {
    throw new HttpError(400, "too_many_events", "Слишком много событий за один запрос.");
  }

  return rawEvents.map((raw) => {
    const event = (raw ?? {}) as Record<string, unknown>;
    const eventName = typeof event.event_name === "string" ? event.event_name.trim() : "";
    if (!EVENT_NAME_RE.test(eventName)) {
      throw new HttpError(400, "invalid_event", "Некорректное имя события.");
    }
    return {
      app: cleanText(event.app, 40) ?? "family_money",
      installId: cleanText(event.install_id, 64),
      sessionId: cleanText(event.session_id, 64),
      eventName,
      screen: cleanText(event.screen, 64),
      platform: cleanText(event.platform, 16),
      appVersion: cleanText(event.app_version, 32),
      osVersion: cleanText(event.os_version, 64),
      properties: cleanProperties(event.properties),
      occurredAt: cleanOccurredAt(event.occurred_at),
    };
  });
}

router.post(
  "/events",
  handle(async (req, res) => {
    const events = parseEvents(req.body);
    const userId = req.user?.id ?? null;

    await withTransaction(async (client) => {
      for (const event of events) {
        await client.query(
          `insert into analytics_events
             (app, user_id, install_id, session_id, event_name, screen,
              platform, app_version, os_version, properties, occurred_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)`,
          [
            event.app,
            userId,
            event.installId,
            event.sessionId,
            event.eventName,
            event.screen,
            event.platform,
            event.appVersion,
            event.osVersion,
            event.properties,
            event.occurredAt,
          ],
        );
      }
    });

    res.status(202).json({ accepted: events.length });
  }),
);

export default router;
