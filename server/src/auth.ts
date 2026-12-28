import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config";
import { pool, withTransaction } from "./db";
import { HttpError } from "./http";

export type PublicUser = {
  id: string;
  email: string;
  displayName: string;
  isPremium: boolean;
  premiumUntil: string | null;
  isAdmin: boolean;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: PublicUser;
      authTokenHash?: string;
    }
  }
}

type UserRow = {
  id: string;
  email: string;
  display_name: string;
  is_premium?: boolean;
  premium_until?: Date | string | null;
  is_admin?: boolean;
};

type LoginRow = UserRow & {
  password_hash: string;
};

function mapUser(row: UserRow): PublicUser {
  const active = Boolean(row.is_premium);
  const until =
    active && row.premium_until ? new Date(row.premium_until).toISOString() : null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    isPremium: active,
    premiumUntil: until,
    isAdmin: Boolean(row.is_admin),
  };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function tokenFromRequest(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function normalizeEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function validateEmail(email: string): void {
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "invalid_email", "Похоже, email указан с ошибкой.");
  }
}

function cleanDisplayName(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
}

function validateDisplayName(name: string): void {
  if (name.length === 0) {
    throw new HttpError(400, "invalid_name", "Введите имя.");
  }
  if (name.length > 60) {
    throw new HttpError(400, "invalid_name", "Имя должно быть не длиннее 60 символов.");
  }
}

async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);

  // Попутно подчищаем истёкшие сессии, чтобы таблица не росла бесконечно.
  await pool.query("delete from sessions where expires_at <= now()");
  await pool.query(
    "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)",
    [tokenHash, userId, expiresAt],
  );
  return token;
}

export async function registerUser(
  body: unknown,
): Promise<{ token: string; user: PublicUser }> {
  const payload = (body ?? {}) as Record<string, unknown>;
  const email = normalizeEmail(payload.email);
  validateEmail(email);

  const password = typeof payload.password === "string" ? payload.password : "";
  if (password.length < 6 || password.length > 200) {
    throw new HttpError(
      400,
      "weak_password",
      "Пароль должен быть от 6 до 200 символов.",
    );
  }

  let displayName = cleanDisplayName(payload.displayName);
  if (!displayName) {
    displayName = (email.split("@")[0] || "Участник").slice(0, 60);
  }
  validateDisplayName(displayName);

  const existing = await pool.query("select id from users where lower(email) = $1", [email]);
  if ((existing.rowCount ?? 0) > 0) {
    throw new HttpError(
      409,
      "email_taken",
      "Пользователь с таким email уже зарегистрирован. Попробуйте войти.",
    );
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  const id = randomUUID();

  try {
    const inserted = await pool.query<UserRow>(
      `insert into users (id, email, password_hash, display_name)
       values ($1, $2, $3, $4)
       returning id, email, display_name`,
      [id, email, passwordHash, displayName],
    );
    const premium = await pool.query<{
      is_premium: boolean;
      premium_until: Date | string | null;
    }>(
      "select is_premium, premium_until from user_effective_premium where user_id = $1",
      [id],
    );
    const user = mapUser({
      ...inserted.rows[0],
      is_premium: premium.rows[0]?.is_premium ?? false,
      premium_until: premium.rows[0]?.premium_until ?? null,
      is_admin: false,
    });
    const token = await createSession(user.id);
    return { token, user };
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      throw new HttpError(
        409,
        "email_taken",
        "Пользователь с таким email уже зарегистрирован. Попробуйте войти.",
      );
    }
    throw err;
  }
}

export async function loginUser(
  body: unknown,
): Promise<{ token: string; user: PublicUser }> {
  const payload = (body ?? {}) as Record<string, unknown>;
  const email = normalizeEmail(payload.email);
  const password = typeof payload.password === "string" ? payload.password : "";

  if (!email || !password) {
    throw new HttpError(400, "invalid_credentials", "Введите email и пароль.");
  }

  const result = await pool.query<LoginRow>(
    `select u.id, u.email, u.display_name, u.password_hash, u.is_admin,
            coalesce(p.is_premium, false) as is_premium,
            p.premium_until as premium_until
     from users u
     left join user_effective_premium p on p.user_id = u.id
     where lower(u.email) = $1`,
    [email],
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError(401, "invalid_credentials", "Неверный email или пароль.");
  }

  const ok = await bcrypt.compare(password, row.password_hash);
  if (!ok) {
    throw new HttpError(401, "invalid_credentials", "Неверный email или пароль.");
  }

  const token = await createSession(row.id);
  return { token, user: mapUser(row) };
}

export async function authenticateRequest(req: Request): Promise<PublicUser | null> {
  const token = tokenFromRequest(req);
  if (!token) {
    return null;
  }
  const tokenHash = hashToken(token);
  const result = await pool.query<UserRow & { expires_at: Date }>(
    `select u.id, u.email, u.display_name, u.is_admin,
            coalesce(p.is_premium, false) as is_premium,
            p.premium_until as premium_until,
            s.expires_at
     from sessions s
     join users u on u.id = s.user_id
     left join user_effective_premium p on p.user_id = u.id
     where s.token_hash = $1`,
    [tokenHash],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await pool.query("delete from sessions where token_hash = $1", [tokenHash]);
    return null;
  }
  req.authTokenHash = tokenHash;
  return mapUser(row);
}

/** Подставляет req.user, если в запросе есть действующий токен. */
export async function attachUser(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    req.user = (await authenticateRequest(req)) ?? undefined;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new HttpError(401, "unauthorized", "Сессия истекла. Войдите в аккаунт заново."));
    return;
  }
  next();
}

export function currentUser(req: Request): PublicUser {
  if (!req.user) {
    throw new HttpError(401, "unauthorized", "Сессия истекла. Войдите в аккаунт заново.");
  }
  return req.user;
}

export async function logoutRequest(req: Request): Promise<void> {
  const token = tokenFromRequest(req);
  if (!token) {
    return;
  }
  await pool.query("delete from sessions where token_hash = $1", [hashToken(token)]);
}

/**
 * Удаляет аккаунт пользователя по его запросу.
 * - Организатор семьи с другими участниками передаёт права следующему
 *   участнику (по дате вступления).
 * - Если пользователь — последний участник семьи, семья и все её данные
 *   (расходы, категории, теги) удаляются.
 * - В семье с другими участниками расходы пользователя остаются, но
 *   обезличиваются: user_id/created_by обнуляются внешними ключами.
 */
export async function deleteAccount(req: Request): Promise<void> {
  const user = currentUser(req);

  await withTransaction(async (client) => {
    const membershipResult = await client.query<{ family_id: string; role: string }>(
      "select family_id, role from members where user_id = $1 for update",
      [user.id],
    );
    const membership = membershipResult.rows[0];

    if (membership) {
      // Блокируем семью, чтобы организатор не сменился параллельно.
      await client.query("select id from families where id = $1 for update", [
        membership.family_id,
      ]);

      if (membership.role === "owner") {
        const next = await client.query<{ user_id: string }>(
          `select user_id
           from members
           where family_id = $1 and user_id <> $2
           order by joined_at asc, user_id asc
           limit 1`,
          [membership.family_id, user.id],
        );
        const nextUserId = next.rows[0]?.user_id;

        if (nextUserId) {
          await client.query(
            "update members set role = 'owner' where family_id = $1 and user_id = $2",
            [membership.family_id, nextUserId],
          );
          await client.query(
            "update families set owner_id = $2 where id = $1",
            [membership.family_id, nextUserId],
          );
        } else {
          await client.query("delete from families where id = $1", [membership.family_id]);
        }
      }

      // Если семья удалена выше, строка участия уже исчезла каскадом.
      await client.query(
        "delete from members where family_id = $1 and user_id = $2",
        [membership.family_id, user.id],
      );
    }

    await client.query("delete from sessions where user_id = $1", [user.id]);
    await client.query("delete from users where id = $1", [user.id]);
  });
}

export async function updateDisplayName(req: Request, body: unknown): Promise<PublicUser> {
  const user = currentUser(req);
  const payload = (body ?? {}) as Record<string, unknown>;
  const displayName = cleanDisplayName(payload.displayName);
  validateDisplayName(displayName);

  const updated = await pool.query<UserRow>(
    `update users set display_name = $2, updated_at = now()
     where id = $1
     returning id, email, display_name`,
    [user.id, displayName],
  );
  return mapUser({
    ...updated.rows[0],
    is_premium: user.isPremium,
    premium_until: user.premiumUntil,
    is_admin: user.isAdmin,
  });
}

/** Защита админ-методов API. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new HttpError(401, "unauthorized", "Сессия истекла. Войдите в аккаунт заново."));
    return;
  }
  if (!req.user.isAdmin) {
    next(new HttpError(403, "forbidden", "Доступно только администратору."));
    return;
  }
  next();
}

/** Защита будущих премиум-методов API: доступ только при активном VIP. */
export function requirePremium(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new HttpError(401, "unauthorized", "Сессия истекла. Войдите в аккаунт заново."));
    return;
  }
  if (!req.user.isPremium) {
    next(
      new HttpError(
        403,
        "premium_required",
        "Эта функция доступна в Премиуме.",
      ),
    );
    return;
  }
  next();
}
