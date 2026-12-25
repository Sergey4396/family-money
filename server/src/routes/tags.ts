import { randomUUID } from "node:crypto";
import { Router } from "express";
import { currentUser, requireAuth } from "../auth";
import { pool } from "../db";
import { isUuid, parseTagName, requireMembership, type TagDto } from "../helpers";
import { handle, HttpError } from "../http";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const result = await pool.query<TagDto>(
      "select id, name from tags where family_id = $1 order by lower(name) asc",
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
    const name = parseTagName(payload.name);

    try {
      const result = await pool.query<TagDto>(
        `insert into tags (id, family_id, name)
         values ($1, $2, $3)
         returning id, name`,
        [randomUUID(), membership.familyId, name],
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        throw new HttpError(409, "tag_exists", "Тег с таким названием уже есть");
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
    if (!isUuid(id)) {
      throw new HttpError(404, "tag_not_found", "Тег не найден — обновите страницу");
    }
    const payload = (req.body ?? {}) as Record<string, unknown>;
    const name = parseTagName(payload.name);

    try {
      const result = await pool.query<TagDto>(
        `update tags set name = $1
         where id = $2 and family_id = $3
         returning id, name`,
        [name, id, membership.familyId],
      );
      if ((result.rowCount ?? 0) === 0) {
        throw new HttpError(404, "tag_not_found", "Тег не найден — обновите страницу");
      }
      res.json(result.rows[0]);
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        throw new HttpError(409, "tag_exists", "Тег с таким названием уже есть");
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
      throw new HttpError(404, "tag_not_found", "Тег уже удалён");
    }
    const removed = await pool.query(
      "delete from tags where id = $1 and family_id = $2 returning id",
      [id, membership.familyId],
    );
    if ((removed.rowCount ?? 0) === 0) {
      throw new HttpError(404, "tag_not_found", "Тег уже удалён");
    }
    res.status(204).end();
  }),
);

export default router;
