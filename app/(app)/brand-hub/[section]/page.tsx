import { asc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BrandHubConsistencyView } from "@/components/features/brand-hub/brand-hub-consistency-view";
import { BrandHubFactsView } from "@/components/features/brand-hub/brand-hub-facts-view";
import { BrandHubNav } from "@/components/features/brand-hub/brand-hub-nav";
import { BrandHubProfileView } from "@/components/features/brand-hub/brand-hub-profile-view";
import { BrandRulesView } from "@/components/features/brand-hub/brand-rules-view";
import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { brandFacts, draftFactLinks } from "@/db/schema";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import type { BrandFactRecord } from "@/lib/brand-hub/consistency";
import { listCorrections, listRules } from "@/lib/rules/corrections";

function BrandHubSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-6 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}

async function BrandHubSectionContent({
  section,
  justOnboarded,
}: {
  section: string;
  justOnboarded: boolean;
}) {
  if (
    section !== "profile" &&
    section !== "facts" &&
    section !== "consistency" &&
    section !== "rules"
  ) {
    notFound();
  }

  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Brand Hub Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk mengisi
              onboarding dan melihat profil perusahaan di Brand Hub.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/brand-hub/profile" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const db = getDb();
  const [factRows, linkCounts] = await Promise.all([
    db
      .select({
        id: brandFacts.id,
        category: brandFacts.category,
        key: brandFacts.key,
        value: brandFacts.value,
        sourceUrl: brandFacts.sourceUrl,
        version: brandFacts.version,
        updatedAt: brandFacts.updatedAt,
      })
      .from(brandFacts)
      .where(eq(brandFacts.brandId, activeBrand.id))
      .orderBy(asc(brandFacts.category), asc(brandFacts.key)),
    db
      .select({
        factId: draftFactLinks.factId,
        draftCount: sql<number>`count(distinct ${draftFactLinks.draftId})::int`,
      })
      .from(draftFactLinks)
      .where(eq(draftFactLinks.brandId, activeBrand.id))
      .groupBy(draftFactLinks.factId),
  ]);

  const countMap = new Map(
    linkCounts.map((row) => [row.factId, Number(row.draftCount)])
  );

  const facts: BrandFactRecord[] = factRows.map((row) => ({
    id: row.id,
    category: row.category,
    key: row.key,
    value: row.value,
    sourceUrl: row.sourceUrl,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    linkedDraftCount: countMap.get(row.id) ?? 0,
  }));

  const [rules, corrections] =
    section === "rules"
      ? await Promise.all([
          listRules(activeBrand.id),
          listCorrections(activeBrand.id),
        ])
      : [[], []];

  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-6 px-4 py-5 sm:px-6 lg:px-7">
      <BrandHubNav
        activeSection={section}
        brand={activeBrand}
        factsCount={facts.length}
      />

      {section === "profile" ? (
        <BrandHubProfileView
          brand={activeBrand}
          justOnboarded={justOnboarded}
        />
      ) : null}

      {section === "facts" ? (
        <BrandHubFactsView
          brandId={activeBrand.id}
          defaultSourceUrl={activeBrand.websiteUrl}
          initialFacts={facts}
        />
      ) : null}

      {section === "consistency" ? (
        <BrandHubConsistencyView brand={activeBrand} facts={facts} />
      ) : null}

      {section === "rules" ? (
        <BrandRulesView
          correctionCount={corrections.length}
          initialRules={rules}
          key={activeBrand.id}
        />
      ) : null}
    </div>
  );
}

async function BrandHubLoader({
  sectionPromise,
  searchParamsPromise,
}: {
  sectionPromise: Promise<{ section: string }>;
  searchParamsPromise: Promise<{ onboarded?: string }>;
}) {
  const [{ section }, searchParams] = await Promise.all([
    sectionPromise,
    searchParamsPromise,
  ]);

  return (
    <BrandHubSectionContent
      justOnboarded={searchParams.onboarded === "1"}
      section={section}
    />
  );
}

export default function BrandHubSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ onboarded?: string }>;
}) {
  return (
    <Suspense fallback={<BrandHubSkeleton />}>
      <BrandHubLoader
        searchParamsPromise={searchParams}
        sectionPromise={params}
      />
    </Suspense>
  );
}
