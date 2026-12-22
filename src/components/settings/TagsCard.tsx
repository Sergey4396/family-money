"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { PencilIcon, PlusIcon, TagIcon, TrashIcon, XIcon } from "@/components/icons";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { deleteTagRow, insertTag, updateTagRow } from "@/lib/api";
import { MAX_TAG_NAME } from "@/lib/constants";
import { translateError } from "@/lib/errors";
import {
  cardClass,
  errorBoxClass,
  iconButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";
import type { Tag } from "@/lib/types";

export default function TagsCard() {
  const { family, tags, refreshTags } = useFamily();

  const [newName, setNewName] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<Tag | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!family) {
    return null;
  }

  const familyId = family.id;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addBusy) {
      return;
    }
    const name = newName.trim().replace(/\s+/g, " ");
    if (!name) {
      setAddError("Введите название тега");
      return;
    }
    if (name.length > MAX_TAG_NAME) {
      setAddError(`Название тега — не длиннее ${MAX_TAG_NAME} символов`);
      return;
    }
    if (tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase())) {
      setAddError("Тег с таким названием уже есть");
      return;
    }

    setAddBusy(true);
    setAddError(null);
    try {
      await insertTag(familyId, name);
      await refreshTags();
      setNewName("");
    } catch (err) {
      setAddError(translateError(err, "Тег с таким названием уже есть"));
    } finally {
      setAddBusy(false);
    }
  }

  function startEdit(tag: Tag) {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditError(null);
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>, tagId: string) {
    event.preventDefault();
    if (editBusy) {
      return;
    }
    const name = editName.trim().replace(/\s+/g, " ");
    if (!name) {
      setEditError("Введите название тега");
      return;
    }
    if (name.length > MAX_TAG_NAME) {
      setEditError(`Название тега — не длиннее ${MAX_TAG_NAME} символов`);
      return;
    }

    setEditBusy(true);
    setEditError(null);
    try {
      await updateTagRow(tagId, name);
      await refreshTags();
      setEditingId(null);
    } catch (err) {
      setEditError(translateError(err, "Тег с таким названием уже есть"));
    } finally {
      setEditBusy(false);
    }
  }

  async function handleDelete() {
    if (!confirmDelete || deleteBusy) {
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteTagRow(confirmDelete.id);
      await refreshTags();
      setConfirmDelete(null);
    } catch (err) {
      setDeleteError(translateError(err, "Не удалось удалить тег"));
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <section className={`${cardClass} bg-background p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
          <TagIcon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Теги</h2>
          <p className="mt-0.5 text-sm text-foreground/55">
            Сквозные метки для сортировки и аналитики. У одного расхода может быть
            несколько тегов.
          </p>
        </div>
      </div>

      <ul className="mt-5 flex flex-col divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10">
        {tags.map((tag) =>
          editingId === tag.id ? (
            <li key={tag.id} className="px-3.5 py-3 sm:px-4">
              <form
                onSubmit={(event) => void handleSaveEdit(event, tag.id)}
                className="flex flex-col gap-2.5"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    maxLength={MAX_TAG_NAME}
                    aria-label="Название тега"
                    autoFocus
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={editBusy}
                    className={`${primaryButtonClass} shrink-0 px-3.5 py-2`}
                  >
                    {editBusy ? "…" : "Сохранить"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditError(null);
                    }}
                    disabled={editBusy}
                    aria-label="Отменить редактирование"
                    className={`${secondaryButtonClass} shrink-0 px-3 py-2`}
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
                {editError && <p className={errorBoxClass}>{editError}</p>}
              </form>
            </li>
          ) : (
            <li key={tag.id} className="flex items-center gap-2 px-3.5 py-2 sm:px-4">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                <span className="text-foreground/40">#</span>
                {tag.name}
              </span>
              <button
                type="button"
                onClick={() => startEdit(tag)}
                aria-label={`Изменить тег ${tag.name}`}
                title="Изменить"
                className={iconButtonClass}
              >
                <PencilIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDelete(tag);
                }}
                aria-label={`Удалить тег ${tag.name}`}
                title="Удалить"
                className={`${iconButtonClass} hover:bg-red-500/10 hover:text-red-500`}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </li>
          ),
        )}
        {tags.length === 0 && (
          <li className="px-4 py-4 text-sm leading-relaxed text-foreground/50">
            Тегов пока нет. Их можно добавить здесь или прямо в форме расхода.
          </li>
        )}
      </ul>

      <form
        onSubmit={handleAdd}
        className="mt-4 flex flex-col gap-2.5 rounded-xl border border-dashed border-foreground/15 p-3.5"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            maxLength={MAX_TAG_NAME}
            placeholder="Новый тег, например «отпуск»"
            aria-label="Название нового тега"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={addBusy || !newName.trim()}
            className={`${primaryButtonClass} shrink-0 px-3.5 py-2`}
          >
            {!addBusy && <PlusIcon className="h-4 w-4" />}
            {addBusy ? "Добавляем…" : "Добавить"}
          </button>
        </div>
        {addError && <p className={errorBoxClass}>{addError}</p>}
      </form>

      {confirmDelete && (
        <ConfirmDialog
          title={`Удалить тег «${confirmDelete.name}»?`}
          description="Тег исчезнет у всех расходов, где он отмечен. Сами расходы останутся в журнале."
          confirmLabel="Удалить тег"
          busy={deleteBusy}
          error={deleteError}
          onConfirm={() => void handleDelete()}
          onCancel={() => {
            if (!deleteBusy) {
              setConfirmDelete(null);
              setDeleteError(null);
            }
          }}
        />
      )}
    </section>
  );
}
