const MONTHS_NOMINATIVE = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

const MONTHS_PREPOSITIONAL = [
  "январе",
  "феврале",
  "марте",
  "апреле",
  "мае",
  "июне",
  "июле",
  "августе",
  "сентябре",
  "октябре",
  "ноябре",
  "декабре",
];

export function startOfMonth(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function shiftMonth(month: Date, delta: number): Date {
  return new Date(month.getFullYear(), month.getMonth() + delta, 1);
}

export function daysInMonth(month: Date): number {
  return new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
}

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function monthRange(month: Date): { start: string; end: string } {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  return {
    start: toISODate(new Date(year, monthIndex, 1)),
    end: toISODate(new Date(year, monthIndex + 1, 0)),
  };
}

export function monthTitle(month: Date): string {
  return `${MONTHS_NOMINATIVE[month.getMonth()]} ${month.getFullYear()}`;
}

export function monthPrepositional(month: Date): string {
  return MONTHS_PREPOSITIONAL[month.getMonth()];
}

/** Название месяца в нижнем регистре: «декабрь». */
export function monthName(month: Date): string {
  return MONTHS_NOMINATIVE[month.getMonth()].toLowerCase();
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isFutureMonth(month: Date, now: Date = new Date()): boolean {
  return (
    month.getFullYear() > now.getFullYear() ||
    (month.getFullYear() === now.getFullYear() && month.getMonth() > now.getMonth())
  );
}

/** Дата по умолчанию для нового расхода при просмотре конкретного месяца. */
export function defaultSpentDate(month: Date, now: Date = new Date()): string {
  if (isSameMonth(month, now)) {
    return toISODate(now);
  }
  const day = Math.min(now.getDate(), daysInMonth(month));
  return toISODate(new Date(month.getFullYear(), month.getMonth(), day));
}

/** «Сегодня, 23 декабря» / «Вчера, 22 декабря» / «20 декабря, суббота». */
export function formatDayHeading(iso: string, now: Date = new Date()): string {
  const date = parseISODate(iso);
  const base = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
  }).format(date);
  const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "long" }).format(date);

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameDay(date, now)) {
    return `Сегодня, ${base}`;
  }
  if (isSameDay(date, yesterday)) {
    return `Вчера, ${base}`;
  }
  return `${base}, ${weekday}`;
}

/** Короткая дата для превью импорта: «23.12.2026». */
export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parseISODate(iso));
}
