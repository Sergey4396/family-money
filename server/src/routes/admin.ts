import { Router } from "express";
import { requireAdmin, requireAuth } from "../auth";
import { pool } from "../db";
import { toIso } from "../helpers";
import { handle } from "../http";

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

export default router;
