"use client";

import { CheckIcon } from "@/components/icons";
import { CATEGORY_COLORS } from "@/lib/constants";

type ColorPickerProps = {
  value: string;
  onChange: (color: string) => void;
};

function checkColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165 ? "#111111" : "#ffffff";
}

export default function ColorPicker({ value, onChange }: ColorPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Цвет категории">
      {CATEGORY_COLORS.map((color) => {
        const active = color.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={color}
            type="button"
            onClick={() => onChange(color)}
            aria-label={`Цвет ${color}`}
            aria-pressed={active}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${
              active ? "ring-2 ring-foreground/60 ring-offset-2 ring-offset-background" : ""
            }`}
            style={{ backgroundColor: color }}
          >
            {active && (
              <CheckIcon
                className="h-3.5 w-3.5"
                strokeWidth={2.5}
                style={{ color: checkColor(color) }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
