"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import { LogOutIcon, TrashIcon, UserIcon } from "@/components/icons";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { deleteAccount, updateProfileName } from "@/lib/api";
import { translateError } from "@/lib/errors";
import {
  cardClass,
  dangerButtonClass,
  errorBoxClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  successBoxClass,
} from "@/lib/styles";

export default function ProfileCard() {
  const { user, signOut, refreshUser } = useAuth();
  const { members, refreshMembers, role } = useFamily();

  const myMember = members.find((member) => member.userId === user?.id);
  const currentName = myMember?.displayName ?? user?.email ?? "";

  const [name, setName] = useState(currentName);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(
    null,
  );

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const otherMembers = members.filter((member) => member.userId !== user?.id);
  let deleteDescription =
    "Аккаунт, email и имя будут удалены без возможности восстановления. Вы потеряете доступ к бюджету семьи, а расходы, которые вы добавляли, останутся в журнале семьи.";
  if (role === "owner" && otherMembers.length === 0) {
    deleteDescription =
      "Вы единственный участник семьи. Вместе с аккаунтом будут удалены семья, все расходы, категории и теги. Это действие нельзя отменить.";
  } else if (role === "owner") {
    deleteDescription = `Вы организатор семьи. Организатором станет ${otherMembers[0]?.displayName ?? "следующий участник"}. Аккаунт, email и имя будут удалены без возможности восстановления, а расходы останутся в семье.`;
  }

  async function handleDeleteAccount() {
    if (deleteBusy) {
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      setDeleteOpen(false);
      setDeleteBusy(false);
      await signOut();
    } catch (err) {
      setDeleteError(translateError(err, "Не удалось удалить аккаунт"));
      setDeleteBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 1 || clean.length > 60) {
      setMessage({ tone: "error", text: "Имя должно быть от 1 до 60 символов" });
      return;
    }
    if (!user) {
      setMessage({ tone: "error", text: "Нужно войти в аккаунт" });
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      await updateProfileName(clean);
      await refreshMembers();
      await refreshUser();
      setName(clean);
      setMessage({ tone: "ok", text: "Имя сохранено" });
    } catch (err) {
      setMessage({ tone: "error", text: translateError(err, "Не удалось сохранить имя") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${cardClass} bg-background p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
          <UserIcon className="h-5 w-5" />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">Профиль</h2>
            {user?.isPremium && (
              <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                VIP · Премиум
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-foreground/55">
            Имя видят остальные участники семьи, email — только вы
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Ваше имя
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              required
              className={inputClass}
            />
            <button
              type="submit"
              disabled={busy || name.trim() === currentName}
              className={`${primaryButtonClass} shrink-0`}
            >
              {busy ? "Сохраняем…" : "Сохранить"}
            </button>
          </div>
        </label>

        {message && (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={message.tone === "error" ? errorBoxClass : successBoxClass}
          >
            {message.text}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-foreground/10 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
              Email для входа
            </p>
            <p className="mt-0.5 truncate text-sm text-foreground/75">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}
          >
            <LogOutIcon className="h-4 w-4" />
            Выйти из аккаунта
          </button>
        </div>
      </form>

      <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/[0.04] p-4">
        <p className="text-sm font-medium text-red-600 dark:text-red-400">
          Удаление аккаунта
        </p>
        <p className="mt-1 text-xs leading-relaxed text-foreground/55">
          Email, имя и сессии будут удалены без возможности восстановления. Если вы
          единственный участник семьи, вместе с аккаунтом удалятся все расходы,
          категории и теги.
        </p>
        <button
          type="button"
          onClick={() => {
            setDeleteError(null);
            setDeleteOpen(true);
          }}
          className={`${dangerButtonClass} mt-3 px-3.5 py-2 text-xs`}
        >
          <TrashIcon className="h-4 w-4" />
          Удалить аккаунт
        </button>
      </div>

      {deleteOpen && (
        <ConfirmDialog
          title="Удалить аккаунт?"
          description={deleteDescription}
          confirmLabel="Удалить аккаунт"
          busy={deleteBusy}
          error={deleteError}
          onCancel={() => {
            if (!deleteBusy) {
              setDeleteOpen(false);
              setDeleteError(null);
            }
          }}
          onConfirm={() => void handleDeleteAccount()}
        />
      )}
    </section>
  );
}
