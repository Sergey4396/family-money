import { supabase } from "@/lib/supabase";
import type {
  Category,
  Expense,
  ExpenseInput,
  ExpenseSource,
  Family,
  FamilyRole,
  Member,
  Tag,
} from "@/lib/types";

function db() {
  if (!supabase) {
    throw new Error("Подключение к Supabase не настроено: проверьте .env.local");
  }
  return supabase;
}

function assertAffected(data: unknown[] | null, message: string): void {
  if (!data || data.length === 0) {
    throw new Error(message);
  }
}

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

// ---------------------------------------------------------------------------
// Профиль и семья
// ---------------------------------------------------------------------------

export async function ensureProfile(): Promise<string> {
  const { data, error } = await db().rpc("fm_ensure_profile");
  if (error) {
    throw error;
  }
  return typeof data === "string" ? data : "";
}

type FamilyRow = {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
};

type MembershipRow = {
  role: FamilyRole;
  joined_at: string;
  fm_families: FamilyRow | FamilyRow[] | null;
};

export async function loadMembership(
  userId: string,
): Promise<{ family: Family; role: FamilyRole } | null> {
  const { data, error } = await db()
    .from("fm_members")
    .select("role, joined_at, fm_families!inner(id, name, invite_code, owner_id)")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }

  const row = data as unknown as MembershipRow;
  const familyRow = Array.isArray(row.fm_families) ? row.fm_families[0] : row.fm_families;
  if (!familyRow) {
    return null;
  }

  return {
    role: row.role,
    family: {
      id: familyRow.id,
      name: familyRow.name,
      inviteCode: familyRow.invite_code,
      ownerId: familyRow.owner_id,
    },
  };
}

type MemberRow = {
  user_id: string;
  role: FamilyRole;
  joined_at: string;
  fm_profiles: { display_name: string } | Array<{ display_name: string }> | null;
};

export async function fetchMembers(familyId: string): Promise<Member[]> {
  const { data, error } = await db()
    .from("fm_members")
    .select("user_id, role, joined_at, fm_profiles(display_name)")
    .eq("family_id", familyId)
    .order("joined_at", { ascending: true });

  if (error) {
    throw error;
  }

  return ((data ?? []) as unknown as MemberRow[]).map((row) => {
    const profile = Array.isArray(row.fm_profiles) ? row.fm_profiles[0] : row.fm_profiles;
    return {
      userId: row.user_id,
      role: row.role,
      displayName: profile?.display_name || "Участник",
      joinedAt: row.joined_at,
    };
  });
}

export async function createFamily(name: string): Promise<string> {
  const { data, error } = await db().rpc("fm_create_family", { p_name: name });
  if (error) {
    throw error;
  }
  return data as string;
}

export async function joinFamily(code: string): Promise<string> {
  const { data, error } = await db().rpc("fm_join_family", { p_code: code });
  if (error) {
    throw error;
  }
  return data as string;
}

export async function leaveFamily(familyId: string): Promise<void> {
  const { error } = await db().rpc("fm_leave_family", { p_family_id: familyId });
  if (error) {
    throw error;
  }
}

export async function removeMember(familyId: string, userId: string): Promise<void> {
  const { error } = await db().rpc("fm_remove_member", {
    p_family_id: familyId,
    p_user_id: userId,
  });
  if (error) {
    throw error;
  }
}

export async function regenerateInviteCode(familyId: string): Promise<string> {
  const { data, error } = await db().rpc("fm_regenerate_invite_code", {
    p_family_id: familyId,
  });
  if (error) {
    throw error;
  }
  return data as string;
}

export async function renameFamily(familyId: string, name: string): Promise<void> {
  const { data, error } = await db()
    .from("fm_families")
    .update({ name })
    .eq("id", familyId)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Не удалось переименовать семью");
}

export async function updateProfileName(userId: string, name: string): Promise<void> {
  const { data, error } = await db()
    .from("fm_profiles")
    .update({ display_name: name, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .select("user_id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Не удалось сохранить имя");
}

// ---------------------------------------------------------------------------
// Категории
// ---------------------------------------------------------------------------

type CategoryRow = { id: string; name: string; color: string };

export async function fetchCategories(familyId: string): Promise<Category[]> {
  const { data, error } = await db()
    .from("fm_categories")
    .select("id, name, color")
    .eq("family_id", familyId);
  if (error) {
    throw error;
  }
  return sortByName((data ?? []) as CategoryRow[]);
}

export async function insertCategory(
  familyId: string,
  name: string,
  color: string,
): Promise<Category> {
  const { data, error } = await db()
    .from("fm_categories")
    .insert({ family_id: familyId, name, color })
    .select("id, name, color")
    .single();
  if (error) {
    throw error;
  }
  return data as CategoryRow;
}

export async function updateCategoryRow(
  id: string,
  patch: { name?: string; color?: string },
): Promise<void> {
  const { data, error } = await db()
    .from("fm_categories")
    .update(patch)
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Категория не найдена — обновите страницу");
}

export async function deleteCategoryRow(id: string): Promise<void> {
  const { data, error } = await db()
    .from("fm_categories")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Категория уже удалена");
}

// ---------------------------------------------------------------------------
// Теги
// ---------------------------------------------------------------------------

type TagRow = { id: string; name: string };

export async function fetchTags(familyId: string): Promise<Tag[]> {
  const { data, error } = await db()
    .from("fm_tags")
    .select("id, name")
    .eq("family_id", familyId);
  if (error) {
    throw error;
  }
  return sortByName((data ?? []) as TagRow[]);
}

export async function insertTag(familyId: string, name: string): Promise<Tag> {
  const { data, error } = await db()
    .from("fm_tags")
    .insert({ family_id: familyId, name })
    .select("id, name")
    .single();
  if (error) {
    throw error;
  }
  return data as TagRow;
}

export async function updateTagRow(id: string, name: string): Promise<void> {
  const { data, error } = await db()
    .from("fm_tags")
    .update({ name })
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Тег не найден — обновите страницу");
}

export async function deleteTagRow(id: string): Promise<void> {
  const { data, error } = await db()
    .from("fm_tags")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Тег уже удалён");
}

// ---------------------------------------------------------------------------
// Расходы
// ---------------------------------------------------------------------------

type ExpenseRow = {
  id: string;
  amount: number | string;
  spent_at: string;
  note: string | null;
  category_id: string | null;
  user_id: string | null;
  source: ExpenseSource | null;
  created_at: string;
  fm_expense_tags: Array<{ tag_id: string }> | null;
};

// Важно: не встраиваем fm_profiles в fm_expenses через PostgREST — у расходов
// два внешних ключа к профилям (user_id и created_by), и встраивание неоднозначно.
// Имена участников подтягиваем отдельным запросом (RLS сама ограничит видимые профили).
const EXPENSE_SELECT =
  "id, amount, spent_at, note, category_id, user_id, source, created_at, fm_expense_tags(tag_id)";

function mapExpenseRow(row: ExpenseRow, profileNames: Map<string, string>): Expense {
  return {
    id: row.id,
    amount: Number(row.amount),
    spentAt: row.spent_at,
    note: row.note ?? "",
    categoryId: row.category_id,
    userId: row.user_id,
    spenderName: row.user_id ? (profileNames.get(row.user_id) ?? null) : null,
    source: row.source === "import" ? "import" : "manual",
    createdAt: row.created_at,
    tagIds: Array.from(new Set((row.fm_expense_tags ?? []).map((link) => link.tag_id))),
  };
}

export async function fetchExpenses(
  familyId: string,
  fromIso: string,
  toIso: string,
): Promise<Expense[]> {
  const [expensesRes, profilesRes] = await Promise.all([
    db()
      .from("fm_expenses")
      .select(EXPENSE_SELECT)
      .eq("family_id", familyId)
      .gte("spent_at", fromIso)
      .lte("spent_at", toIso)
      .order("spent_at", { ascending: false })
      .order("created_at", { ascending: false }),
    db().from("fm_profiles").select("user_id, display_name"),
  ]);

  if (expensesRes.error) {
    throw expensesRes.error;
  }

  const profileNames = new Map<string, string>();
  if (!profilesRes.error) {
    for (const profile of (profilesRes.data ?? []) as unknown as Array<{
      user_id: string;
      display_name: string;
    }>) {
      profileNames.set(profile.user_id, profile.display_name);
    }
  }

  return ((expensesRes.data ?? []) as unknown as ExpenseRow[])
    .map((row) => mapExpenseRow(row, profileNames))
    .sort(
      (a, b) =>
        b.spentAt.localeCompare(a.spentAt) || b.createdAt.localeCompare(a.createdAt),
    );
}

async function replaceExpenseTags(expenseId: string, tagIds: string[]): Promise<void> {
  const { error: deleteError } = await db()
    .from("fm_expense_tags")
    .delete()
    .eq("expense_id", expenseId);
  if (deleteError) {
    throw deleteError;
  }
  if (tagIds.length === 0) {
    return;
  }
  const { error: insertError } = await db()
    .from("fm_expense_tags")
    .insert(tagIds.map((tagId) => ({ expense_id: expenseId, tag_id: tagId })));
  if (insertError) {
    throw insertError;
  }
}

export async function createExpense(familyId: string, input: ExpenseInput): Promise<string> {
  const { data, error } = await db()
    .from("fm_expenses")
    .insert({
      family_id: familyId,
      category_id: input.categoryId,
      user_id: input.userId,
      amount: input.amount,
      spent_at: input.spentAt,
      note: input.note,
    })
    .select("id")
    .single();
  if (error) {
    throw error;
  }

  const expenseId = (data as { id: string }).id;

  if (input.tagIds.length > 0) {
    const { error: tagError } = await db()
      .from("fm_expense_tags")
      .insert(input.tagIds.map((tagId) => ({ expense_id: expenseId, tag_id: tagId })));
    if (tagError) {
      // Откатываем расход, чтобы не оставить его без тегов.
      await db().from("fm_expenses").delete().eq("id", expenseId);
      throw tagError;
    }
  }

  return expenseId;
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<void> {
  const { data, error } = await db()
    .from("fm_expenses")
    .update({
      category_id: input.categoryId,
      user_id: input.userId,
      amount: input.amount,
      spent_at: input.spentAt,
      note: input.note,
    })
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Расход не найден — возможно, его уже удалили");
  await replaceExpenseTags(id, input.tagIds);
}

export async function deleteExpense(id: string): Promise<void> {
  const { data, error } = await db()
    .from("fm_expenses")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Расход уже удалён");
}

export type ImportExpenseRow = {
  family_id: string;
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
 * (совпадение по family_id + import_key). Возвращает число добавленных.
 */
export async function insertImportedExpenses(rows: ImportExpenseRow[]): Promise<number> {
  const CHUNK = 200;
  let added = 0;

  for (let offset = 0; offset < rows.length; offset += CHUNK) {
    const chunk = rows.slice(offset, offset + CHUNK);
    const { data, error } = await db()
      .from("fm_expenses")
      .upsert(chunk, { onConflict: "family_id,import_key", ignoreDuplicates: true })
      .select("id");
    if (error) {
      throw error;
    }
    added += (data ?? []).length;
  }

  return added;
}
