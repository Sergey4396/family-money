import { Router } from "express";
import { currentUser, requireAdmin, requireAuth } from "../auth";
import { pool, withTransaction } from "../db";
import { toIso } from "../helpers";
import { handle, HttpError } from "../http";

const router = Router();
router.use(requireAuth, requireAdmin);

router.get(
  "/analytics/summary",
  handle(async (req, res) => {
    const rawDays = Number(req.query.days ?? 30);
    const days = Number.isFinite(rawDays)
      ? Math.min(180, Math.max(1, Math.round(rawDays)))
      : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const actorExpr =
      "coalesce(user_id::text, nullif(install_id, ''), nullif(session_id, ''))";

    const [
      totalsResult,
      active24Result,
      active7Result,
      dailyResult,
      eventsResult,
      screensResult,
      platformsResult,
      recentResult,
    ] = await Promise.all([
      pool.query<{ events: number; actors: number }>(
        `select count(*)::int as events,
                count(distinct ${actorExpr})::int as actors
         from analytics_events
         where created_at >= $1`,
        [since.toISOString()],
      ),
      pool.query<{ actors: number }>(
        `select count(distinct ${actorExpr})::int as actors
         from analytics_events
         where created_at >= now() - interval '24 hours'`,
      ),
      pool.query<{ actors: number }>(
        `select count(distinct ${actorExpr})::int as actors
         from analytics_events
         where created_at >= now() - interval '7 days'`,
      ),
      pool.query<{ day: string; events: number; actors: number }>(
        `select to_char(created_at at time zone 'Europe/Moscow', 'YYYY-MM-DD') as day,
                count(*)::int as events,
                count(distinct ${actorExpr})::int as actors
         from analytics_events
         where created_at >= $1
         group by 1
         order by 1 asc`,
        [since.toISOString()],
      ),
      pool.query<{ name: string; count: number }>(
        `select event_name as name, count(*)::int as count
         from analytics_events
         where created_at >= $1
         group by 1
         order by 2 desc, 1 asc
         limit 30`,
        [since.toISOString()],
      ),
      pool.query<{ name: string; count: number }>(
        `select screen as name, count(*)::int as count
         from analytics_events
         where created_at >= $1 and screen is not null and screen <> ''
         group by 1
         order by 2 desc, 1 asc
         limit 30`,
        [since.toISOString()],
      ),
      pool.query<{ name: string; count: number }>(
        `select coalesce(nullif(platform, ''), 'unknown') as name,
                count(*)::int as count
         from analytics_events
         where created_at >= $1
         group by 1
         order by 2 desc, 1 asc`,
        [since.toISOString()],
      ),
      pool.query<{
        id: string;
        app: string;
        event_name: string;
        screen: string | null;
        platform: string | null;
        app_version: string | null;
        os_version: string | null;
        install_id: string | null;
        user_id: string | null;
        email: string | null;
        properties: unknown;
        occurred_at: Date | string;
        created_at: Date | string;
      }>(
        `select e.id::text as id, e.app, e.event_name, e.screen, e.platform,
                e.app_version, e.os_version, e.install_id, e.user_id, u.email,
                e.properties, e.occurred_at, e.created_at
         from analytics_events e
         left join users u on u.id = e.user_id
         order by e.id desc
         limit 100`,
      ),
    ]);

    res.json({
      days,
      totals: {
        events: totalsResult.rows[0]?.events ?? 0,
        actors: totalsResult.rows[0]?.actors ?? 0,
        active24h: active24Result.rows[0]?.actors ?? 0,
        active7d: active7Result.rows[0]?.actors ?? 0,
      },
      daily: dailyResult.rows,
      events: eventsResult.rows,
      screens: screensResult.rows.filter((row) => row.name),
      platforms: platformsResult.rows,
      recent: recentResult.rows.map((row) => ({
        id: row.id,
        app: row.app,
        eventName: row.event_name,
        screen: row.screen,
        platform: row.platform,
        appVersion: row.app_version,
        osVersion: row.os_version,
        installId: row.install_id,
        userId: row.user_id,
        email: row.email,
        properties: row.properties ?? {},
        occurredAt: toIso(row.occurred_at),
        createdAt: toIso(row.created_at),
      })),
    });
  }),
);

// ---------------------------------------------------------------------------
// Глобальный VIP по email (общий для продуктов)
// ---------------------------------------------------------------------------

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseVipEmail(raw: unknown): string {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    throw new HttpError(400, "invalid_email", "Укажите корректный email.");
  }
  return email;
}

function parseVipExpiry(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const date = new Date(String(raw));
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, "invalid_expiry", "Некорректная дата окончания VIP.");
  }
  if (date.getTime() <= Date.now()) {
    throw new HttpError(400, "invalid_expiry", "Дата окончания должна быть в будущем.");
  }
  return date;
}

function parseVipNote(raw: unknown): string {
  if (raw === null || raw === undefined) {
    return "";
  }
  return String(raw).trim().slice(0, 200);
}

type VipRow = {
  email: string;
  is_active: boolean;
  expires_at: Date | string | null;
  source: string;
  note: string;
  created_at: Date | string;
  updated_at: Date | string;
};

function mapVip(row: VipRow & { active_now?: boolean }) {
  const activeNow =
    row.active_now ??
    (row.is_active &&
      (row.expires_at === null ||
        new Date(row.expires_at).getTime() > Date.now()));
  return {
    email: row.email,
    isActive: row.is_active,
    activeNow,
    expiresAt: row.expires_at ? toIso(row.expires_at) : null,
    source: row.source,
    note: row.note,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

router.get(
  "/vip",
  handle(async (req, res) => {
    const query =
      typeof req.query.query === "string" ? req.query.query.trim().toLowerCase() : "";
    const result = await pool.query<VipRow & { active_now: boolean }>(
      `select email, is_active, expires_at, source, note, created_at, updated_at,
              (is_active and (expires_at is null or expires_at > now())) as active_now
       from vip_emails
       where ($1 = '' or email ilike '%' || $1 || '%')
       order by active_now desc, updated_at desc
       limit 100`,
      [query],
    );
    res.json(result.rows.map(mapVip));
  }),
);

router.get(
  "/users",
  handle(async (req, res) => {
    const query =
      typeof req.query.query === "string" ? req.query.query.trim().toLowerCase() : "";
    const result = await pool.query<{
      id: string;
      email: string;
      display_name: string;
      is_admin: boolean;
      created_at: Date | string;
      is_premium: boolean;
      premium_until: Date | string | null;
      family_name: string | null;
      family_members: number;
      expense_count: number;
    }>(
      `select u.id, u.email, u.display_name, u.is_admin, u.created_at,
              coalesce(ep.is_premium, false) as is_premium,
              ep.premium_until,
              (select f.name from members m join families f on f.id = m.family_id
               where m.user_id = u.id limit 1) as family_name,
              (select count(*)::int from members m
               where m.family_id = (select m2.family_id from members m2 where m2.user_id = u.id limit 1)) as family_members,
              (select count(*)::int from expenses e
               where e.family_id = (select m2.family_id from members m2 where m2.user_id = u.id limit 1)) as expense_count
       from users u
       left join user_effective_premium ep on ep.user_id = u.id
       where ($1 = '' or u.email ilike '%' || $1 || '%' or u.display_name ilike '%' || $1 || '%')
       order by u.created_at desc
       limit 50`,
      [query],
    );
    res.json(
      result.rows.map((row) => ({
        id: row.id,
        email: row.email,
        displayName: row.display_name,
        isAdmin: row.is_admin,
        isPremium: row.is_premium,
        premiumUntil: row.premium_until ? toIso(row.premium_until) : null,
        familyName: row.family_name,
        familyMembers: row.family_members,
        expenseCount: row.expense_count,
        createdAt: toIso(row.created_at),
      })),
    );
  }),
);

router.post(
  "/vip",
  handle(async (req, res) => {
    const admin = currentUser(req);
    const payload = (req.body ?? {}) as Record<string, unknown>;
    const email = parseVipEmail(payload.email);
    const active = payload.active !== false;
    const expiresAt = parseVipExpiry(payload.expiresAt);
    const note = parseVipNote(payload.note);

    const saved = await withTransaction(async (client) => {
      const result = await client.query<VipRow>(
        `insert into vip_emails (email, is_active, expires_at, source, note, updated_at)
         values ($1, $2, $3, 'admin', $4, now())
         on conflict (email) do update
         set is_active = excluded.is_active,
             expires_at = excluded.expires_at,
             source = 'admin',
             note = excluded.note,
             updated_at = now()
         returning email, is_active, expires_at, source, note, created_at, updated_at`,
        [email, active, expiresAt, note],
      );
      const action = active ? "vip_granted" : "vip_revoked";
      await client.query(
        `insert into admin_audit_log (admin_user_id, action, target_email, details)
         values ($1, $2, $3, $4::jsonb)`,
        [
          admin.id,
          action,
          email,
          JSON.stringify({ expiresAt: expiresAt?.toISOString() ?? null, note }),
        ],
      );
      const target = await client.query<{ id: string }>(
        "select id from users where lower(email) = $1",
        [email],
      );
      await client.query(
        `insert into analytics_events (app, user_id, event_name, platform, properties)
         values ('family_money', $1, $2, 'server', $3::jsonb)`,
        [
          target.rows[0]?.id ?? null,
          active ? "premium_granted" : "premium_revoked",
          JSON.stringify({ expiresAt: expiresAt?.toISOString() ?? null }),
        ],
      );
      return result.rows[0];
    });

    res.status(201).json(mapVip(saved));
  }),
);

router.delete(
  "/vip/:email",
  handle(async (req, res) => {
    const admin = currentUser(req);
    const email = parseVipEmail(req.params.email);
    await withTransaction(async (client) => {
      const removed = await client.query(
        "delete from vip_emails where email = $1 returning email",
        [email],
      );
      if ((removed.rowCount ?? 0) === 0) {
        throw new HttpError(404, "vip_not_found", "VIP для этого email не найден.");
      }
      await client.query(
        `insert into admin_audit_log (admin_user_id, action, target_email, details)
         values ($1, 'vip_revoked', $2, '{}'::jsonb)`,
        [admin.id, email],
      );
      const target = await client.query<{ id: string }>(
        "select id from users where lower(email) = $1",
        [email],
      );
      await client.query(
        `insert into analytics_events (app, user_id, event_name, platform, properties)
         values ('family_money', $1, 'premium_revoked', 'server', '{}'::jsonb)`,
        [target.rows[0]?.id ?? null],
      );
    });
    res.status(204).end();
  }),
);

router.get(
  "/audit",
  handle(async (req, res) => {
    const limitRaw = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(limitRaw)
      ? Math.min(200, Math.max(1, Math.round(limitRaw)))
      : 50;
    const result = await pool.query<{
      id: string;
      action: string;
      target_email: string | null;
      details: unknown;
      created_at: Date | string;
      admin_email: string | null;
    }>(
      `select a.id::text as id, a.action, a.target_email, a.details,
              a.created_at, u.email as admin_email
       from admin_audit_log a
       left join users u on u.id = a.admin_user_id
       order by a.id desc
       limit $1`,
      [limit],
    );
    res.json(
      result.rows.map((row) => ({
        id: row.id,
        action: row.action,
        targetEmail: row.target_email,
        details: row.details ?? {},
        createdAt: toIso(row.created_at),
        adminEmail: row.admin_email,
      })),
    );
  }),
);

export default router;
