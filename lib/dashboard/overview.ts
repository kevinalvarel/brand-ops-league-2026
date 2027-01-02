import "server-only";

import { and, eq, gte, sql, type AnyColumn } from "drizzle-orm";
import { io } from "next/cache";

import { getDb } from "@/db";
import {
  approvalRequests,
  campaigns,
  contentDrafts,
  leads,
  messages,
  publishJobs,
} from "@/db/schema";
import { fillDays, lastDays } from "@/lib/dashboard/series";

const DAY_COUNT = 28;

export interface DashboardOverview {
  today: string;
  days: string[];
  inbound: number[];
  newLeads: number[];
  published: number[];
  approvalsCreated: number[];
  draftsCreated: number[];
  activeCampaigns: number;
}

// Calendar day in WIB, so a message at 23:30 WIB counts for that day.
const wibDay = (column: AnyColumn) =>
  sql<string>`to_char(${column} at time zone 'Asia/Jakarta', 'YYYY-MM-DD')`;
const total = sql<number>`count(*)::int`;
const recent = (column: AnyColumn) =>
  gte(column, sql`now() - interval '29 days'`);

/** Daily activity for the dashboard charts. Read-only, so it is not traced. */
export async function getDashboardOverview(
  brandId: string,
): Promise<DashboardOverview> {
  const db = getDb();
  const [
    inboundRows,
    leadRows,
    publishedRows,
    approvalRows,
    draftRows,
    [active],
  ] = await Promise.all([
    db
      .select({ day: wibDay(messages.createdAt), total })
      .from(messages)
      .where(
        and(
          eq(messages.brandId, brandId),
          eq(messages.direction, "inbound"),
          recent(messages.createdAt),
        ),
      )
      .groupBy(sql`1`),
    db
      .select({ day: wibDay(leads.createdAt), total })
      .from(leads)
      .where(and(eq(leads.brandId, brandId), recent(leads.createdAt)))
      .groupBy(sql`1`),
    db
      .select({ day: wibDay(publishJobs.updatedAt), total })
      .from(publishJobs)
      .where(
        and(
          eq(publishJobs.brandId, brandId),
          eq(publishJobs.status, "published"),
          recent(publishJobs.updatedAt),
        ),
      )
      .groupBy(sql`1`),
    db
      .select({ day: wibDay(approvalRequests.createdAt), total })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.brandId, brandId),
          recent(approvalRequests.createdAt),
        ),
      )
      .groupBy(sql`1`),
    db
      .select({ day: wibDay(contentDrafts.createdAt), total })
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.brandId, brandId),
          recent(contentDrafts.createdAt),
        ),
      )
      .groupBy(sql`1`),
    db
      .select({ total })
      .from(campaigns)
      .where(
        and(eq(campaigns.brandId, brandId), eq(campaigns.status, "active")),
      ),
  ]);

  // Reading the clock is only allowed per request under Cache Components.
  await io();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const days = lastDays(today, DAY_COUNT);

  return {
    today,
    days,
    inbound: fillDays(days, inboundRows),
    newLeads: fillDays(days, leadRows),
    published: fillDays(days, publishedRows),
    approvalsCreated: fillDays(days, approvalRows),
    draftsCreated: fillDays(days, draftRows),
    activeCampaigns: active?.total ?? 0,
  };
}
