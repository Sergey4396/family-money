import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { HttpError } from "./http";

export type FamilyRole = "owner" | "member";

/** Сколько расходов можно бесплатно хранить в облачной семье. */
export const FREE_CLOUD_EXPENSE_LIMIT = 200;

export type Membership = {
  familyId: string;
  role: FamilyRole;
};

export type FamilyLimitState = {
  isPremium: boolean;
  count: number;
};

export type FamilyDto = {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
};

export type MemberDto = {
  userId: string;
  role: FamilyRole;
  displayName: string;
  joinedAt: string;
};

export type CategoryDto = {
  id: string;
  name: string;
  color: string;
};

export type TagDto = {
  id: string;
  name: string;
};

export type ExpenseSource = "manual" | "import";

export type ExpenseDto = {
  id: string;
  amount: number;
  spentAt: string;
  note: string;
  categoryId: string | null;
  userId: string | null;
  spenderName: string | null;
  tagIds: string[];
  source: ExpenseSource;
  createdAt: string;
};

export type ValidatedExpenseInput = {
  amount: number;
  spentAt: string;
  note: string;
  categoryId: string;
  userId: string;
  tagIds: string[];
};

export type ExpenseRow = {
  id: string;
  amount: string | number;
  spent_at: string;
  note: string;
  category_id: string | null;
  user_id: string | null;
  spender_name: string | null;
  source: ExpenseSource;
  created_at: Date | string;
  tag_ids: string[] | null;
};

export const DEFAULT_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: "Продукты", color: "#22c55e" },
  { name: "Жильё", color: "#f59e0b" },
  { name: "Транспорт", color: "#3b82f6" },
  { name: "Здоровье", color: "#ef4444" },
  { name: "Кафе и рестораны", color: "#f97316" },
  { name: "Развлечения", color: "#a855f7" },
  { name: "Одежда", color: "#ec4899" },
  { name: "Дети", color: "#14b8a6" },
  { name: "Связь и интернет", color: "#6366f1" },
  { name: "Прочее", color: "#64748b" },
];

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString();
}

export function cleanLine(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
}

/** Код приглашения семейного бюджета: 8 символов без похожих (0/O, 1/I). */
export function generateInviteCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

export async function generateUniqueInviteCode(client?: PoolClient): Promise<string> {
  const runner = client ?? pool;
  for (let attempt = 0; attempt < 25; attempt++) {
    const code = generateInviteCode();
    const existing = await runner.query("select 1 from families where invite_code = $1", [code]);
    if ((existing.rowCount ?? 0) === 0) {
      return code;
    }
  }
  throw new HttpError(
    500,
    "invite_code_failed",
    "Не удалось создать код приглашения. Попробуйте ещё раз.",
  );
}

export function normalizeInviteCode(raw: unknown): string {
  return typeof raw === "string" ? raw.toUpperCase().replace(/\s+/g, "") : "";
}

export function parseFamilyName(raw: unknown): string {
  const name = cleanLine(raw);
  if (!name) {
    throw new HttpError(400, "invalid_family_name", "Введите название семьи");
  }
  if (name.length > 60) {
    throw new HttpError(
      400,
      "invalid_family_name",
      "Название семьи слишком длинное (максимум 60 символов)",
    );
  }
  return name;
}

export function parseCategoryName(raw: unknown): string {
  const name = cleanLine(raw);
  if (!name) {
    throw new HttpError(400, "invalid_category_name", "Введите название категории");
  }
  if (name.length > 40) {
    throw new HttpError(
      400,
      "invalid_category_name",
      "Название категории — не длиннее 40 символов",
    );
  }
  return name;
}

export function parseTagName(raw: unknown): string {
  const name = cleanLine(raw);
  if (!name) {
    throw new HttpError(400, "invalid_tag_name", "Введите название тега");
  }
  if (name.length > 30) {
    throw new HttpError(
      400,
      "invalid_tag_name",
      "Название тега — не длиннее 30 символов",
    );
  }
  return name;
}

export function parseColor(raw: unknown): string {
  if (typeof raw !== "string" || !COLOR_RE.test(raw.trim())) {
    throw new HttpError(400, "invalid_color", "Некорректный цвет категории");
  }
  return raw.trim().toLowerCase();
}

export function parseAmount(raw: unknown): number {
  let value = NaN;
  if (typeof raw === "number") {
    value = raw;
  } else if (typeof raw === "string") {
    value = Number(raw.replace(/[\s\u00A0]/g, "").replace(",", "."));
  }
  if (!Number.isFinite(value) || value <= 0 || value >= 1_000_000_000) {
    throw new HttpError(
      400,
      "invalid_amount",
      "Введите сумму больше нуля — например, 1250 или 1250,50",
    );
  }
  const rounded = Math.round(value * 100) / 100;
  if (rounded <= 0) {
    throw new HttpError(
      400,
      "invalid_amount",
      "Введите сумму больше нуля — например, 1250 или 1250,50",
    );
  }
  return rounded;
}

export function parseDateOnly(raw: unknown, message = "Укажите дату расхода"): string {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new HttpError(400, "invalid_date", message);
  }
  const [year, month, day] = raw.split("-").map(Number);
  if (year < 2000 || year > 2100) {
    throw new HttpError(400, "invalid_date", message);
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new HttpError(400, "invalid_date", message);
  }
  return raw;
}

export function parseNote(raw: unknown): string {
  if (raw === undefined || raw === null) {
    return "";
  }
  if (typeof raw !== "string") {
    throw new HttpError(400, "invalid_note", "Некорректный комментарий");
  }
  const note = raw.trim();
  if (note.length > 500) {
    throw new HttpError(400, "invalid_note", "Комментарий — не длиннее 500 символов");
  }
  return note;
}

export function parseTagIdList(raw: unknown): string[] {
  if (raw === undefined || raw === null) {
    return [];
  }
  if (!Array.isArray(raw)) {
    throw new HttpError(400, "invalid_tags", "Некорректный список тегов");
  }
  const unique = new Set<string>();
  for (const item of raw) {
    if (!isUuid(item)) {
      throw new HttpError(400, "invalid_tags", "Некорректный тег");
    }
    unique.add(item);
  }
  if (unique.size > 100) {
    throw new HttpError(400, "invalid_tags", "Слишком много тегов у одного расхода");
  }
  return Array.from(unique);
}

export function parseExpenseInput(body: unknown): ValidatedExpenseInput {
  const payload = (body ?? {}) as Record<string, unknown>;

  const amount = parseAmount(payload.amount);
  const spentAt = parseDateOnly(payload.spentAt);
  const note = parseNote(payload.note);

  if (!isUuid(payload.categoryId)) {
    throw new HttpError(400, "invalid_category", "Выберите категорию");
  }
  if (!isUuid(payload.userId)) {
    throw new HttpError(400, "invalid_user", "Выберите, кто потратил");
  }
  const tagIds = parseTagIdList(payload.tagIds);

  return { amount, spentAt, note, categoryId: payload.categoryId, userId: payload.userId, tagIds };
}

/** Проверяет, что категория, участник и теги относятся к этой семье. */
export async function validateExpenseReferences(
  client: PoolClient,
  familyId: string,
  input: { categoryId: string; userId: string; tagIds: string[] },
): Promise<void> {
  const category = await client.query(
    "select 1 from categories where id = $1 and family_id = $2",
    [input.categoryId, familyId],
  );
  if ((category.rowCount ?? 0) === 0) {
    throw new HttpError(
      400,
      "invalid_category",
      "Категория не найдена — обновите страницу и попробуйте снова",
    );
  }

  const member = await client.query(
    "select 1 from members where family_id = $1 and user_id = $2",
    [familyId, input.userId],
  );
  if ((member.rowCount ?? 0) === 0) {
    throw new HttpError(
      400,
      "invalid_user",
      "Участник не найден в семье — обновите страницу и попробуйте снова",
    );
  }

  if (input.tagIds.length > 0) {
    const tags = await client.query<{ id: string }>(
      "select id from tags where family_id = $1 and id = any($2::uuid[])",
      [familyId, input.tagIds],
    );
    if ((tags.rowCount ?? 0) !== input.tagIds.length) {
      throw new HttpError(
        400,
        "invalid_tags",
        "Один из тегов не найден — обновите страницу и попробуйте снова",
      );
    }
  }
}

export function mapExpenseRow(row: ExpenseRow): ExpenseDto {
  return {
    id: row.id,
    amount: Number(row.amount),
    spentAt: row.spent_at,
    note: row.note ?? "",
    categoryId: row.category_id,
    userId: row.user_id,
    spenderName: row.spender_name ?? null,
    tagIds: Array.isArray(row.tag_ids) ? row.tag_ids : [],
    source: row.source === "import" ? "import" : "manual",
    createdAt: toIso(row.created_at),
  };
}

export async function requireMembership(userId: string): Promise<Membership> {
  const result = await pool.query<{ family_id: string; role: FamilyRole }>(
    "select family_id, role from members where user_id = $1",
    [userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError(
      409,
      "no_family",
      "Вы не состоите в семье. Создайте семью или присоединитесь по коду.",
    );
  }
  return { familyId: row.family_id, role: row.role };
}

export async function getFamilyForUser(
  userId: string,
): Promise<{
  family: FamilyDto;
  role: FamilyRole;
  isPremium: boolean;
  expenseCount: number;
  expenseLimit: number | null;
} | null> {
  const result = await pool.query<{
    id: string;
    name: string;
    invite_code: string;
    owner_id: string;
    role: FamilyRole;
  }>(
    `select f.id, f.name, f.invite_code, f.owner_id, m.role
     from members m
     join families f on f.id = m.family_id
     where m.user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const premiumResult = await pool.query(
    `select 1
     from members m
     join premium_users p on p.user_id = m.user_id
     where m.family_id = $1
       and p.is_active
       and (p.expires_at is null or p.expires_at > now())
     limit 1`,
    [row.id],
  );
  const isPremium = (premiumResult.rowCount ?? 0) > 0;
  const countResult = await pool.query<{ count: number }>(
    "select count(*)::int as count from expenses where family_id = $1",
    [row.id],
  );
  const expenseCount = Number(countResult.rows[0]?.count ?? 0);

  return {
    family: {
      id: row.id,
      name: row.name,
      inviteCode: row.invite_code,
      ownerId: row.owner_id,
    },
    role: row.role,
    isPremium,
    expenseCount,
    expenseLimit: isPremium ? null : FREE_CLOUD_EXPENSE_LIMIT,
  };
}

/**
 * Блокирует семью и возвращает, активен ли на ней Премиум и сколько расходов
 * уже сохранено. Используется перед добавлением/импортом расходов.
 */
export async function getFamilyLimitState(
  client: PoolClient,
  familyId: string,
): Promise<FamilyLimitState> {
  await client.query("select id from families where id = $1 for update", [familyId]);
  const premium = await client.query(
    `select 1
     from members m
     join premium_users p on p.user_id = m.user_id
     where m.family_id = $1
       and p.is_active
       and (p.expires_at is null or p.expires_at > now())
     limit 1`,
    [familyId],
  );
  if ((premium.rowCount ?? 0) > 0) {
    return { isPremium: true, count: 0 };
  }
  const countResult = await client.query<{ count: number }>(
    "select count(*)::int as count from expenses where family_id = $1",
    [familyId],
  );
  return {
    isPremium: false,
    count: Number(countResult.rows[0]?.count ?? 0),
  };
}

export function expenseLimitError(): HttpError {
  return new HttpError(
    403,
    "expense_limit_reached",
    `В бесплатной облачной версии можно хранить до ${FREE_CLOUD_EXPENSE_LIMIT} расходов. Для снятия лимита нужен Премиум.`,
  );
}

export async function assertCanAddExpenses(
  client: PoolClient,
  familyId: string,
  adding: number,
): Promise<void> {
  if (adding <= 0) {
    return;
  }
  const state = await getFamilyLimitState(client, familyId);
  if (!state.isPremium && state.count + adding > FREE_CLOUD_EXPENSE_LIMIT) {
    throw expenseLimitError();
  }
}

export async function listMembers(familyId: string): Promise<MemberDto[]> {
  const result = await pool.query<{
    user_id: string;
    role: FamilyRole;
    display_name: string;
    joined_at: Date | string;
  }>(
    `select m.user_id, m.role, u.display_name, m.joined_at
     from members m
     join users u on u.id = m.user_id
     where m.family_id = $1
     order by m.joined_at asc, m.user_id asc`,
    [familyId],
  );
  return result.rows.map((row) => ({
    userId: row.user_id,
    role: row.role,
    displayName: row.display_name,
    joinedAt: toIso(row.joined_at),
  }));
}
