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

export type DashboardRangeKey = "7d" | "14d" | "28d";

export interface ActivityChartBucket {
  label: string;
  rangeLabel: string;
  inbound: number;
  newLeads: number;
  published: number;
}

const SHORT_DAY = { day: "numeric", month: "short" } as const;

function sumSlice(values: number[], start: number, end: number): number {
  let total = 0;
  for (let i = start; i < end; i += 1) {
    total += values[i] ?? 0;
  }
  return total;
}

/** Groups daily series into 7 daily bars, 7 two-day bars, or 4 weekly bars. */
export function buildActivityBuckets(
  input: {
    days: string[];
    inbound: number[];
    newLeads: number[];
    published: number[];
  },
  range: DashboardRangeKey,
): ActivityChartBucket[] {
  const count = range === "7d" ? 7 : range === "14d" ? 14 : 28;
  const startOffset = Math.max(0, input.days.length - count);
  const days = input.days.slice(startOffset);
  const inbound = input.inbound.slice(startOffset);
  const newLeads = input.newLeads.slice(startOffset);
  const published = input.published.slice(startOffset);

  if (range === "7d") {
    return days.map((day, index) => ({
      label: formatDay(day, SHORT_DAY),
      rangeLabel: formatDay(day, { weekday: "short", ...SHORT_DAY }),
      inbound: inbound[index] ?? 0,
      newLeads: newLeads[index] ?? 0,
      published: published[index] ?? 0,
    }));
  }

  const bucketSize = range === "14d" ? 2 : 7;
  const buckets: ActivityChartBucket[] = [];
  for (let start = 0; start < days.length; start += bucketSize) {
    const end = Math.min(days.length, start + bucketSize);
    const firstDay = days[start];
    const lastDay = days[end - 1];
    const rangeLabel =
      firstDay === lastDay
        ? formatDay(firstDay, SHORT_DAY)
        : `${formatDay(firstDay, SHORT_DAY)} - ${formatDay(lastDay, SHORT_DAY)}`;
    const weekNumber = Math.floor(start / bucketSize) + 1;
    buckets.push({
      label:
        range === "28d"
          ? `Minggu ${weekNumber}`
          : formatDay(lastDay, SHORT_DAY),
      rangeLabel,
      inbound: sumSlice(inbound, start, end),
      newLeads: sumSlice(newLeads, start, end),
      published: sumSlice(published, start, end),
    });
  }
  return buckets;
}

/** Builds a safe CSV string for dashboard activity and funnel summary export. */
export function buildDashboardCsv(input: {
  brandName: string;
  rangeLabel: string;
  days: string[];
  inbound: number[];
  newLeads: number[];
  published: number[];
  approvalsCreated: number[];
  draftsCreated: number[];
  funnel: Array<{ label: string; value: number }>;
}): string {
  const escape = (cell: string | number) => {
    const raw = String(cell);
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const lines: string[] = [
    [escape("Brand"), escape(input.brandName), escape("Periode"), escape(input.rangeLabel)].join(","),
    "",
    [escape("Tanggal (WIB)"), escape("Pesan Masuk"), escape("Calon Klien Baru"), escape("Konten Terbit"), escape("Persetujuan Dibuat"), escape("Draf Dibuat")].join(","),
  ];
  for (let i = 0; i < input.days.length; i += 1) {
    lines.push(
      [
        escape(input.days[i]),
        escape(input.inbound[i] ?? 0),
        escape(input.newLeads[i] ?? 0),
        escape(input.published[i] ?? 0),
        escape(input.approvalsCreated[i] ?? 0),
        escape(input.draftsCreated[i] ?? 0),
      ].join(","),
    );
  }
  lines.push("");
  lines.push([escape("Tahap Funnel"), escape("Jumlah")].join(","));
  for (const row of input.funnel) {
    lines.push([escape(row.label), escape(row.value)].join(","));
  }
  return lines.join("\n");
}
