import { randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import type { PoolClient } from "pg";
import { currentUser, requireAuth } from "../auth";
import { pool, withTransaction } from "../db";
import {
  assertCanAddExpenses,
  FREE_CLOUD_EXPENSE_LIMIT,
  expenseLimitError,
  getFamilyLimitState,
  isUuid,
  mapExpenseRow,
  parseAmount,
  parseDateOnly,
  parseExpenseInput,
  parseNote,
  requireMembership,
  validateExpenseReferences,
  type ExpenseRow,
  type ValidatedExpenseInput,
} from "../helpers";
import { handle, HttpError } from "../http";

const router = Router();
router.use(requireAuth);

async function insertExpenseTags(
  client: PoolClient,
  expenseId: string,
  tagIds: string[],
): Promise<void> {
  for (const tagId of tagIds) {
    await client.query(
      "insert into expense_tags (expense_id, tag_id) values ($1, $2)",
      [expenseId, tagId],
    );
  }
}

function queryString(req: Request, name: string): unknown {
  const value = req.query[name];
  return Array.isArray(value) ? value[0] : value;
}

router.get(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const from = parseDateOnly(queryString(req, "from"), "Укажите начало периода");
    const to = parseDateOnly(queryString(req, "to"), "Укажите конец периода");
    if (from > to) {
      throw new HttpError(400, "invalid_period", "Некорректный период");
    }

    const result = await pool.query<ExpenseRow>(
      `select e.id,
              e.amount,
              to_char(e.spent_at, 'YYYY-MM-DD') as spent_at,
              e.note,
              e.category_id,
              e.user_id,
              u.display_name as spender_name,
              e.source,
              e.created_at,
              coalesce(
                array_agg(et.tag_id::text) filter (where et.tag_id is not null),
                '{}'
              ) as tag_ids
       from expenses e
       left join users u on u.id = e.user_id
       left join expense_tags et on et.expense_id = e.id
       where e.family_id = $1
         and e.spent_at >= $2::date
         and e.spent_at <= $3::date
       group by e.id, u.display_name
       order by e.spent_at desc, e.created_at desc`,
      [membership.familyId, from, to],
    );

    res.json(result.rows.map(mapExpenseRow));
  }),
);

router.post(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const input = parseExpenseInput(req.body);
    const id = randomUUID();

    await withTransaction(async (client) => {
      await assertCanAddExpenses(client, membership.familyId, 1);
      await validateExpenseReferences(client, membership.familyId, input);
      await client.query(
        `insert into expenses
           (id, family_id, category_id, user_id, amount, spent_at, note, source, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, 'manual', $8)`,
        [
          id,
          membership.familyId,
          input.categoryId,
          input.userId,
          input.amount,
          input.spentAt,
          input.note,
          user.id,
        ],
      );
      await insertExpenseTags(client, id, input.tagIds);
    });

    res.status(201).json({ id });
  }),
);

type ImportRowInput = {
  categoryId: string;
  userId: string;
  amount: number;
  spentAt: string;
  note: string;
  importKey: string;
};

function parseImportRows(body: unknown): ImportRowInput[] {
  const payload = (body ?? {}) as Record<string, unknown>;
  const rawRows = payload.rows;
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new HttpError(400, "empty_import", "Нет строк для импорта");
  }
  if (rawRows.length > 5000) {
    throw new HttpError(
      400,
      "too_many_rows",
      "Слишком много строк за один импорт — максимум 5000",
    );
  }

  return rawRows.map((raw, index) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    try {
      if (!isUuid(row.category_id)) {
        throw new HttpError(400, "invalid_category", "Выберите категорию");
      }
      if (!isUuid(row.user_id)) {
        throw new HttpError(400, "invalid_user", "Выберите, кто потратил");
      }
      const importKey =
        typeof row.import_key === "string" ? row.import_key.trim() : "";
      if (!importKey || importKey.length > 300) {
        throw new HttpError(400, "invalid_import_key", "Некорректный ключ импорта");
      }
      return {
        categoryId: row.category_id,
        userId: row.user_id,
        amount: parseAmount(row.amount),
        spentAt: parseDateOnly(row.spent_at, "Некорректная дата в строке импорта"),
        note: parseNote(row.note),
        importKey,
      };
    } catch (err) {
      if (err instanceof HttpError) {
        throw new HttpError(err.status, err.code, `Строка ${index + 1}: ${err.message}`);
      }
      throw err;
    }
  });
}

// Импорт выписок: строки вставляются пачкой, дубликаты по (family_id, import_key)
// пропускаются. Возвращает число реально добавленных расходов.
router.post(
  "/import",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const rows = parseImportRows(req.body);

    const categoryIds = Array.from(new Set(rows.map((row) => row.categoryId)));
    const userIds = Array.from(new Set(rows.map((row) => row.userId)));

    const added = await withTransaction(async (client) => {
      const categories = await client.query<{ id: string }>(
        "select id from categories where family_id = $1 and id = any($2::uuid[])",
        [membership.familyId, categoryIds],
      );
      if ((categories.rowCount ?? 0) !== categoryIds.length) {
        throw new HttpError(
          400,
          "invalid_category",
          "Категория не найдена — обновите страницу и попробуйте снова",
        );
      }

      const members = await client.query<{ user_id: string }>(
        "select user_id from members where family_id = $1 and user_id = any($2::uuid[])",
        [membership.familyId, userIds],
      );
      if ((members.rowCount ?? 0) !== userIds.length) {
        throw new HttpError(
          400,
          "invalid_user",
          "Участник не найден в семье — обновите страницу и попробуйте снова",
        );
      }

      // Учитываем лимит бесплатного облака только для реально новых строк.
      const limitState = await getFamilyLimitState(client, membership.familyId);
      if (!limitState.isPremium) {
        const importKeys = Array.from(new Set(rows.map((row) => row.importKey)));
        const existing = await client.query<{ import_key: string }>(
          `select import_key
           from expenses
           where family_id = $1 and import_key = any($2::text[])`,
          [membership.familyId, importKeys],
        );
        const existingKeys = new Set(existing.rows.map((row) => row.import_key));
        const newRows = importKeys.filter((key) => !existingKeys.has(key)).length;
        if (limitState.count + newRows > FREE_CLOUD_EXPENSE_LIMIT) {
          throw expenseLimitError();
        }
      }

      let count = 0;
      for (const row of rows) {
        const inserted = await client.query(
          `insert into expenses
             (id, family_id, category_id, user_id, amount, spent_at, note,
              source, import_key, created_by)
           values ($1, $2, $3, $4, $5, $6, $7, 'import', $8, $9)
           on conflict (family_id, import_key) do nothing
           returning id`,
          [
            randomUUID(),
            membership.familyId,
            row.categoryId,
            row.userId,
            row.amount,
            row.spentAt,
            row.note,
            row.importKey,
            user.id,
          ],
        );
        count += inserted.rowCount ?? 0;
      }
      return count;
    });

    res.json({ added });
  }),
);

router.patch(
  "/:id",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const id = String(req.params.id ?? "");
    if (!isUuid(id)) {
      throw new HttpError(404, "expense_not_found", "Расход не найден — возможно, его уже удалили");
    }
    const input: ValidatedExpenseInput = parseExpenseInput(req.body);

    await withTransaction(async (client) => {
      const existing = await client.query(
        "select id from expenses where id = $1 and family_id = $2",
        [id, membership.familyId],
      );
      if ((existing.rowCount ?? 0) === 0) {
        throw new HttpError(
          404,
          "expense_not_found",
          "Расход не найден — возможно, его уже удалили",
        );
      }

      await validateExpenseReferences(client, membership.familyId, input);
      await client.query(
        `update expenses
         set category_id = $1, user_id = $2, amount = $3, spent_at = $4,
             note = $5, updated_at = now()
         where id = $6 and family_id = $7`,
        [
          input.categoryId,
          input.userId,
          input.amount,
          input.spentAt,
          input.note,
          id,
          membership.familyId,
        ],
      );
      await client.query("delete from expense_tags where expense_id = $1", [id]);
      await insertExpenseTags(client, id, input.tagIds);
    });

    res.json({ id });
  }),
);

router.delete(
  "/:id",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const id = String(req.params.id ?? "");
    if (!isUuid(id)) {
      throw new HttpError(404, "expense_not_found", "Расход уже удалён");
    }
    const removed = await pool.query(
      "delete from expenses where id = $1 and family_id = $2 returning id",
      [id, membership.familyId],
    );
    if ((removed.rowCount ?? 0) === 0) {
      throw new HttpError(404, "expense_not_found", "Расход уже удалён");
    }
    res.status(204).end();
  }),
);

export default router;
