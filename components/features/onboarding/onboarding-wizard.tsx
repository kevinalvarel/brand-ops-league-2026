"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert02Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  CheckmarkCircle02Icon,
  Logout01Icon,
  Moon02Icon,
  Sun03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";

import {
  ThemeProvider,
  useWorkspaceTheme,
} from "@/components/layout/theme-provider";
import "@/components/layout/workspace-shell.css";
import { Stepper } from "@/components/notra-ui/stepper/components/stepper";
import type { StepperStep } from "@/components/notra-ui/stepper/types/stepper";
import { Badge } from "@/components/ui/badge";
import { BrandOpsLogo } from "@/components/ui/brandops-logo";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useLogout } from "@/hooks/use-logout";
import { requestJson } from "@/lib/client-api";
import {
  EMPTY_ONBOARDING_VALUES,
  onboardingSchema,
  type OnboardingInput,
  SYNTHETIC_ONBOARDING_PRESET,
} from "@/lib/validations/onboarding";
import { StepFacts } from "./layout/step-facts";
import { StepIdentity } from "./layout/step-identity";
import { StepReview } from "./layout/step-review";
import { StepVoice } from "./layout/step-voice";

const STEP_META = [
  {
    id: "identity",
    title: "Info Bisnis",
    description: "Nama, bidang usaha, lokasi, dan ringkasan perusahaan",
  },
  {
    id: "facts",
    title: "Produk & Info Penting",
    description: "Target pembeli, layanan utama, harga, dan catatan resmi",
  },
  {
    id: "voice",
    title: "Gaya Bahasa & Kanal",
    description: "Cara bicara bisnis, kanal aktif, dan kontak resmi",
  },
  {
    id: "review",
    title: "Periksa & Simpan",
    description: "Tinjau ulang data sebelum masuk ke Pusat Data",
  },
] as const;

const STEP_FIELDS: Array<Array<keyof OnboardingInput>> = [
  ["name", "industry", "companySize", "websiteUrl", "location", "bio"],
  [
    "targetAudience",
    "primaryProduct",
    "pricingInfo",
    "operationalHours",
    "additionalFacts",
  ],
  [
    "toneOfVoice",
    "primaryColor",
    "accentColor",
    "primaryChannels",
    "businessEmail",
    "businessPhone",
  ],
  [],
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function OnboardingThemeButton() {
  const { theme, toggleTheme } = useWorkspaceTheme();
  const isDark = theme === "dark";

  return (
    <Button
      aria-label={isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"}
      className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
      onClick={toggleTheme}
      size="icon"
      suppressHydrationWarning
      title={isDark ? "Mode Terang" : "Mode Gelap"}
      type="button"
      variant="ghost"
    >
      <HugeiconsIcon
        aria-hidden="true"
        className="size-4"
        icon={isDark ? Sun03Icon : Moon02Icon}
      />
    </Button>
  );
}

interface OnboardingWizardProps {
  initialValues: OnboardingInput;
  isGuest: boolean;
  userEmail: string | null;
  isEditing: boolean;
}

export function OnboardingWizard(props: OnboardingWizardProps) {
  return (
    <ThemeProvider>
      <OnboardingWizardInner {...props} />
    </ThemeProvider>
  );
}

function OnboardingWizardInner({
  initialValues,
  isGuest,
  userEmail,
  isEditing,
}: OnboardingWizardProps) {
  const router = useRouter();
  const { loggingOut, logout: handleLogout } = useLogout("/");
  const [stepIndex, setStepIndex] = useState(0);
  const [stepErrors, setStepErrors] = useState<Record<number, boolean>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [extractingUrl, setExtractingUrl] = useState(false);
  const [extractNotice, setExtractNotice] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    control,
    handleSubmit,
    trigger,
    reset,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: initialValues,
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "additionalFacts",
  });

  const watchedValues = useWatch({ control });
  const watchedChannels =
    watchedValues.primaryChannels ?? initialValues.primaryChannels;
  const watchedAdditionalFacts = watchedValues.additionalFacts ?? [];

  const resolvedPrimaryColor = HEX_COLOR_RE.test(
    watchedValues.primaryColor ?? "",
  )
    ? (watchedValues.primaryColor as string)
    : "#171717";
  const resolvedAccentColor = HEX_COLOR_RE.test(watchedValues.accentColor ?? "")
    ? (watchedValues.accentColor as string)
    : "#b91c1c";

  const stepperSteps: StepperStep[] = STEP_META.map((step, index) => ({
    id: step.id,
    title: step.title,
    description: step.description,
    error: Boolean(stepErrors[index]),
  }));

  function moveFocusToStepHeading(nextIndex: number) {
    setStepIndex(nextIndex);
    setLiveAnnouncement(
      `Langkah ${nextIndex + 1} dari ${STEP_META.length}: ${STEP_META[nextIndex].title}`,
    );
    requestAnimationFrame(() => {
      stepHeadingRef.current?.focus();
    });
  }

  async function handleNextStep() {
    setServerError(null);
    const fieldsToValidate = STEP_FIELDS[stepIndex] ?? [];
    const valid = await trigger(fieldsToValidate, { shouldFocus: true });

    if (!valid) {
      setStepErrors((prev) => ({ ...prev, [stepIndex]: true }));
      const firstInvalid = fieldsToValidate.find((fieldName) =>
        Boolean(errors[fieldName]),
      );
      if (firstInvalid) {
        setFocus(firstInvalid);
      }
      setLiveAnnouncement(
        "Periksa kembali kolom yang ditandai sebelum melanjutkan.",
      );
      return;
    }

    setStepErrors((prev) => ({ ...prev, [stepIndex]: false }));
    if (stepIndex < STEP_META.length - 1) {
      moveFocusToStepHeading(stepIndex + 1);
    }
  }

  function handlePrevStep() {
    setServerError(null);
    if (stepIndex > 0) {
      moveFocusToStepHeading(stepIndex - 1);
    }
  }

  function handleStepSelect(targetIndex: number) {
    setServerError(null);
    if (targetIndex < stepIndex) {
      moveFocusToStepHeading(targetIndex);
    }
  }

  function handleClearForCustomData() {
    reset(EMPTY_ONBOARDING_VALUES);
    setStepErrors({});
    setServerError(null);
    setExtractNotice(null);
    setLiveAnnouncement("Formulir dikosongkan untuk data bisnis Anda.");
    moveFocusToStepHeading(0);
  }

  function handleFillSyntheticPreset() {
    reset(SYNTHETIC_ONBOARDING_PRESET);
    setStepErrors({});
    setServerError(null);
    setExtractNotice(null);
    setLiveAnnouncement("Data contoh NusaLogistik B2B dimuat ulang.");
  }

  async function handleExtractFromUrl() {
    const rawUrl = (watchedValues.websiteUrl ?? "").trim();
    if (!rawUrl) {
      setServerError("Masukkan alamat situs web usaha terlebih dahulu.");
      return;
    }
    setExtractingUrl(true);
    setServerError(null);
    setExtractNotice(null);
    const result = await requestJson<{
      profile?: {
        name: string;
        industry: OnboardingInput["industry"];
        bio: string;
        targetAudience: string;
        primaryProduct: string;
        pricingInfo: string;
        operationalHours: string;
        businessEmail: string;
        businessPhone: string;
      };
      facts?: OnboardingInput["additionalFacts"];
    }>(
      "/api/brands/extract-url",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteUrl: rawUrl }),
      },
      "Belum berhasil mengambil data dari situs tersebut. Anda tetap bisa mengisi formulir secara manual.",
    );
    setExtractingUrl(false);

    if (!result.ok || !result.data.profile) {
      setServerError(
        result.ok
          ? "Belum berhasil mengambil data dari situs tersebut. Anda tetap bisa mengisi formulir secara manual."
          : result.error,
      );
      return;
    }

    const { profile, facts } = result.data;
    setValue("name", profile.name, { shouldValidate: true });
    setValue("industry", profile.industry, { shouldValidate: true });
    setValue("bio", profile.bio, { shouldValidate: true });
    setValue("targetAudience", profile.targetAudience, {
      shouldValidate: true,
    });
    setValue("primaryProduct", profile.primaryProduct, {
      shouldValidate: true,
    });
    if (profile.pricingInfo) setValue("pricingInfo", profile.pricingInfo);
    if (profile.operationalHours) {
      setValue("operationalHours", profile.operationalHours);
    }
    if (profile.businessEmail) setValue("businessEmail", profile.businessEmail);
    if (profile.businessPhone) setValue("businessPhone", profile.businessPhone);
    if (Array.isArray(facts) && facts.length > 0) {
      setValue("additionalFacts", facts.slice(0, 5));
    }

    setExtractNotice(
      `Profil dan ${facts?.length ?? 0} info awal berhasil diambil dari situs. Silakan periksa lagi sebelum disimpan.`,
    );
    setLiveAnnouncement("Profil dan info awal berhasil diambil dari situs.");
  }

  async function onSubmit(values: OnboardingInput) {
    setServerError(null);
    const result = await requestJson(
      "/api/onboarding",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      },
      "Gagal menyimpan data bisnis. Silakan coba lagi.",
    );
    if (!result.ok) {
      setServerError(result.error);
      return;
    }

    setLiveAnnouncement("Data bisnis berhasil disimpan. Membuka Pusat Data.");
    router.push("/brand-hub/profile?onboarded=1");
    router.refresh();
  }

  function handleFormKeyDown(event: React.KeyboardEvent<HTMLFormElement>) {
    if (
      event.key === "Enter" &&
      !event.nativeEvent.isComposing &&
      stepIndex < STEP_META.length - 1
    ) {
      const target = event.target as HTMLElement;
      if (target.tagName === "INPUT") {
        event.preventDefault();
        void handleNextStep();
      }
    }
  }

  return (
    <div className="brandops-shell bg-background text-foreground flex min-h-svh flex-col md:p-3 lg:p-4">
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col">
        <header className="bg-card border-border sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 md:rounded-t-2xl md:border md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              aria-label="BrandOps, beranda"
              className="focus-visible:ring-ring rounded-md outline-none focus-visible:ring-2"
              href="/"
            >
              <BrandOpsLogo className="h-6 w-auto" priority />
            </Link>
            {isGuest ? (
              <Badge className="hidden sm:inline-flex" variant="secondary">
                Mode Tamu (Data Contoh)
              </Badge>
            ) : userEmail ? (
              <span className="text-muted-foreground hidden truncate text-xs sm:inline">
                {userEmail}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <OnboardingThemeButton />
            {isEditing ? (
              <Button
                className="min-h-11 sm:min-h-9"
                nativeButton={false}
                render={<Link href="/brand-hub/profile" />}
                variant="outline"
              >
                Kembali ke Pusat Data
              </Button>
            ) : null}
            <Button
              className="min-h-11 sm:min-h-9"
              disabled={loggingOut}
              onClick={handleLogout}
              type="button"
              variant="ghost"
            >
              <HugeiconsIcon aria-hidden="true" icon={Logout01Icon} />
              <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
            </Button>
          </div>
        </header>

        <main className="bg-card border-border flex flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 md:rounded-b-2xl md:border-x md:border-b">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {isEditing
                ? "Perbarui Profil Bisnis"
                : "Siapkan Data Bisnis Anda"}
            </h1>
            <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
              Data ini disimpan di Pusat Data sebagai acuan utama untuk menulis
              konten, mencari calon klien, dan memastikan semua info tetap
              akurat.
            </p>
          </div>

          {isGuest ? (
            <div
              aria-label="Kontrol data contoh mode tamu"
              className="bg-secondary/70 flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between"
              role="region"
            >
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  Sedang mencoba dengan data contoh (NusaLogistik)
                </p>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Anda bisa langsung memakai data contoh ini untuk melihat cara
                  kerja aplikasi, atau mengosongkan formulir untuk mengisi data
                  usaha Anda sendiri.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={handleClearForCustomData}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Kosongkan Form
                </Button>
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={handleFillSyntheticPreset}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  Pakai Data Contoh
                </Button>
              </div>
            </div>
          ) : null}

          <div className="hidden sm:block">
            <Stepper
              aria-label="Tahapan penyiapan profil bisnis"
              loading={isSubmitting}
              navigation="back"
              onValueChange={handleStepSelect}
              steps={stepperSteps}
              value={stepIndex}
              variant="rail"
            />
          </div>
          <div className="sm:hidden">
            <Stepper
              aria-label="Tahapan penyiapan profil bisnis"
              formatProgress={(step, total) => `Langkah ${step} dari ${total}`}
              loading={isSubmitting}
              navigation="back"
              onValueChange={handleStepSelect}
              steps={stepperSteps}
              value={stepIndex}
              variant="segments"
            />
          </div>

          <Separator />

          <form
            aria-labelledby="onboarding-step-heading"
            className="flex flex-1 flex-col gap-6"
            noValidate
            onKeyDown={handleFormKeyDown}
            onSubmit={handleSubmit(onSubmit)}
          >
            <div
              className="animate-in fade-in-0 slide-in-from-bottom-1 space-y-5 duration-200 motion-reduce:animate-none"
              key={stepIndex}
            >
              <div className="space-y-1">
                <h2
                  className="text-lg font-semibold tracking-tight outline-none"
                  id="onboarding-step-heading"
                  ref={stepHeadingRef}
                  tabIndex={-1}
                >
                  {STEP_META[stepIndex].title}
                </h2>
                <p className="text-muted-foreground text-sm">
                  {STEP_META[stepIndex].description}
                </p>
              </div>

              {stepIndex === 0 ? (
                <StepIdentity
                  companySize={watchedValues.companySize}
                  control={control}
                  errors={errors}
                  extractingUrl={extractingUrl}
                  extractNotice={extractNotice}
                  onExtractFromUrl={() => void handleExtractFromUrl()}
                  register={register}
                />
              ) : null}

              {stepIndex === 1 ? (
                <StepFacts
                  append={append}
                  control={control}
                  errors={errors}
                  fields={fields}
                  register={register}
                  remove={remove}
                />
              ) : null}

              {stepIndex === 2 ? (
                <StepVoice
                  control={control}
                  errors={errors}
                  register={register}
                  resolvedAccentColor={resolvedAccentColor}
                  resolvedPrimaryColor={resolvedPrimaryColor}
                  setValue={setValue}
                  toneOfVoice={watchedValues.toneOfVoice}
                />
              ) : null}

              {stepIndex === 3 ? (
                <StepReview
                  additionalFacts={watchedAdditionalFacts}
                  channels={watchedChannels}
                  onJumpToStep={moveFocusToStepHeading}
                  register={register}
                  resolvedAccentColor={resolvedAccentColor}
                  resolvedPrimaryColor={resolvedPrimaryColor}
                  values={watchedValues}
                />
              ) : null}
            </div>

            {serverError ? (
              <div
                className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border p-3 text-sm"
                role="alert"
              >
                <HugeiconsIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                  icon={Alert02Icon}
                />
                <span>{serverError}</span>
              </div>
            ) : null}

            <div className="border-border mt-auto flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                {stepIndex > 0 ? (
                  <Button
                    className="min-h-11 w-full sm:min-h-10 sm:w-auto"
                    disabled={isSubmitting}
                    onClick={handlePrevStep}
                    type="button"
                    variant="outline"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={ArrowLeft02Icon} />
                    <span>Sebelumnya</span>
                  </Button>
                ) : null}
              </div>

              {stepIndex < STEP_META.length - 1 ? (
                <Button
                  className="min-h-11 w-full sm:min-h-10 sm:w-auto"
                  onClick={(event) => {
                    event.preventDefault();
                    void handleNextStep();
                  }}
                  type="button"
                >
                  <span>Lanjut ke {STEP_META[stepIndex + 1].title}</span>
                  <HugeiconsIcon aria-hidden="true" icon={ArrowRight02Icon} />
                </Button>
              ) : (
                <Button
                  className="min-h-11 w-full sm:min-h-10 sm:w-auto"
                  disabled={isSubmitting}
                  type="submit"
                >
                  <HugeiconsIcon
                    aria-hidden="true"
                    icon={CheckmarkCircle02Icon}
                  />
                  <span>
                    {isSubmitting
                      ? "Menyimpan ke Pusat Data..."
                      : "Simpan & Masuk ke Pusat Data"}
                  </span>
                </Button>
              )}
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
