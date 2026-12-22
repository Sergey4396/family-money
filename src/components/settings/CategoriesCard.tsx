"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { FolderIcon, PencilIcon, PlusIcon, TrashIcon, XIcon } from "@/components/icons";
import ColorPicker from "@/components/ui/ColorPicker";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { deleteCategoryRow, insertCategory, updateCategoryRow } from "@/lib/api";
import { CATEGORY_COLORS, MAX_CATEGORY_NAME } from "@/lib/constants";
import { translateError } from "@/lib/errors";
import {
  cardClass,
  errorBoxClass,
  iconButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";
import type { Category } from "@/lib/types";

export default function CategoriesCard() {
  const { family, categories, refreshCategories } = useFamily();

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(() => CATEGORY_COLORS[0]);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(CATEGORY_COLORS[0]);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<Category | null>(null);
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
      setAddError("Введите название категории");
      return;
    }
    if (name.length > MAX_CATEGORY_NAME) {
      setAddError(`Название категории — не длиннее ${MAX_CATEGORY_NAME} символов`);
      return;
    }
    if (categories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
      setAddError("Категория с таким названием уже есть");
      return;
    }

    setAddBusy(true);
    setAddError(null);
    try {
      await insertCategory(familyId, name, newColor);
      await refreshCategories();
      setNewName("");
      const index = CATEGORY_COLORS.indexOf(newColor);
      setNewColor(CATEGORY_COLORS[(index + 1) % CATEGORY_COLORS.length]);
    } catch (err) {
      setAddError(translateError(err, "Категория с таким названием уже есть"));
    } finally {
      setAddBusy(false);
    }
  }

  function startEdit(category: Category) {
    setEditingId(category.id);
    setEditName(category.name);
    setEditColor(category.color);
    setEditError(null);
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>, categoryId: string) {
    event.preventDefault();
    if (editBusy) {
      return;
    }
    const name = editName.trim().replace(/\s+/g, " ");
    if (!name) {
      setEditError("Введите название категории");
      return;
    }
    if (name.length > MAX_CATEGORY_NAME) {
      setEditError(`Название категории — не длиннее ${MAX_CATEGORY_NAME} символов`);
      return;
    }

    setEditBusy(true);
    setEditError(null);
    try {
      await updateCategoryRow(categoryId, { name, color: editColor });
      await refreshCategories();
      setEditingId(null);
    } catch (err) {
      setEditError(translateError(err, "Категория с таким названием уже есть"));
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
      await deleteCategoryRow(confirmDelete.id);
      await refreshCategories();
      setConfirmDelete(null);
    } catch (err) {
      setDeleteError(translateError(err, "Не удалось удалить категорию"));
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <section className={`${cardClass} bg-background p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
          <FolderIcon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Категории</h2>
          <p className="mt-0.5 text-sm text-foreground/55">
            На что тратятся деньги. Категории общие для всей семьи.
          </p>
        </div>
      </div>

      <ul className="mt-5 flex flex-col divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10">
        {categories.map((category) =>
          editingId === category.id ? (
            <li key={category.id} className="px-3.5 py-3 sm:px-4">
              <form
                onSubmit={(event) => void handleSaveEdit(event, category.id)}
                className="flex flex-col gap-2.5"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    maxLength={MAX_CATEGORY_NAME}
                    aria-label="Название категории"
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
                <ColorPicker value={editColor} onChange={setEditColor} />
                {editError && <p className={errorBoxClass}>{editError}</p>}
              </form>
            </li>
          ) : (
            <li key={category.id} className="flex items-center gap-2 px-3.5 py-2 sm:px-4">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: category.color }}
              />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {category.name}
              </span>
              <button
                type="button"
                onClick={() => startEdit(category)}
                aria-label={`Изменить категорию ${category.name}`}
                title="Изменить"
                className={iconButtonClass}
              >
                <PencilIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDelete(category);
                }}
                aria-label={`Удалить категорию ${category.name}`}
                title="Удалить"
                className={`${iconButtonClass} hover:bg-red-500/10 hover:text-red-500`}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </li>
          ),
        )}
        {categories.length === 0 && (
          <li className="px-4 py-4 text-sm text-foreground/50">
            Категорий пока нет — добавьте первую ниже.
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
            maxLength={MAX_CATEGORY_NAME}
            placeholder="Новая категория"
            aria-label="Название новой категории"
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
        <ColorPicker value={newColor} onChange={setNewColor} />
        {addError && <p className={errorBoxClass}>{addError}</p>}
      </form>

      {confirmDelete && (
        <ConfirmDialog
          title={`Удалить категорию «${confirmDelete.name}»?`}
          description="Расходы этой категории останутся в журнале, но получат пометку «Без категории». Название и цвет категории исчезнут."
          confirmLabel="Удалить категорию"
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
