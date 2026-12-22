import type { Category, Expense, Member, Tag } from "@/lib/types";
import { FALLBACK_CATEGORY_COLOR } from "@/lib/constants";
import { daysInMonth, parseISODate } from "@/lib/dates";

export type CategorySlice = {
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
  count: number;
  share: number;
};

export type TagSlice = {
  tagId: string;
  name: string;
  total: number;
  count: number;
  share: number;
};

export type MemberSlice = {
  userId: string | null;
  name: string;
  total: number;
  count: number;
  share: number;
};

export type DayTotal = {
  day: number;
  total: number;
};

export function sumExpenses(expenses: Expense[]): number {
  return Math.round(expenses.reduce((sum, e) => sum + e.amount, 0) * 100) / 100;
}

export function byCategory(expenses: Expense[], categories: Category[]): CategorySlice[] {
  const total = sumExpenses(expenses);
  const map = new Map<string | null, { total: number; count: number }>();

  for (const expense of expenses) {
    const key = expense.categoryId;
    const entry = map.get(key) ?? { total: 0, count: 0 };
    entry.total += expense.amount;
    entry.count += 1;
    map.set(key, entry);
  }

  const categoryById = new Map(categories.map((c) => [c.id, c]));

  return Array.from(map.entries())
    .map(([categoryId, entry]) => {
      const category = categoryId ? categoryById.get(categoryId) : undefined;
      return {
        categoryId,
        name: category?.name ?? "Без категории",
        color: category?.color ?? FALLBACK_CATEGORY_COLOR,
        total: Math.round(entry.total * 100) / 100,
        count: entry.count,
        share: total > 0 ? entry.total / total : 0,
      };
    })
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "ru"));
}

export function byTags(expenses: Expense[], tags: Tag[]): TagSlice[] {
  const total = sumExpenses(expenses);
  const tagById = new Map(tags.map((t) => [t.id, t]));
  const map = new Map<string, { total: number; count: number }>();

  for (const expense of expenses) {
    for (const tagId of new Set(expense.tagIds)) {
      const entry = map.get(tagId) ?? { total: 0, count: 0 };
      entry.total += expense.amount;
      entry.count += 1;
      map.set(tagId, entry);
    }
  }

  return Array.from(map.entries())
    .map(([tagId, entry]) => ({
      tagId,
      name: tagById.get(tagId)?.name ?? "Удалённый тег",
      total: Math.round(entry.total * 100) / 100,
      count: entry.count,
      share: total > 0 ? entry.total / total : 0,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "ru"));
}

export function byMembers(expenses: Expense[], members: Member[]): MemberSlice[] {
  const total = sumExpenses(expenses);
  const memberById = new Map(members.map((m) => [m.userId, m]));
  const map = new Map<string | null, { total: number; count: number; name: string }>();

  for (const expense of expenses) {
    const key = expense.userId;
    const entry = map.get(key) ?? {
      total: 0,
      count: 0,
      name:
        (key ? memberById.get(key)?.displayName : undefined) ??
        expense.spenderName ??
        "Не указан",
    };
    entry.total += expense.amount;
    entry.count += 1;
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([userId, entry]) => ({
      userId,
      name: entry.name,
      total: Math.round(entry.total * 100) / 100,
      count: entry.count,
      share: total > 0 ? entry.total / total : 0,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "ru"));
}

export function dailyTotals(expenses: Expense[], month: Date): DayTotal[] {
  const days = daysInMonth(month);
  const totals = new Array<number>(days).fill(0);

  for (const expense of expenses) {
    const date = parseISODate(expense.spentAt);
    if (date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth()) {
      totals[date.getDate() - 1] += expense.amount;
    }
  }

  return totals.map((total, index) => ({
    day: index + 1,
    total: Math.round(total * 100) / 100,
  }));
}
