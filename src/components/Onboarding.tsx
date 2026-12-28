"use client";

import { useState, type FormEvent } from "react";
import Brand from "@/components/Brand";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import { HomeIcon, LogOutIcon, TrashIcon, UsersIcon } from "@/components/icons";
import ThemeToggle from "@/components/ThemeToggle";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { createFamily, deleteAccount, joinFamily } from "@/lib/api";
import { ApiError } from "@/lib/apiClient";
import { MAX_FAMILY_NAME } from "@/lib/constants";
import { translateError } from "@/lib/errors";
import { trackEvent } from "@/lib/tracker";
import {
  cardClass,
  dangerButtonClass,
  errorBoxClass,
  inputClass,
  primaryButtonClass,
} from "@/lib/styles";

export default function Onboarding() {
  const { user, displayName, signOut } = useAuth();
  const { refreshFamily } = useFamily();

  const [familyName, setFamilyName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);

    const name = familyName.trim();
    if (!name) {
      setCreateError("Введите название семьи");
      return;
    }
    if (name.length > MAX_FAMILY_NAME) {
      setCreateError(`Название — не длиннее ${MAX_FAMILY_NAME} символов`);
      return;
    }

    setBusy("create");
    trackEvent("family_create_started", { screen: "onboarding" });
    try {
      await createFamily(name);
      await refreshFamily();
    } catch (err) {
      trackEvent("family_create_failed", {
        screen: "onboarding",
        properties: { code: err instanceof ApiError ? err.code : "unknown" },
      });
      setCreateError(translateError(err, "Не удалось создать семью"));
      setBusy(null);
    }
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinError(null);

    if (!code.trim()) {
      setJoinError("Введите код приглашения");
      return;
    }

    setBusy("join");
    trackEvent("family_join_started", { screen: "onboarding" });
    try {
      await joinFamily(code);
      await refreshFamily();
    } catch (err) {
      trackEvent("family_join_failed", {
        screen: "onboarding",
        properties: { code: err instanceof ApiError ? err.code : "unknown" },
      });
      setJoinError(translateError(err, "Не удалось присоединиться к семье"));
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
        <Brand />
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-foreground/60 transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            <LogOutIcon className="h-4 w-4" />
            Выйти
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center px-4 py-6 sm:px-6 sm:py-10">
        <div className="mx-auto w-full max-w-3xl">
          <div className="text-center">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Здравствуйте, {displayName}!
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-foreground/60">
              Один аккаунт — одна семья. Создайте свою семью или присоединитесь к уже
              существующей по коду приглашения.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <form
              onSubmit={handleCreate}
              className={`${cardClass} flex flex-col bg-background p-5 sm:p-6`}
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
                <HomeIcon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight">Создать семью</h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground/60">
                Вы станете организатором: сможете приглашать участников и менять код
                приглашения.
              </p>

              <label className="mt-5 flex flex-col gap-1.5 text-sm font-medium">
                Название семьи
                <input
                  type="text"
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  required
                  maxLength={MAX_FAMILY_NAME}
                  placeholder="Например, Семья Ивановых"
                  className={inputClass}
                />
              </label>

              {createError && (
                <p role="alert" className={`${errorBoxClass} mt-3`}>
                  {createError}
                </p>
              )}

              <div className="mt-auto pt-5">
                <button
                  type="submit"
                  disabled={busy !== null}
                  className={`${primaryButtonClass} w-full`}
                >
                  {busy === "create" ? "Создаём…" : "Создать семью"}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleJoin}
              className={`${cardClass} flex flex-col bg-background p-5 sm:p-6`}
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/5 text-foreground/80">
                <UsersIcon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight">
                Присоединиться
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground/60">
                Введите код приглашения из 8 символов — его можно посмотреть в настройках
                семьи у любого участника.
              </p>

              <label className="mt-5 flex flex-col gap-1.5 text-sm font-medium">
                Код приглашения
                <input
                  type="text"
                  value={code}
                  onChange={(event) =>
                    setCode(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 8),
                    )
                  }
                  required
                  maxLength={8}
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="ABCD2345"
                  className={`${inputClass} text-center font-mono text-base uppercase tracking-[0.3em] placeholder:tracking-[0.3em] placeholder:text-foreground/25`}
                />
              </label>

              {joinError && (
                <p role="alert" className={`${errorBoxClass} mt-3`}>
                  {joinError}
                </p>
              )}

              <div className="mt-auto pt-5">
                <button
                  type="submit"
                  disabled={busy !== null}
                  className={`${primaryButtonClass} w-full`}
                >
                  {busy === "join" ? "Присоединяемся…" : "Присоединиться"}
                </button>
              </div>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-foreground/45">
            Вы вошли как {user?.email}
          </p>
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
              className={`${dangerButtonClass} px-3.5 py-2 text-xs`}
            >
              <TrashIcon className="h-4 w-4" />
              Удалить аккаунт
            </button>
          </div>
        </div>
      </main>

      {deleteOpen && (
        <ConfirmDialog
          title="Удалить аккаунт?"
          description="Аккаунт, email и имя будут удалены без возможности восстановления. Вы ещё не состоите в семье, поэтому другие данные не затрагиваются."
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
    </div>
  );
}
