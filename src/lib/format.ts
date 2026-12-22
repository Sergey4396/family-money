const moneyWholeFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const moneyFractionFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? moneyWholeFormatter.format(rounded)
    : moneyFractionFormatter.format(rounded);
}

/** Сумма без знака рубля — для полей ввода. */
export function formatAmountInput(value: number): string {
  return String(Math.round(value * 100) / 100).replace(".", ",");
}

export function pluralRu(count: number, one: string, few: string, many: string): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }
  return many;
}

export function formatCount(count: number, one: string, few: string, many: string): string {
  return `${new Intl.NumberFormat("ru-RU").format(count)} ${pluralRu(count, one, few, many)}`;
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "?";
  }
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Разбирает сумму из поля ввода: «1 250», «1250,50», «1250.5».
 * Возвращает null, если ввод некорректен или сумма не положительная.
 */
export function parseAmountInput(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00A0]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value >= 1_000_000_000) {
    return null;
  }
  return Math.round(value * 100) / 100;
}
