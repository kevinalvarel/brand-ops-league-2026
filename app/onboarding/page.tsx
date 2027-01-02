import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import { OnboardingWizard } from "@/components/features/onboarding/onboarding-wizard";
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
import { brandFacts } from "@/db/schema";
import { getActiveBrand, getCurrentSession } from "@/lib/auth/session";
import {
  COMPANY_INDUSTRY_VALUES,
  COMPANY_SIZE_VALUES,
  EMPTY_ONBOARDING_VALUES,
  FACT_CATEGORY_VALUES,
  type CompanyIndustryValue,
  type CompanySizeValue,
  type FactCategoryValue,
  type OnboardingInput,
  PRIMARY_CHANNEL_VALUES,
  type PrimaryChannelValue,
  TONE_PRESETS,
} from "@/lib/validations/onboarding";

function OnboardingSkeleton() {
  return (
    <div className="min-h-svh w-full bg-[#faf9f5] p-3 md:p-4 dark:bg-[#141413]">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-[34rem] w-full rounded-2xl" />
      </div>
    </div>
  );
}

function resolveIndustry(value: string | null): CompanyIndustryValue {
  if (
    value &&
    (COMPANY_INDUSTRY_VALUES as readonly string[]).includes(value)
  ) {
    return value as CompanyIndustryValue;
  }
  return "logistik_distribusi";
}

function resolveCompanySize(value: string | null): CompanySizeValue {
  if (value && (COMPANY_SIZE_VALUES as readonly string[]).includes(value)) {
    return value as CompanySizeValue;
  }
  return "11-50";
}

function resolveChannels(values: string[]): PrimaryChannelValue[] {
  const valid = values.filter((v): v is PrimaryChannelValue =>
    (PRIMARY_CHANNEL_VALUES as readonly string[]).includes(v)
  );
  return valid.length > 0 ? valid : ["linkedin", "whatsapp"];
}

function resolveFactCategory(value: string): FactCategoryValue {
  if ((FACT_CATEGORY_VALUES as readonly string[]).includes(value)) {
    return value as FactCategoryValue;
  }
  return "faq";
}

async function OnboardingContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ edit?: string }>;
}) {
  const [session, searchParams] = await Promise.all([
    getCurrentSession(),
    searchParamsPromise,
  ]);

  if (!session) {
    redirect("/login?next=/onboarding");
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return (
      <div className="flex min-h-svh w-full items-center justify-center bg-[#faf9f5] px-4 py-12 dark:bg-[#141413]">
        <Card className="w-full max-w-xl rounded-2xl border-[#e6e2d8] bg-[#fdfcf9] text-[#141413] dark:border-white/12 dark:bg-[#1c1b19] dark:text-[#f5f3ee]">
          <CardHeader>
            <CardTitle>Belum Ada Profil Bisnis</CardTitle>
            <CardDescription className="text-[#5c5a54] dark:text-[#aba79e]">
              Sesi ini belum memiliki profil bisnis. Buka beranda kerja atau
              mulai mode tamu untuk mencoba dengan data contoh.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11" />
            <Button
              className="min-h-11"
              nativeButton={false}
              render={<Link href="/dashboard" />}
              variant="outline"
            >
              Ke Beranda Kerja
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isEditing = searchParams.edit === "1";
  if (activeBrand.onboardingCompletedAt !== null && !isEditing) {
    redirect("/brand-hub/profile");
  }

  const facts = await getDb()
    .select({
      category: brandFacts.category,
      key: brandFacts.key,
      value: brandFacts.value,
    })
    .from(brandFacts)
    .where(eq(brandFacts.brandId, activeBrand.id))
    .orderBy(asc(brandFacts.createdAt));

  const primaryProductFact =
    facts.find(
      (f) =>
        (f.category === "layanan" && f.key === "layanan_utama") ||
        f.category === "layanan"
    )?.value ?? "";
  const pricingFact =
    facts.find(
      (f) =>
        (f.category === "harga" && f.key === "daftar_harga_utama") ||
        f.category === "harga"
    )?.value ?? "";
  const hoursFact =
    facts.find(
      (f) =>
        (f.category === "operasional" && f.key === "jam_operasional") ||
        f.category === "operasional"
    )?.value ?? "";

  const consumedKeys = new Set<string>();
  const primaryProductItem = facts.find(
    (f) =>
      (f.category === "layanan" && f.key === "layanan_utama") ||
      f.category === "layanan"
  );
  if (primaryProductItem) {
    consumedKeys.add(`${primaryProductItem.category}:${primaryProductItem.key}`);
  }
  const pricingItem = facts.find(
    (f) =>
      (f.category === "harga" && f.key === "daftar_harga_utama") ||
      f.category === "harga"
  );
  if (pricingItem) {
    consumedKeys.add(`${pricingItem.category}:${pricingItem.key}`);
  }
  const hoursItem = facts.find(
    (f) =>
      (f.category === "operasional" && f.key === "jam_operasional") ||
      f.category === "operasional"
  );
  if (hoursItem) {
    consumedKeys.add(`${hoursItem.category}:${hoursItem.key}`);
  }

  const additionalFacts = facts
    .filter((f) => {
      const id = `${f.category}:${f.key}`;
      if (consumedKeys.has(id)) {
        return false;
      }
      if (
        f.category === "kontak" &&
        (f.key === "email_bisnis" ||
          f.key === "email_sales" ||
          f.key === "whatsapp_bisnis")
      ) {
        return false;
      }
      return true;
    })
    .slice(0, 5)
    .map((f) => ({
      category: resolveFactCategory(f.category),
      key: f.key,
      value: f.value,
    }));

  const isFreshAccountPlaceholder =
    !activeBrand.isGuestDemo &&
    activeBrand.onboardingCompletedAt === null &&
    activeBrand.name.startsWith("Perusahaan ");

  const initialValues: OnboardingInput = {
    ...EMPTY_ONBOARDING_VALUES,
    name: isFreshAccountPlaceholder ? "" : activeBrand.name,
    industry: resolveIndustry(activeBrand.industry),
    companySize: resolveCompanySize(activeBrand.companySize),
    websiteUrl: activeBrand.websiteUrl ?? "",
    location: activeBrand.location ?? "",
    bio: activeBrand.bio ?? "",
    targetAudience: activeBrand.targetAudience ?? "",
    primaryProduct: primaryProductFact,
    pricingInfo: pricingFact,
    operationalHours: hoursFact,
    additionalFacts,
    toneOfVoice: activeBrand.toneOfVoice ?? TONE_PRESETS[0].text,
    primaryColor: activeBrand.colors.primary ?? "#171717",
    accentColor: activeBrand.colors.accent ?? "#b91c1c",
    primaryChannels: resolveChannels(activeBrand.primaryChannels),
    businessEmail: activeBrand.businessEmail ?? "",
    businessPhone: activeBrand.businessPhone ?? "",
    approveAutoReply: Boolean(activeBrand.autoReplyApprovedAt),
  };

  return (
    <OnboardingWizard
      initialValues={initialValues}
      isEditing={isEditing}
      isGuest={session.isGuest}
      userEmail={session.user?.email ?? null}
    />
  );
}

export default function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  return (
    <Suspense fallback={<OnboardingSkeleton />}>
      <OnboardingContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}

