import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BrandOpsLogo } from "@/components/features/brandops-logo";
import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { OnboardingWizard } from "@/components/features/onboarding-wizard";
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
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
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
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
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
    getOptionalSession(),
    searchParamsPromise,
  ]);

  if (!session) {
    return (
      <div className="bg-background text-foreground flex min-h-svh flex-col">
        <header className="border-border flex h-16 items-center justify-between border-b px-4 sm:px-8">
          <Link className="flex items-center" href="/">
            <BrandOpsLogo className="h-7 w-auto" priority />
          </Link>
        </header>
        <main className="mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-12">
          <Card className="w-full">
            <CardHeader>
              <CardTitle>Mulai Pengisian Data Perusahaan</CardTitle>
              <CardDescription>
                Masuk dengan akun Anda, buat akun baru, atau gunakan mode tamu
                untuk mengisi data perusahaan ke Brand Hub.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <GuestEntryButton className="min-h-11 w-full" />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  className="min-h-11 flex-1"
                  nativeButton={false}
                  render={<Link href="/login?next=/onboarding" />}
                  variant="outline"
                >
                  Masuk Akun
                </Button>
                <Button
                  className="min-h-11 flex-1"
                  nativeButton={false}
                  render={<Link href="/register" />}
                  variant="outline"
                >
                  Buat Akun Baru
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return (
      <div className="mx-auto flex min-h-svh w-full max-w-xl items-center px-4 py-12">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Belum Ada Brand Aktif</CardTitle>
            <CardDescription>
              Sesi ini belum memiliki profil brand. Buka dashboard atau buat
              sesi tamu baru untuk melanjutkan.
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
              Ke Dashboard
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

