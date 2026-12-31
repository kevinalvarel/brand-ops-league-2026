const DAY_MS = 86_400_000;

/** `count` calendar days ending on `today` (YYYY-MM-DD), oldest first. */
export function lastDays(today: string, count: number): string[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) =>
    new Date(end - (count - 1 - index) * DAY_MS).toISOString().slice(0, 10),
  );
}

/** One value per day, zero where the query returned no row. */
export function fillDays(
  days: string[],
  rows: Array<{ day: string; total: number }>,
): number[] {
  const byDay = new Map(rows.map((row) => [row.day, Number(row.total)]));
  return days.map((day) => byDay.get(day) ?? 0);
}

/** Formats a YYYY-MM-DD day in Indonesian without shifting it across time zones. */
export function formatDay(
  day: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat("id-ID", {
    ...options,
    timeZone: "UTC",
  }).format(Date.parse(`${day}T00:00:00Z`));
}
