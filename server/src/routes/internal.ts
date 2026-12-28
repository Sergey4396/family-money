import { Router } from "express";
import { config } from "../config";
import { pool } from "../db";
import { toIso } from "../helpers";
import { handle, HttpError } from "../http";

const router = Router();

/**
 * Проверка глобального VIP по email для других продуктов.
 * Защищено заголовком X-Internal-Key (переменная окружения INTERNAL_API_KEY).
 */
router.get(
  "/vip",
  handle(async (req, res) => {
    const key = req.headers["x-internal-key"];
    if (!config.internalApiKey || key !== config.internalApiKey) {
      throw new HttpError(401, "unauthorized", "Неверный внутренний ключ.");
    }
    const email =
      typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : "";
    if (!email) {
      throw new HttpError(400, "invalid_email", "Укажите email.");
    }
    const result = await pool.query<{
      email: string;
      is_active: boolean;
      expires_at: Date | string | null;
    }>(
      `select email, is_active, expires_at
       from vip_emails
       where email = $1`,
      [email],
    );
    const row = result.rows[0];
    const active = Boolean(
      row &&
        row.is_active &&
        (row.expires_at === null ||
          new Date(row.expires_at).getTime() > Date.now()),
    );
    res.json({
      email,
      active,
      expiresAt: row?.expires_at ? toIso(row.expires_at) : null,
    });
  }),
);

export default router;
