"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import Modal from "@/components/ui/Modal";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import { PlusIcon, TrashIcon } from "@/components/icons";
import { createExpense, deleteExpense, updateExpense } from "@/lib/api";
import { ApiError } from "@/lib/apiClient";
import PremiumOfferDialog from "@/components/PremiumOfferDialog";
import { trackEvent } from "@/lib/tracker";
import { MAX_NOTE_LENGTH, MAX_TAG_NAME } from "@/lib/constants";
import { translateError } from "@/lib/errors";
import { formatAmountInput, parseAmountInput } from "@/lib/format";
import {
  dangerButtonClass,
  dangerSolidButtonClass,
  errorBoxClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  selectClass,
} from "@/lib/styles";
import type { Expense } from "@/lib/types";

const LAST_CATEGORY_KEY = "family-money:last-category";

type ExpenseFormDialogProps = {
  /** null — создание нового расхода. */
  expense: Expense | null;
  /** Дата по умолчанию для нового расхода (YYYY-MM-DD). */
  defaultDate: string;
  onClose: () => void;
  /** Вызывается после сохранения или удаления; аргумент — дата расхода. */
  onSaved: (spentAt: string) => void;
};

export default function ExpenseFormDialog({
  expense,
  defaultDate,
  onClose,
  onSaved,
}: ExpenseFormDialogProps) {
  const { user } = useAuth();
  const { family, members, categories, tags, addTag, refreshFamily } = useFamily();

  const isEdit = expense !== null;
  const currentUserId = user?.id ?? members[0]?.userId ?? "";

  const [amountText, setAmountText] = useState(expense ? formatAmountInput(expense.amount) : "");
  const [spentAt, setSpentAt] = useState(expense ? expense.spentAt : defaultDate);
  const [categoryId, setCategoryId] = useState<string | null>(
    expense ? expense.categoryId : null,
  );
  const [tagIds, setTagIds] = useState<string[]>(() => {
    if (!expense) {
      return [];
    }
    return expense.tagIds.filter((id) => tags.some((tag) => tag.id === id));
  });
  const [note, setNote] = useState(expense?.note ?? "");
  const [userId, setUserId] = useState<string>(() => {
    if (expense?.userId && members.some((member) => member.userId === expense.userId)) {
      return expense.userId;
    }
    return currentUserId;
  });
  const [newTag, setNewTag] = useState("");
  const [tagBusy, setTagBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [premiumOpen, setPremiumOpen] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    const mode = expense ? "edit" : "new";
    trackEvent("expense_form_opened", {
      screen: "expense_form",
      properties: { mode, source: "manual" },
    });
    return () => {
      if (!completedRef.current) {
        trackEvent("expense_form_closed_without_save", {
          screen: "expense_form",
          properties: { mode, source: "manual" },
        });
      }
    };
  }, [expense]);

  // Для нового расхода подставляем категорию, которой пользователь пользовался
  // в прошлый раз (хранится локально в браузере).
  useEffect(() => {
    if (expense || categoryId || !family) {
      return;
    }
    let cancelled = false;
    const familyId = family.id;

    async function applyLastCategory() {
      await Promise.resolve();
      if (cancelled) {
        return;
      }
      try {
        const saved = window.localStorage.getItem(`${LAST_CATEGORY_KEY}:${familyId}`);
        if (saved && categories.some((category) => category.id === saved)) {
          setCategoryId(saved);
        }
      } catch {
        // localStorage может быть недоступен — не страшно
      }
    }

    void applyLastCategory();
    return () => {
      cancelled = true;
    };
  }, [expense, categoryId, family, categories]);

  function toggleTag(tagId: string) {
    setTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  }

  async function handleAddTag() {
    const name = newTag.trim().replace(/\s+/g, " ");
    if (!name || tagBusy) {
      return;
    }
    setError(null);

    const existing = tags.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      setTagIds((prev) => (prev.includes(existing.id) ? prev : [...prev, existing.id]));
      setNewTag("");
      return;
    }
    if (name.length > MAX_TAG_NAME) {
      setError(`Название тега — не длиннее ${MAX_TAG_NAME} символов`);
      return;
    }

    setTagBusy(true);
    try {
      const created = await addTag(name);
      setTagIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setNewTag("");
    } catch (err) {
      setError(translateError(err, "Не удалось создать тег"));
    } finally {
      setTagBusy(false);
    }
  }

  function handleNewTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void handleAddTag();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmDelete) {
      return;
    }

    setError(null);

    if (!family) {
      return;
    }
    if (!user) {
      setError("Нужно войти в аккаунт");
      return;
    }

    const amount = parseAmountInput(amountText);
    if (amount === null) {
      trackEvent("expense_validation_error", { properties: { field: "amount" } });
      setError("Введите сумму больше нуля — например, 1250 или 1250,50");
      return;
    }
    if (!spentAt) {
      trackEvent("expense_validation_error", { properties: { field: "date" } });
      setError("Укажите дату расхода");
      return;
    }
    if (categories.length === 0) {
      setError("Сначала добавьте хотя бы одну категорию в настройках");
      return;
    }
    if (!categoryId || !categories.some((category) => category.id === categoryId)) {
      trackEvent("expense_validation_error", { properties: { field: "category" } });
      setError("Выберите категорию");
      return;
    }
    if (!userId) {
      trackEvent("expense_validation_error", { properties: { field: "member" } });
      setError("Выберите, кто потратил");
      return;
    }

    const input = {
      amount,
      spentAt,
      note: note.trim().slice(0, MAX_NOTE_LENGTH),
      categoryId,
      userId,
      tagIds,
    };

    setSaving(true);
    try {
      if (expense) {
        await updateExpense(expense.id, input);
      } else {
        await createExpense(input);
      }
      try {
        window.localStorage.setItem(`${LAST_CATEGORY_KEY}:${family.id}`, categoryId);
      } catch {
        // localStorage может быть недоступен — не страшно
      }
      trackEvent(expense ? "expense_updated" : "expense_added", {
        screen: "expense_form",
        properties: { source: "manual" },
      });
      completedRef.current = true;
      void refreshFamily();
      onSaved(spentAt);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "expense_limit_reached") {
        trackEvent("expense_limit_reached", { screen: "expense_form" });
        setError(null);
        setPremiumOpen(true);
        return;
      }
      setError(translateError(err, "Не удалось сохранить расход"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!expense || saving) {
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await deleteExpense(expense.id);
      trackEvent("expense_deleted", { screen: "expense_form" });
      completedRef.current = true;
      void refreshFamily();
      onSaved(expense.spentAt);
      onClose();
    } catch (err) {
      setError(translateError(err, "Не удалось удалить расход"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    <Modal
      title={isEdit ? "Редактировать расход" : "Новый расход"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div>
          <label
            htmlFor="expense-amount"
            className="text-xs font-medium uppercase tracking-wider text-foreground/45"
          >
            Сумма
          </label>
          <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-foreground/15 px-4 py-2.5 transition-colors focus-within:border-foreground/50 focus-within:ring-2 focus-within:ring-foreground/10">
            <input
              id="expense-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
              placeholder="0"
              required
              className="w-full min-w-0 bg-transparent text-3xl font-semibold tracking-tight outline-none placeholder:text-foreground/20"
            />
            <span className="text-2xl font-medium text-foreground/35">₽</span>
          </div>
        </div>

        <div className={members.length > 1 ? "grid grid-cols-2 gap-3" : ""}>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Дата
            <input
              type="date"
              value={spentAt}
              onChange={(event) => setSpentAt(event.target.value)}
              required
              className={inputClass}
            />
          </label>

          {members.length > 1 && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Кто потратил
              <select
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                className={selectClass}
              >
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName}
                    {member.userId === currentUserId ? " (вы)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Категория
          </span>
          {categories.length === 0 ? (
            <p className="mt-2 rounded-lg border border-foreground/10 px-3 py-2 text-sm text-foreground/60">
              Категорий пока нет.{" "}
              <Link href="/settings/" className="underline underline-offset-2 hover:text-foreground">
                Добавьте первую в настройках
              </Link>
              .
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {categories.map((category) => {
                const active = categoryId === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategoryId(category.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                      active
                        ? "font-medium"
                        : "border-foreground/15 text-foreground/70 hover:bg-foreground/5 hover:text-foreground"
                    }`}
                    style={
                      active
                        ? {
                            borderColor: category.color,
                            backgroundColor: `${category.color}1f`,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    {category.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-foreground/45">
            Теги{" "}
            <span className="normal-case tracking-normal text-foreground/35">
              — необязательно
            </span>
          </span>

          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const active = tagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(tag.id)}
                    className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                      active
                        ? "border-foreground bg-foreground font-medium text-background"
                        : "border-foreground/15 text-foreground/70 hover:bg-foreground/5 hover:text-foreground"
                    }`}
                  >
                    #{tag.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newTag}
              onChange={(event) => setNewTag(event.target.value)}
              onKeyDown={handleNewTagKeyDown}
              maxLength={MAX_TAG_NAME}
              placeholder="Новый тег, например «отпуск»"
              aria-label="Новый тег"
              className={`${inputClass} flex-1`}
            />
            <button
              type="button"
              onClick={() => void handleAddTag()}
              disabled={!newTag.trim() || tagBusy}
              aria-label="Добавить тег"
              className={`${secondaryButtonClass} shrink-0 px-3.5 py-2`}
            >
              <PlusIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Тег</span>
            </button>
          </div>
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Комментарий
          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={MAX_NOTE_LENGTH}
            placeholder="Например, продукты в «Пятёрочке»"
            className={inputClass}
          />
        </label>

        {error && (
          <p role="alert" className={errorBoxClass}>
            {error}
          </p>
        )}

        {confirmDelete && expense ? (
          <div className="rounded-xl border border-red-500/25 bg-red-500/[0.06] p-3">
            <p className="text-sm font-medium">Удалить этот расход?</p>
            <p className="mt-0.5 text-xs text-foreground/55">Действие нельзя отменить.</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={saving}
                className={`${dangerSolidButtonClass} flex-1 py-2`}
              >
                {saving ? "Удаляем…" : "Да, удалить"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={saving}
                className={`${secondaryButtonClass} flex-1 py-2`}
              >
                Отмена
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {isEdit && expense && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setConfirmDelete(true);
                }}
                disabled={saving}
                aria-label="Удалить расход"
                title="Удалить расход"
                className={`${dangerButtonClass} px-3`}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className={`${secondaryButtonClass} ml-auto`}
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={saving || categories.length === 0}
              className={primaryButtonClass}
            >
              {saving ? "Сохраняем…" : isEdit ? "Сохранить" : "Добавить расход"}
            </button>
          </div>
        )}
      </form>
    </Modal>
    {premiumOpen && (
      <PremiumOfferDialog limitReached onClose={() => setPremiumOpen(false)} />
    )}
    </>
  );
}
