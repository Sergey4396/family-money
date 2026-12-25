import { randomUUID } from "node:crypto";
import { Router } from "express";
import { currentUser, requireAuth } from "../auth";
import { pool } from "../db";
import {
  isUuid,
  parseCategoryName,
  parseColor,
  requireMembership,
  type CategoryDto,
} from "../helpers";
import { handle, HttpError } from "../http";

const router = Router();
router.use(requireAuth);

async function findCategory(id: string, familyId: string): Promise<CategoryDto | null> {
  if (!isUuid(id)) {
    return null;
  }
  const result = await pool.query<CategoryDto>(
    "select id, name, color from categories where id = $1 and family_id = $2",
    [id, familyId],
  );
  return result.rows[0] ?? null;
}

router.get(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const result = await pool.query<CategoryDto>(
      "select id, name, color from categories where family_id = $1 order by lower(name) asc",
      [membership.familyId],
    );
    res.json(result.rows);
  }),
);

router.post(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const payload = (req.body ?? {}) as Record<string, unknown>;

    const name = parseCategoryName(payload.name);
    const color =
      payload.color === undefined || payload.color === null
        ? "#64748b"
        : parseColor(payload.color);

    try {
      const result = await pool.query<CategoryDto>(
        `insert into categories (id, family_id, name, color)
         values ($1, $2, $3, $4)
         returning id, name, color`,
        [randomUUID(), membership.familyId, name, color],
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        throw new HttpError(409, "category_exists", "Категория с таким названием уже есть");
      }
      throw err;
    }
  }),
);

router.patch(
  "/:id",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const id = String(req.params.id ?? "");
    const existing = await findCategory(id, membership.familyId);
    if (!existing) {
      throw new HttpError(404, "category_not_found", "Категория не найдена — обновите страницу");
    }

    const payload = (req.body ?? {}) as Record<string, unknown>;
    const name = payload.name === undefined ? existing.name : parseCategoryName(payload.name);
    const color = payload.color === undefined ? existing.color : parseColor(payload.color);

    try {
      const result = await pool.query<CategoryDto>(
        `update categories set name = $1, color = $2
         where id = $3 and family_id = $4
         returning id, name, color`,
        [name, color, id, membership.familyId],
      );
      res.json(result.rows[0]);
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        throw new HttpError(409, "category_exists", "Категория с таким названием уже есть");
      }
      throw err;
    }
  }),
);

router.delete(
  "/:id",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const id = String(req.params.id ?? "");
    if (!isUuid(id)) {
      throw new HttpError(404, "category_not_found", "Категория уже удалена");
    }
    const removed = await pool.query(
      "delete from categories where id = $1 and family_id = $2 returning id",
      [id, membership.familyId],
    );
    if ((removed.rowCount ?? 0) === 0) {
      throw new HttpError(404, "category_not_found", "Категория уже удалена");
    }
    res.status(204).end();
  }),
);

export default router;
