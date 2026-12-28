"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/AuthProvider";
import * as api from "@/lib/api";
import { isApiConfigured } from "@/lib/apiClient";
import { MAX_TAG_NAME } from "@/lib/constants";
import { translateError } from "@/lib/errors";
import type { Category, Family, FamilyRole, Member, Tag } from "@/lib/types";

type FamilyContextValue = {
  /** Идёт первичная загрузка семьи и справочников. */
  loading: boolean;
  /** Ошибка загрузки (показывается, пока семья не загружена). */
  error: string | null;
  family: Family | null;
  role: FamilyRole | null;
  members: Member[];
  categories: Category[];
  tags: Tag[];
  familyPremium: boolean;
  expenseCount: number;
  expenseLimit: number | null;
  refreshFamily: () => Promise<void>;
  refreshMembers: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  refreshTags: () => Promise<void>;
  addTag: (name: string) => Promise<Tag>;
};

const FamilyContext = createContext<FamilyContextValue | null>(null);

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [role, setRole] = useState<FamilyRole | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [familyPremium, setFamilyPremium] = useState(false);
  const [expenseCount, setExpenseCount] = useState(0);
  const [expenseLimit, setExpenseLimit] = useState<number | null>(null);

  const requestRef = useRef(0);
  const familyIdRef = useRef<string | null>(null);

  const applyFamily = useCallback((nextFamily: Family | null, nextRole: FamilyRole | null) => {
    familyIdRef.current = nextFamily?.id ?? null;
    setFamily(nextFamily);
    setRole(nextRole);
  }, []);

  const loadAll = useCallback(async () => {
    const seq = ++requestRef.current;

    // Даём эффекту возможность отмениться, если пользователь успел выйти
    // или переключиться, прежде чем запускать загрузку.
    await Promise.resolve();
    if (seq !== requestRef.current) {
      return;
    }

    if (!isApiConfigured) {
      setLoading(false);
      setError("Подключение к API не настроено: проверьте NEXT_PUBLIC_API_URL.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const membership = await api.loadMembership();

      if (seq !== requestRef.current) {
        return;
      }

      if (!membership) {
        applyFamily(null, null);
        setMembers([]);
        setCategories([]);
        setTags([]);
        setFamilyPremium(false);
        setExpenseCount(0);
        setExpenseLimit(null);
        setLoading(false);
        return;
      }

      const [membersData, categoriesData, tagsData] = await Promise.all([
        api.fetchMembers(),
        api.fetchCategories(),
        api.fetchTags(),
      ]);

      if (seq !== requestRef.current) {
        return;
      }

      applyFamily(membership.family, membership.role);
      setFamilyPremium(membership.isPremium);
      setExpenseCount(membership.expenseCount);
      setExpenseLimit(membership.expenseLimit);
      setMembers(membersData);
      setCategories(categoriesData);
      setTags(tagsData);
      setLoading(false);
    } catch (err) {
      if (seq !== requestRef.current) {
        return;
      }
      setError(translateError(err, "Не удалось загрузить данные семьи. Попробуйте ещё раз."));
      setLoading(false);
    }
  }, [applyFamily]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    let cancelled = false;

    if (!userId) {
      requestRef.current++;
      familyIdRef.current = null;
      async function reset() {
        await Promise.resolve();
        if (cancelled) {
          return;
        }
        setFamily(null);
        setRole(null);
        setMembers([]);
        setCategories([]);
        setTags([]);
        setFamilyPremium(false);
        setExpenseCount(0);
        setExpenseLimit(null);
        setError(null);
        setLoading(false);
      }
      void reset();
      return () => {
        cancelled = true;
      };
    }

    async function start() {
      await Promise.resolve();
      if (!cancelled) {
        await loadAll();
      }
    }
    void start();

    return () => {
      cancelled = true;
    };
  }, [authLoading, userId, loadAll]);

  const refreshFamily = useCallback(async () => {
    if (userId) {
      await loadAll();
    }
  }, [userId, loadAll]);

  const refreshMembers = useCallback(async () => {
    const familyId = familyIdRef.current;
    if (!familyId) {
      return;
    }
    const data = await api.fetchMembers();
    if (familyIdRef.current === familyId) {
      setMembers(data);
    }
  }, []);

  const refreshCategories = useCallback(async () => {
    const familyId = familyIdRef.current;
    if (!familyId) {
      return;
    }
    const data = await api.fetchCategories();
    if (familyIdRef.current === familyId) {
      setCategories(data);
    }
  }, []);

  const refreshTags = useCallback(async () => {
    const familyId = familyIdRef.current;
    if (!familyId) {
      return;
    }
    const data = await api.fetchTags();
    if (familyIdRef.current === familyId) {
      setTags(data);
    }
  }, []);

  const addTag = useCallback(
    async (rawName: string): Promise<Tag> => {
      const familyId = familyIdRef.current;
      if (!familyId) {
        throw new Error("Семья не выбрана");
      }

      const name = rawName.trim().replace(/\s+/g, " ");
      if (!name) {
        throw new Error("Введите название тега");
      }
      if (name.length > MAX_TAG_NAME) {
        throw new Error(`Название тега — не длиннее ${MAX_TAG_NAME} символов`);
      }

      const existing = tags.find(
        (tag) => tag.name.toLowerCase() === name.toLowerCase(),
      );
      if (existing) {
        return existing;
      }

      try {
        const created = await api.insertTag(name);
        setTags((prev) => api.sortByName([...prev.filter((tag) => tag.id !== created.id), created]));
        return created;
      } catch (err) {
        // Тег мог быть только что создан в другом окне — пробуем найти его.
        try {
          const fresh = await api.fetchTags();
          const found = fresh.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
          if (found) {
            if (familyIdRef.current === familyId) {
              setTags(fresh);
            }
            return found;
          }
        } catch {
          // Ниже пробросим исходную ошибку.
        }
        throw err;
      }
    },
    [tags],
  );

  const value = useMemo<FamilyContextValue>(
    () => ({
      loading,
      error,
      family,
      role,
      members,
      categories,
      tags,
      familyPremium,
      expenseCount,
      expenseLimit,
      refreshFamily,
      refreshMembers,
      refreshCategories,
      refreshTags,
      addTag,
    }),
    [
      loading,
      error,
      family,
      role,
      members,
      categories,
      tags,
      familyPremium,
      expenseCount,
      expenseLimit,
      refreshFamily,
      refreshMembers,
      refreshCategories,
      refreshTags,
      addTag,
    ],
  );

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

export function useFamily(): FamilyContextValue {
  const context = useContext(FamilyContext);
  if (!context) {
    throw new Error("useFamily must be used inside <FamilyProvider>");
  }
  return context;
}
