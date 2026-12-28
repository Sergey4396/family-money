"use client";

import { useEffect } from "react";
import Modal from "@/components/ui/Modal";
import { useFamily } from "@/components/FamilyProvider";
import { CheckIcon } from "@/components/icons";
import { primaryButtonClass } from "@/lib/styles";
import { trackEvent } from "@/lib/tracker";

type PremiumOfferDialogProps = {
  limitReached?: boolean;
  onClose: () => void;
};

export default function PremiumOfferDialog({
  limitReached = false,
  onClose,
}: PremiumOfferDialogProps) {
  const { familyPremium, expenseCount, expenseLimit } = useFamily();
  const limit = expenseLimit ?? 200;

  useEffect(() => {
    trackEvent("premium_offer_viewed", {
      screen: "premium_dialog",
      properties: { limit_reached: limitReached },
    });
  }, [limitReached]);

  return (
    <Modal
      title={limitReached ? "Лимит бесплатного облака" : "Премиум для семьи"}
      subtitle={
        limitReached
          ? "Бесплатное облако вмещает до 200 расходов"
          : "Безлимитное облако для всей семьи"
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-sm font-bold text-amber-700 dark:text-amber-300">
            VIP
          </span>
          <p className="text-sm leading-relaxed text-foreground/65">
            {limitReached
              ? `В бесплатной облачной версии можно хранить до ${limit} расходов. Локальный режим на устройстве остаётся без ограничений.`
              : "Безлимитное облачное хранилище расходов для всей семьи."}
          </p>
        </div>

        {!limitReached && !familyPremium && (
          <p className="text-xs text-foreground/50">
            Сейчас в облаке: {expenseCount} из {limit} расходов.
          </p>
        )}

        <ul className="flex flex-col gap-3 rounded-xl border border-foreground/10 bg-foreground/[0.02] p-4">
          <li className="flex items-start gap-3 text-sm">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <span className="block font-medium">Безлимитное облако</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-foreground/55">
                Журнал расходов семьи без лимита в 200 записей
              </span>
            </span>
          </li>
          <li className="flex items-start gap-3 text-sm">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <span className="block font-medium">Для всей семьи</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-foreground/55">
                Премиум действует на всех участников семьи
              </span>
            </span>
          </li>
        </ul>

        <p className="text-center text-xs leading-relaxed text-foreground/45">
          {familyPremium
            ? "У вашей семьи уже активен Премиум."
            : "Оформление Премиума появится в следующих обновлениях."}
        </p>

        <button type="button" onClick={onClose} className={`${primaryButtonClass} w-full`}>
          Понятно
        </button>
      </div>
    </Modal>
  );
}
