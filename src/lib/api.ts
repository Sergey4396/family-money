import { apiRequest } from "@/lib/apiClient";
import type {
  Category,
  Expense,
  ExpenseInput,
  Family,
  FamilyRole,
  Member,
  Tag,
} from "@/lib/types";

// Все запросы идут в собственный API «Семейного бюджета» (Node + PostgreSQL на Timeweb).
// Семья и права определяются на сервере по токену сессии, поэтому familyId в
// большинстве методов оставлен в сигнатурах только для совместимости вызовов.

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

// ---------------------------------------------------------------------------
// Профиль и семья
// ---------------------------------------------------------------------------

export async function updateProfileName(name: string): Promise<void> {
  await apiRequest("/api/auth/profile", {
    method: "PATCH",
    body: { displayName: name },
  });
}

export async function deleteAccount(): Promise<void> {
  await apiRequest("/api/auth/account", { method: "DELETE" });
}

export async function loadMembership(): Promise<{
  family: Family;
  role: FamilyRole;
  isPremium: boolean;
  expenseCount: number;
  expenseLimit: number | null;
} | null> {
  return apiRequest("/api/family");
}

export async function fetchMembers(): Promise<Member[]> {
  return apiRequest("/api/family/members");
}

export async function createFamily(name: string): Promise<string> {
  const result = await apiRequest<{ familyId: string }>("/api/family", {
    method: "POST",
    body: { name },
  });
  return result.familyId;
}

export async function joinFamily(code: string): Promise<string> {
  const result = await apiRequest<{ familyId: string }>("/api/family/join", {
    method: "POST",
    body: { code },
  });
  return result.familyId;
}

export async function leaveFamily(): Promise<void> {
  await apiRequest("/api/family/leave", { method: "POST" });
}

export async function removeMember(userId: string): Promise<void> {
  await apiRequest(`/api/family/members/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export async function regenerateInviteCode(): Promise<string> {
  const result = await apiRequest<{ inviteCode: string }>(
    "/api/family/regenerate-code",
    { method: "POST" },
  );
  return result.inviteCode;
}

export async function renameFamily(name: string): Promise<void> {
  await apiRequest("/api/family", { method: "PATCH", body: { name } });
}

// ---------------------------------------------------------------------------
// Категории
// ---------------------------------------------------------------------------

export async function fetchCategories(): Promise<Category[]> {
  const rows = await apiRequest<Category[]>("/api/categories");
  return sortByName(rows);
}

export async function insertCategory(name: string, color: string): Promise<Category> {
  return apiRequest<Category>("/api/categories", {
    method: "POST",
    body: { name, color },
  });
}

export async function updateCategoryRow(
  id: string,
  patch: { name?: string; color?: string },
): Promise<void> {
  await apiRequest(`/api/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
  });
}

export async function deleteCategoryRow(id: string): Promise<void> {
  await apiRequest(`/api/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Теги
// ---------------------------------------------------------------------------

export async function fetchTags(): Promise<Tag[]> {
  const rows = await apiRequest<Tag[]>("/api/tags");
  return sortByName(rows);
}

export async function insertTag(name: string): Promise<Tag> {
  return apiRequest<Tag>("/api/tags", { method: "POST", body: { name } });
}

export async function updateTagRow(id: string, name: string): Promise<void> {
  await apiRequest(`/api/tags/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { name },
  });
}

export async function deleteTagRow(id: string): Promise<void> {
  await apiRequest(`/api/tags/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Расходы
// ---------------------------------------------------------------------------

export async function fetchExpenses(fromIso: string, toIso: string): Promise<Expense[]> {
  const params = new URLSearchParams({ from: fromIso, to: toIso });
  return apiRequest<Expense[]>(`/api/expenses?${params.toString()}`);
}

export async function createExpense(input: ExpenseInput): Promise<string> {
  const result = await apiRequest<{ id: string }>("/api/expenses", {
    method: "POST",
    body: input,
  });
  return result.id;
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<void> {
  await apiRequest(`/api/expenses/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: input,
  });
}

export async function deleteExpense(id: string): Promise<void> {
  await apiRequest(`/api/expenses/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export type ImportExpenseRow = {
  family_id?: string;
  category_id: string | null;
  user_id: string;
  amount: number;
  spent_at: string;
  note: string;
  source: "import";
  import_key: string;
};

/**
 * Вставляет импортированные расходы пачками, пропуская уже загруженные
 * (совпадение по family + import_key). Возвращает число добавленных.
 */
export async function insertImportedExpenses(rows: ImportExpenseRow[]): Promise<number> {
  const result = await apiRequest<{ added: number }>("/api/expenses/import", {
    method: "POST",
    body: { rows },
  });
  return result.added;
}
