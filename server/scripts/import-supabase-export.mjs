#!/usr/bin/env node
// Перенос данных «Семейного бюджета» из выгрузки Supabase в PostgreSQL на Timeweb.
//
// Использование:
//   DATABASE_URL=postgresql://... DATABASE_SSL=disable \
//     node scripts/import-supabase-export.mjs <export.json> <новый-пароль-владельца>
//
// Скрипт рассчитан на пустую (новую) базу: перед импортом таблицы очищаются.
// Все UUID (пользователи, семьи, расходы, категории, теги) сохраняются как есть,
// чтобы ссылки между записями не менялись. Владельцу (authUser) задаётся новый
// пароль; для остальных участников создаются технические записи без входа.

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import bcrypt from "bcryptjs";

const { Pool } = pg;

const [, , exportPath, ownerPassword] = process.argv;
if (!exportPath || !ownerPassword) {
  console.error("Использование: node scripts/import-supabase-export.mjs <export.json> <пароль-владельца>");
  process.exit(1);
}
if (ownerPassword.length < 6) {
  console.error("Пароль должен быть не короче 6 символов.");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Не задан DATABASE_URL.");
  process.exit(1);
}

const data = JSON.parse(readFileSync(exportPath, "utf8"));
const authUser = data.authUser;
if (!authUser?.id || !authUser?.email) {
  console.error("В выгрузке нет authUser (id и email обязательны).");
  process.exit(1);
}

const profiles = Array.isArray(data.profiles) ? data.profiles : [];
const families = Array.isArray(data.families) ? data.families : [];
const members = Array.isArray(data.members) ? data.members : [];
const categories = Array.isArray(data.categories) ? data.categories : [];
const tags = Array.isArray(data.tags) ? data.tags : [];
const expenses = Array.isArray(data.expenses) ? data.expenses : [];
const expenseTags = Array.isArray(data.expense_tags) ? data.expense_tags : [];

// --- Собираем всех пользователей, на которых ссылаются данные ---
const users = new Map();
function ensureUser(id) {
  if (!id) return;
  if (!users.has(id)) {
    users.set(id, {
      id,
      displayName: "Участник",
      createdAt: null,
      updatedAt: null,
    });
  }
  return users.get(id);
}

for (const profile of profiles) {
  const user = ensureUser(profile.user_id);
  if (user) {
    user.displayName = (profile.display_name || "Участник").trim() || "Участник";
    user.createdAt = profile.created_at || null;
    user.updatedAt = profile.updated_at || null;
  }
}
for (const family of families) ensureUser(family.owner_id);
for (const member of members) ensureUser(member.user_id);
for (const expense of expenses) {
  ensureUser(expense.user_id);
  ensureUser(expense.created_by);
}

const own = ensureUser(authUser.id);
own.isOwner = true;
own.email = String(authUser.email).trim().toLowerCase();
const metadataName =
  authUser.user_metadata && typeof authUser.user_metadata.display_name === "string"
    ? authUser.user_metadata.display_name.trim()
    : "";
if (metadataName && own.displayName === "Участник") {
  own.displayName = metadataName;
}

const ownerHash = bcrypt.hashSync(ownerPassword, 10);
for (const user of users.values()) {
  if (user.id === authUser.id) {
    user.email = String(authUser.email).trim().toLowerCase();
    user.passwordHash = ownerHash;
  } else {
    user.email = `${user.id}@member.family-money.local`;
    user.passwordHash = bcrypt.hashSync(randomBytes(24).toString("hex"), 10);
  }
  user.displayName = user.displayName.slice(0, 60) || "Участник";
}

const userIds = new Set(users.keys());
const expenseIds = new Set(expenses.map((e) => e.id));
const tagIds = new Set(tags.map((t) => t.id));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl:
    (process.env.DATABASE_SSL || "disable").toLowerCase() === "disable"
      ? undefined
      : { rejectUnauthorized: false },
  max: 5,
});

const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(
    "truncate table sessions, expense_tags, expenses, tags, categories, members, families, users cascade",
  );

  for (const user of users.values()) {
    await client.query(
      `insert into users (id, email, password_hash, display_name, created_at, updated_at)
       values ($1, $2, $3, $4, coalesce($5::timestamptz, now()), coalesce($6::timestamptz, now()))`,
      [user.id, user.email, user.passwordHash, user.displayName, user.createdAt, user.updatedAt],
    );
  }

  for (const family of families) {
    await client.query(
      `insert into families (id, name, owner_id, invite_code, created_at)
       values ($1, $2, $3, $4, coalesce($5::timestamptz, now()))`,
      [family.id, family.name, family.owner_id, family.invite_code, family.created_at],
    );
  }

  for (const member of members) {
    await client.query(
      `insert into members (family_id, user_id, role, joined_at)
       values ($1, $2, $3, coalesce($4::timestamptz, now()))`,
      [member.family_id, member.user_id, member.role === "owner" ? "owner" : "member", member.joined_at],
    );
  }

  for (const category of categories) {
    await client.query(
      `insert into categories (id, family_id, name, color, created_at)
       values ($1, $2, $3, $4, coalesce($5::timestamptz, now()))`,
      [category.id, category.family_id, category.name, category.color || "#64748b", category.created_at],
    );
  }

  for (const tag of tags) {
    await client.query(
      `insert into tags (id, family_id, name, created_at)
       values ($1, $2, $3, coalesce($4::timestamptz, now()))`,
      [tag.id, tag.family_id, tag.name, tag.created_at],
    );
  }

  let expenseCount = 0;
  for (const expense of expenses) {
    const createdBy = expense.created_by && userIds.has(expense.created_by) ? expense.created_by : null;
    const userId = expense.user_id && userIds.has(expense.user_id) ? expense.user_id : null;
    await client.query(
      `insert into expenses
         (id, family_id, category_id, user_id, amount, spent_at, note, source,
          import_key, created_by, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
               coalesce($11::timestamptz, now()), coalesce($12::timestamptz, now()))`,
      [
        expense.id,
        expense.family_id,
        expense.category_id || null,
        userId,
        expense.amount,
        expense.spent_at,
        expense.note ?? "",
        expense.source === "import" ? "import" : "manual",
        expense.import_key || null,
        createdBy,
        expense.created_at,
        expense.updated_at,
      ],
    );
    expenseCount++;
  }

  let linkCount = 0;
  for (const link of expenseTags) {
    if (!expenseIds.has(link.expense_id) || !tagIds.has(link.tag_id)) continue;
    await client.query(
      "insert into expense_tags (expense_id, tag_id) values ($1, $2) on conflict do nothing",
      [link.expense_id, link.tag_id],
    );
    linkCount++;
  }

  await client.query("COMMIT");

  const total = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  console.log(
    JSON.stringify(
      {
        ok: true,
        users: users.size,
        families: families.length,
        members: members.length,
        categories: categories.length,
        tags: tags.length,
        expenses: expenseCount,
        expenseTags: linkCount,
        expensesTotal: Math.round(total * 100) / 100,
        ownerEmail: own.email,
      },
      null,
      2,
    ),
  );
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  throw err;
} finally {
  client.release();
  await pool.end();
}
