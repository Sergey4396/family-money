export type FamilyRole = "owner" | "member";

export type Family = {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
};

export type Member = {
  userId: string;
  role: FamilyRole;
  displayName: string;
  joinedAt: string;
};

export type Category = {
  id: string;
  name: string;
  color: string;
};

export type Tag = {
  id: string;
  name: string;
};

export type ExpenseSource = "manual" | "import";

export type Expense = {
  id: string;
  amount: number;
  /** Дата расхода в формате YYYY-MM-DD. */
  spentAt: string;
  note: string;
  categoryId: string | null;
  /** Кто потратил (участник семьи). */
  userId: string | null;
  /** Имя того, кто потратил, на момент загрузки (нужно и для бывших участников). */
  spenderName: string | null;
  tagIds: string[];
  source: ExpenseSource;
  createdAt: string;
};

export type ExpenseInput = {
  amount: number;
  spentAt: string;
  note: string;
  categoryId: string | null;
  userId: string;
  tagIds: string[];
};
