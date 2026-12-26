"use client";

import AppearanceCard from "@/components/settings/AppearanceCard";
import CategoriesCard from "@/components/settings/CategoriesCard";
import FamilyCard from "@/components/settings/FamilyCard";
import LegalCard from "@/components/settings/LegalCard";
import ProfileCard from "@/components/settings/ProfileCard";
import TagsCard from "@/components/settings/TagsCard";

export default function SettingsView() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Настройки</h1>
        <p className="mt-1 text-sm text-foreground/55">
          Семья, категории, теги и профиль — всё в одном месте.
        </p>
      </div>

      <FamilyCard />

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <CategoriesCard />
        <TagsCard />
      </div>

      <ProfileCard />

      <AppearanceCard />

      <LegalCard />
    </div>
  );
}
