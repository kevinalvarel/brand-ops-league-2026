"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Add01Icon,
  Alert02Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Logout01Icon,
  Moon02Icon,
  Sun03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/features/agent-thinking-switch";
import { BrandOpsLogo } from "@/components/features/brandops-logo";
import { type ThinkingStep } from "@/components/features/thinking-step";
import {
  ThemeProvider,
  useWorkspaceTheme,
} from "@/components/features/theme-provider";
import { Stepper } from "@/components/notra-ui/stepper/components/stepper";
import type { StepperStep } from "@/components/notra-ui/stepper/types/stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { formatFactKeyLabel } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import {
  COMPANY_INDUSTRIES,
  COMPANY_SIZES,
  EMPTY_ONBOARDING_VALUES,
  FACT_CATEGORIES,
  getChannelLabel,
  getCompanySizeLabel,
  getFactCategoryLabel,
  getIndustryLabel,
  onboardingSchema,
  type OnboardingInput,
  PRIMARY_CHANNELS,
  SYNTHETIC_ONBOARDING_PRESET,
  TONE_PRESETS,
} from "@/lib/validations/onboarding";
import "./workspace-shell.css";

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

const EXTRACT_URL_STEPS: ThinkingStep[] = [
  {
    label: "Memeriksa alamat situs",
    detail: "Memastikan situs dapat diakses dengan aman",
    ms: 1200,
  },
  {
    label: "Membaca isi situs web",
    detail: "Mengambil ringkasan profil dan info penting usaha",
    ms: 2400,
  },
];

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

const INDUSTRY_ITEMS = COMPANY_INDUSTRIES.map((item) => ({
  value: item.value,
  label: item.label,
}));

const FACT_CATEGORY_ITEMS = FACT_CATEGORIES.map((item) => ({
  value: item.value,
  label: item.label,
}));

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
  const [stepIndex, setStepIndex] = useState(0);
  const [stepErrors, setStepErrors] = useState<Record<number, boolean>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [extractingUrl, setExtractingUrl] = useState(false);
  const [extractNotice, setExtractNotice] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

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
    try {
      const response = await fetch("/api/brands/extract-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteUrl: rawUrl }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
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
      } | null;

      if (!response.ok || !data?.profile) {
        setServerError(
          data?.error ??
            "Belum berhasil mengambil data dari situs tersebut. Anda tetap bisa mengisi formulir secara manual.",
        );
        return;
      }

      setValue("name", data.profile.name, { shouldValidate: true });
      setValue("industry", data.profile.industry, { shouldValidate: true });
      setValue("bio", data.profile.bio, { shouldValidate: true });
      setValue("targetAudience", data.profile.targetAudience, {
        shouldValidate: true,
      });
      setValue("primaryProduct", data.profile.primaryProduct, {
        shouldValidate: true,
      });
      if (data.profile.pricingInfo) {
        setValue("pricingInfo", data.profile.pricingInfo);
      }
      if (data.profile.operationalHours) {
        setValue("operationalHours", data.profile.operationalHours);
      }
      if (data.profile.businessEmail) {
        setValue("businessEmail", data.profile.businessEmail);
      }
      if (data.profile.businessPhone) {
        setValue("businessPhone", data.profile.businessPhone);
      }
      if (Array.isArray(data.facts) && data.facts.length > 0) {
        setValue("additionalFacts", data.facts.slice(0, 5));
      }

      setExtractNotice(
        `Profil dan ${data.facts?.length ?? 0} info awal berhasil diambil dari situs. Silakan periksa lagi sebelum disimpan.`,
      );
      setLiveAnnouncement("Profil dan info awal berhasil diambil dari situs.");
    } catch {
      setServerError("Koneksi terputus saat membaca situs web.");
    } finally {
      setExtractingUrl(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  async function onSubmit(values: OnboardingInput) {
    setServerError(null);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setServerError(
          data?.error ?? "Gagal menyimpan data bisnis. Silakan coba lagi.",
        );
        return;
      }

      setLiveAnnouncement("Data bisnis berhasil disimpan. Membuka Pusat Data.");
      router.push("/brand-hub/profile?onboarded=1");
      router.refresh();
    } catch {
      setServerError(
        "Koneksi ke server terputus saat menyimpan data. Silakan coba lagi.",
      );
    }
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
        <header className="bg-card border-border sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 md:border md:px-6 md:rounded-t-2xl">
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

        <main className="bg-card border-border flex flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 md:border-x md:border-b md:rounded-b-2xl">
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
                <div className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="onb-name">
                        Nama usaha atau merek{" "}
                        <span aria-hidden="true" className="text-destructive">
                          *
                        </span>
                      </Label>
                      <Input
                        aria-describedby={
                          errors.name ? "onb-name-error" : undefined
                        }
                        aria-invalid={Boolean(errors.name)}
                        autoComplete="organization"
                        className="h-11 md:h-10"
                        enterKeyHint="next"
                        id="onb-name"
                        placeholder="Contoh: PT Karya Logistik Nusantara"
                        required
                        {...register("name")}
                      />
                      {errors.name ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-name-error"
                        >
                          {errors.name.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="onb-industry">
                        Bidang usaha{" "}
                        <span aria-hidden="true" className="text-destructive">
                          *
                        </span>
                      </Label>
                      <Controller
                        control={control}
                        name="industry"
                        render={({ field }) => (
                          <Select
                            items={INDUSTRY_ITEMS}
                            onValueChange={(value) => {
                              if (value !== null) {
                                field.onChange(value);
                              }
                            }}
                            value={field.value}
                          >
                            <SelectTrigger
                              aria-describedby={
                                errors.industry
                                  ? "onb-industry-error"
                                  : undefined
                              }
                              aria-invalid={Boolean(errors.industry)}
                              id="onb-industry"
                            >
                              <SelectValue placeholder="Pilih bidang usaha" />
                            </SelectTrigger>
                            <SelectContent>
                              {COMPANY_INDUSTRIES.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {errors.industry ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-industry-error"
                        >
                          {errors.industry.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <fieldset className="space-y-2.5">
                    <legend className="text-sm font-medium">
                      Jumlah orang di tim{" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </legend>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {COMPANY_SIZES.map((size) => {
                        const selected =
                          watchedValues.companySize === size.value;
                        return (
                          <label
                            className={cn(
                              "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
                              selected
                                ? "border-ring bg-secondary"
                                : "border-border bg-secondary/40 hover:bg-secondary/70",
                            )}
                            htmlFor={`onb-size-${size.value}`}
                            key={size.value}
                          >
                            <input
                              className="accent-primary mt-1 size-4 shrink-0"
                              id={`onb-size-${size.value}`}
                              type="radio"
                              value={size.value}
                              {...register("companySize")}
                            />
                            <span className="space-y-0.5">
                              <span className="block text-sm font-medium">
                                {size.label}
                              </span>
                              <span className="text-muted-foreground block text-xs">
                                {size.description}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {errors.companySize ? (
                      <p className="text-destructive text-xs">
                        {errors.companySize.message}
                      </p>
                    ) : null}
                  </fieldset>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="onb-website">Alamat situs web</Label>
                      <AgentThinkingSwitch
                        active={extractingUrl}
                        steps={EXTRACT_URL_STEPS}
                        title="Mengambil info awal dari situs"
                      >
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Input
                            aria-describedby={
                              errors.websiteUrl
                                ? "onb-website-error"
                                : "onb-website-hint"
                            }
                            aria-invalid={Boolean(errors.websiteUrl)}
                            autoCapitalize="none"
                            autoComplete="url"
                            autoCorrect="off"
                            className="h-11 flex-1 md:h-10"
                            enterKeyHint="next"
                            id="onb-website"
                            placeholder="https://perusahaan.id"
                            spellCheck={false}
                            type="url"
                            {...register("websiteUrl")}
                          />
                          <Button
                            className="min-h-11 shrink-0 md:min-h-10"
                            disabled={extractingUrl}
                            onClick={() => void handleExtractFromUrl()}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Isi Otomatis dari Situs
                          </Button>
                        </div>
                      </AgentThinkingSwitch>
                      <p
                        className="text-muted-foreground text-xs"
                        id="onb-website-hint"
                      >
                        Opsional. Masukkan alamat situs web usaha Anda agar data
                        awal terisi otomatis.
                      </p>
                      {extractNotice ? (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400">
                          {extractNotice}
                        </p>
                      ) : null}
                      {errors.websiteUrl ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-website-error"
                        >
                          {errors.websiteUrl.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="onb-location">Kota atau wilayah layanan</Label>
                      <Input
                        aria-describedby={
                          errors.location ? "onb-location-error" : undefined
                        }
                        aria-invalid={Boolean(errors.location)}
                        autoComplete="address-level2"
                        className="h-11 md:h-10"
                        enterKeyHint="next"
                        id="onb-location"
                        placeholder="Contoh: Jakarta Selatan / Jabodetabek"
                        {...register("location")}
                      />
                      {errors.location ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-location-error"
                        >
                          {errors.location.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="onb-bio">
                      Deskripsi singkat usaha{" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </Label>
                    <Textarea
                      aria-describedby={
                        errors.bio ? "onb-bio-error" : "onb-bio-hint"
                      }
                      aria-invalid={Boolean(errors.bio)}
                      id="onb-bio"
                      placeholder="Ceritakan bidang usaha, keunggulan, dan layanan yang Anda tawarkan."
                      required
                      {...register("bio")}
                    />
                    <p
                      className="text-muted-foreground text-xs"
                      id="onb-bio-hint"
                    >
                      Minimal 10 karakter. Akan tampil di profil Pusat Data.
                    </p>
                    {errors.bio ? (
                      <p className="text-destructive text-xs" id="onb-bio-error">
                        {errors.bio.message}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {stepIndex === 1 ? (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="onb-icp">
                      Target pembeli utama{" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </Label>
                    <Textarea
                      aria-describedby={
                        errors.targetAudience
                          ? "onb-icp-error"
                          : "onb-icp-hint"
                      }
                      aria-invalid={Boolean(errors.targetAudience)}
                      id="onb-icp"
                      placeholder="Contoh: Pemilik toko grosir atau manajer pembelian pabrik yang butuh pengiriman rutin antar-kota."
                      required
                      {...register("targetAudience")}
                    />
                    <p
                      className="text-muted-foreground text-xs"
                      id="onb-icp-hint"
                    >
                      Dipakai sebagai acuan saat mencari calon klien dan menulis
                      konten promosi.
                    </p>
                    {errors.targetAudience ? (
                      <p className="text-destructive text-xs" id="onb-icp-error">
                        {errors.targetAudience.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="onb-product">
                      Produk atau layanan utama{" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </Label>
                    <Textarea
                      aria-describedby={
                        errors.primaryProduct
                          ? "onb-product-error"
                          : "onb-product-hint"
                      }
                      aria-invalid={Boolean(errors.primaryProduct)}
                      id="onb-product"
                      placeholder="Contoh: Pengiriman kargo rutin antar-kota dengan estimasi tiba 1 sampai 2 hari kerja."
                      required
                      {...register("primaryProduct")}
                    />
                    <p
                      className="text-muted-foreground text-xs"
                      id="onb-product-hint"
                    >
                      Otomatis disimpan di Pusat Data pada bagian Layanan.
                    </p>
                    {errors.primaryProduct ? (
                      <p
                        className="text-destructive text-xs"
                        id="onb-product-error"
                      >
                        {errors.primaryProduct.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="onb-pricing">
                        Informasi harga atau paket awal
                      </Label>
                      <Textarea
                        aria-describedby={
                          errors.pricingInfo
                            ? "onb-pricing-error"
                            : "onb-pricing-hint"
                        }
                        aria-invalid={Boolean(errors.pricingInfo)}
                        id="onb-pricing"
                        placeholder="Contoh: Mulai Rp 4.200/kg untuk pengiriman minimal 250 kg."
                        {...register("pricingInfo")}
                      />
                      <p
                        className="text-muted-foreground text-xs"
                        id="onb-pricing-hint"
                      >
                        Opsional. Otomatis disimpan di Pusat Data pada bagian
                        Harga.
                      </p>
                      {errors.pricingInfo ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-pricing-error"
                        >
                          {errors.pricingInfo.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="onb-hours">Jam operasional layanan</Label>
                      <Input
                        aria-describedby={
                          errors.operationalHours
                            ? "onb-hours-error"
                            : "onb-hours-hint"
                        }
                        aria-invalid={Boolean(errors.operationalHours)}
                        className="h-11 md:h-10"
                        enterKeyHint="next"
                        id="onb-hours"
                        placeholder="Contoh: Senin sampai Sabtu, 08.00 sampai 18.00 WIB"
                        {...register("operationalHours")}
                      />
                      <p
                        className="text-muted-foreground text-xs"
                        id="onb-hours-hint"
                      >
                        Opsional. Dipakai untuk menjawab pertanyaan umum
                        pelanggan secara otomatis.
                      </p>
                      {errors.operationalHours ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-hours-error"
                        >
                          {errors.operationalHours.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <Separator />

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-medium">
                          Info penting lainnya (opsional)
                        </h3>
                        <p className="text-muted-foreground text-xs">
                          Tambahkan hingga 5 info seperti garansi, wilayah
                          jangkauan, atau syarat layanan.
                        </p>
                      </div>
                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={fields.length >= 5}
                        onClick={() =>
                          append({
                            category: "faq",
                            key: "",
                            value: "",
                          })
                        }
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
                        <span>Tambah Info</span>
                      </Button>
                    </div>

                    {fields.length === 0 ? (
                      <p className="border-border text-muted-foreground rounded-xl border border-dashed px-4 py-3 text-xs">
                        Belum ada info tambahan. Anda bisa menambah atau
                        mengubahnya kapan saja di menu Pusat Data.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {fields.map((field, index) => {
                          const rowError = errors.additionalFacts?.[index];
                          return (
                            <div
                              className="bg-secondary/60 grid gap-3 rounded-xl p-3 sm:grid-cols-[170px_180px_1fr_auto]"
                              key={field.id}
                            >
                              <div className="space-y-1">
                                <Label htmlFor={`fact-cat-${index}`}>
                                  Kategori
                                </Label>
                                <Controller
                                  control={control}
                                  name={`additionalFacts.${index}.category`}
                                  render={({ field: categoryField }) => (
                                    <Select
                                      items={FACT_CATEGORY_ITEMS}
                                      onValueChange={(value) => {
                                        if (value !== null) {
                                          categoryField.onChange(value);
                                        }
                                      }}
                                      value={categoryField.value}
                                    >
                                      <SelectTrigger
                                        aria-invalid={Boolean(
                                          rowError?.category,
                                        )}
                                        className="bg-card"
                                        id={`fact-cat-${index}`}
                                      >
                                        <SelectValue placeholder="Pilih kategori" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {FACT_CATEGORIES.map((cat) => (
                                          <SelectItem
                                            key={cat.value}
                                            value={cat.value}
                                          >
                                            {cat.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  )}
                                />
                              </div>

                              <div className="space-y-1">
                                <Label htmlFor={`fact-key-${index}`}>
                                  Judul info
                                </Label>
                                <Input
                                  aria-invalid={Boolean(rowError?.key)}
                                  className="bg-card h-11 md:h-10"
                                  id={`fact-key-${index}`}
                                  placeholder="Contoh: Garansi kirim"
                                  {...register(`additionalFacts.${index}.key`)}
                                />
                                {rowError?.key ? (
                                  <p className="text-destructive text-xs">
                                    {rowError.key.message}
                                  </p>
                                ) : null}
                              </div>

                              <div className="space-y-1">
                                <Label htmlFor={`fact-val-${index}`}>
                                  Penjelasan
                                </Label>
                                <Input
                                  aria-invalid={Boolean(rowError?.value)}
                                  className="bg-card h-11 md:h-10"
                                  id={`fact-val-${index}`}
                                  placeholder="Tulis jawaban atau keterangan resmi"
                                  {...register(`additionalFacts.${index}.value`)}
                                />
                                {rowError?.value ? (
                                  <p className="text-destructive text-xs">
                                    {rowError.value.message}
                                  </p>
                                ) : null}
                              </div>

                              <div className="flex items-end">
                                <Button
                                  aria-label={`Hapus info tambahan ${index + 1}`}
                                  className="min-h-11 min-w-11 sm:min-h-10 sm:min-w-10"
                                  onClick={() => remove(index)}
                                  size="icon"
                                  type="button"
                                  variant="ghost"
                                >
                                  <HugeiconsIcon
                                    aria-hidden="true"
                                    icon={Delete02Icon}
                                  />
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              {stepIndex === 2 ? (
                <div className="space-y-6">
                  <fieldset className="space-y-2.5">
                    <legend className="text-sm font-medium">
                      Pilih contoh gaya bahasa (opsional)
                    </legend>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {TONE_PRESETS.map((preset) => {
                        const isSelected =
                          watchedValues.toneOfVoice === preset.text;
                        return (
                          <label
                            className={cn(
                              "flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors",
                              isSelected
                                ? "border-ring bg-secondary"
                                : "border-border bg-secondary/40 hover:bg-secondary/70",
                            )}
                            htmlFor={`tone-preset-${preset.id}`}
                            key={preset.id}
                          >
                            <input
                              checked={isSelected}
                              className="accent-primary mt-1 size-4 shrink-0"
                              id={`tone-preset-${preset.id}`}
                              name="tonePresetSelector"
                              onChange={() =>
                                setValue("toneOfVoice", preset.text, {
                                  shouldValidate: true,
                                  shouldDirty: true,
                                })
                              }
                              type="radio"
                            />
                            <span className="space-y-0.5">
                              <span className="block text-sm font-medium">
                                {preset.label}
                              </span>
                              <span className="text-muted-foreground block text-xs leading-snug">
                                {preset.text}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <div className="space-y-2">
                    <Label htmlFor="onb-tone">
                      Cara bicara bisnis Anda{" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </Label>
                    <Textarea
                      aria-describedby={
                        errors.toneOfVoice ? "onb-tone-error" : "onb-tone-hint"
                      }
                      aria-invalid={Boolean(errors.toneOfVoice)}
                      id="onb-tone"
                      placeholder="Contoh: Jelas, sopan, langsung ke inti, dan hindari janji berlebihan."
                      required
                      {...register("toneOfVoice")}
                    />
                    <p
                      className="text-muted-foreground text-xs"
                      id="onb-tone-hint"
                    >
                      Anda bisa mengubah kalimat di atas agar sesuai dengan
                      karakter usaha Anda.
                    </p>
                    {errors.toneOfVoice ? (
                      <p className="text-destructive text-xs" id="onb-tone-error">
                        {errors.toneOfVoice.message}
                      </p>
                    ) : null}
                  </div>

                  <Controller
                    control={control}
                    name="primaryChannels"
                    render={({ field }) => (
                      <fieldset className="space-y-2.5">
                        <legend className="text-sm font-medium">
                          Kanal komunikasi utama{" "}
                          <span aria-hidden="true" className="text-destructive">
                            *
                          </span>
                        </legend>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {PRIMARY_CHANNELS.map((channel) => {
                            const checked = field.value.includes(channel.value);
                            return (
                              <label
                                className={cn(
                                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
                                  checked
                                    ? "border-ring bg-secondary"
                                    : "border-border bg-secondary/40 hover:bg-secondary/70",
                                )}
                                htmlFor={`channel-${channel.value}`}
                                key={channel.value}
                              >
                                <input
                                  checked={checked}
                                  className="accent-primary mt-1 size-4 shrink-0"
                                  id={`channel-${channel.value}`}
                                  onChange={(event) => {
                                    if (event.target.checked) {
                                      field.onChange([
                                        ...field.value,
                                        channel.value,
                                      ]);
                                    } else {
                                      field.onChange(
                                        field.value.filter(
                                          (item) => item !== channel.value,
                                        ),
                                      );
                                    }
                                  }}
                                  type="checkbox"
                                />
                                <span className="space-y-0.5">
                                  <span className="block text-sm font-medium">
                                    {channel.label}
                                  </span>
                                  <span className="text-muted-foreground block text-xs">
                                    {channel.description}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        {errors.primaryChannels ? (
                          <p className="text-destructive text-xs">
                            {errors.primaryChannels.message}
                          </p>
                        ) : null}
                      </fieldset>
                    )}
                  />

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="onb-email">Email bisnis resmi</Label>
                      <Input
                        aria-describedby={
                          errors.businessEmail ? "onb-email-error" : undefined
                        }
                        aria-invalid={Boolean(errors.businessEmail)}
                        autoCapitalize="none"
                        autoComplete="email"
                        autoCorrect="off"
                        className="h-11 md:h-10"
                        enterKeyHint="next"
                        id="onb-email"
                        placeholder="halo@perusahaan.id"
                        spellCheck={false}
                        type="email"
                        {...register("businessEmail")}
                      />
                      {errors.businessEmail ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-email-error"
                        >
                          {errors.businessEmail.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="onb-phone">
                        Nomor WhatsApp / telepon
                      </Label>
                      <Input
                        aria-describedby={
                          errors.businessPhone ? "onb-phone-error" : undefined
                        }
                        aria-invalid={Boolean(errors.businessPhone)}
                        autoComplete="tel"
                        className="h-11 md:h-10"
                        enterKeyHint="done"
                        id="onb-phone"
                        inputMode="tel"
                        placeholder="+6281200000000"
                        type="tel"
                        {...register("businessPhone")}
                      />
                      {errors.businessPhone ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-phone-error"
                        >
                          {errors.businessPhone.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="onb-primary-color">Warna utama</Label>
                      <div className="flex items-center gap-2">
                        <input
                          aria-label="Pilih warna utama"
                          className="border-border bg-card h-11 w-11 shrink-0 cursor-pointer rounded-lg border p-1 md:h-10 md:w-10"
                          onChange={(event) =>
                            setValue("primaryColor", event.target.value, {
                              shouldValidate: true,
                              shouldDirty: true,
                            })
                          }
                          type="color"
                          value={resolvedPrimaryColor}
                        />
                        <Input
                          aria-describedby={
                            errors.primaryColor
                              ? "onb-primary-color-error"
                              : "onb-primary-color-hint"
                          }
                          aria-invalid={Boolean(errors.primaryColor)}
                          className="h-11 font-mono md:h-10"
                          id="onb-primary-color"
                          placeholder="#171717"
                          {...register("primaryColor")}
                        />
                      </div>
                      <p
                        className="text-muted-foreground text-xs"
                        id="onb-primary-color-hint"
                      >
                        Klik kotak warna untuk memilih langsung, atau ketik kode
                        warnanya.
                      </p>
                      {errors.primaryColor ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-primary-color-error"
                        >
                          {errors.primaryColor.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="onb-accent-color">Warna tambahan</Label>
                      <div className="flex items-center gap-2">
                        <input
                          aria-label="Pilih warna tambahan"
                          className="border-border bg-card h-11 w-11 shrink-0 cursor-pointer rounded-lg border p-1 md:h-10 md:w-10"
                          onChange={(event) =>
                            setValue("accentColor", event.target.value, {
                              shouldValidate: true,
                              shouldDirty: true,
                            })
                          }
                          type="color"
                          value={resolvedAccentColor}
                        />
                        <Input
                          aria-describedby={
                            errors.accentColor
                              ? "onb-accent-color-error"
                              : "onb-accent-color-hint"
                          }
                          aria-invalid={Boolean(errors.accentColor)}
                          className="h-11 font-mono md:h-10"
                          id="onb-accent-color"
                          placeholder="#b91c1c"
                          {...register("accentColor")}
                        />
                      </div>
                      <p
                        className="text-muted-foreground text-xs"
                        id="onb-accent-color-hint"
                      >
                        Dipakai sebagai aksen pendukung pada materi promosi.
                      </p>
                      {errors.accentColor ? (
                        <p
                          className="text-destructive text-xs"
                          id="onb-accent-color-error"
                        >
                          {errors.accentColor.message}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {stepIndex === 3 ? (
                <div className="space-y-6">
                  <div className="border-border divide-border divide-y rounded-xl border">
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">
                          1. Info Bisnis
                        </h3>
                        <Button
                          className="min-h-9"
                          onClick={() => moveFocusToStepHeading(0)}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          Ubah
                        </Button>
                      </div>
                      <dl className="grid gap-3 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Nama Usaha
                          </dt>
                          <dd className="font-medium">
                            {watchedValues.name || "-"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Bidang Usaha & Jumlah Tim
                          </dt>
                          <dd>
                            {getIndustryLabel(watchedValues.industry)} (
                            {getCompanySizeLabel(watchedValues.companySize)})
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Alamat Situs Web
                          </dt>
                          <dd className="break-all text-xs">
                            {watchedValues.websiteUrl || "Belum diisi"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Lokasi
                          </dt>
                          <dd>{watchedValues.location || "Belum diisi"}</dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-muted-foreground text-xs">
                            Deskripsi Singkat
                          </dt>
                          <dd className="leading-relaxed">
                            {watchedValues.bio || "-"}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">
                          2. Produk & Info Penting
                        </h3>
                        <Button
                          className="min-h-9"
                          onClick={() => moveFocusToStepHeading(1)}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          Ubah
                        </Button>
                      </div>
                      <dl className="space-y-3 text-sm">
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Target Pembeli Utama
                          </dt>
                          <dd className="leading-relaxed">
                            {watchedValues.targetAudience || "-"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Produk / Layanan Utama
                          </dt>
                          <dd className="leading-relaxed">
                            {watchedValues.primaryProduct || "-"}
                          </dd>
                        </div>
                        {watchedValues.pricingInfo ? (
                          <div>
                            <dt className="text-muted-foreground text-xs">
                              Informasi Harga
                            </dt>
                            <dd>{watchedValues.pricingInfo}</dd>
                          </div>
                        ) : null}
                        {watchedValues.operationalHours ? (
                          <div>
                            <dt className="text-muted-foreground text-xs">
                              Jam Operasional
                            </dt>
                            <dd>{watchedValues.operationalHours}</dd>
                          </div>
                        ) : null}
                        {watchedAdditionalFacts.length > 0 ? (
                          <div>
                            <dt className="text-muted-foreground text-xs">
                              Info Tambahan ({watchedAdditionalFacts.length})
                            </dt>
                            <dd className="mt-1 space-y-1">
                              {watchedAdditionalFacts.map((fact, idx) => (
                                <div
                                  className="text-xs leading-relaxed"
                                  key={`${fact.category}-${fact.key}-${idx}`}
                                >
                                  <span className="font-medium">
                                    {getFactCategoryLabel(
                                      fact.category ?? "faq",
                                    )}{" "}
                                    ({formatFactKeyLabel(fact.key ?? "")}):
                                  </span>{" "}
                                  {fact.value}
                                </div>
                              ))}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>

                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">
                          3. Gaya Bahasa, Kanal & Kontak
                        </h3>
                        <Button
                          className="min-h-9"
                          onClick={() => moveFocusToStepHeading(2)}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          Ubah
                        </Button>
                      </div>
                      <dl className="grid gap-3 text-sm sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <dt className="text-muted-foreground text-xs">
                            Cara Bicara Bisnis
                          </dt>
                          <dd className="leading-relaxed">
                            {watchedValues.toneOfVoice}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Kanal Utama
                          </dt>
                          <dd className="mt-1 flex flex-wrap gap-1.5">
                            {watchedChannels.map((channel) => (
                              <Badge key={channel} variant="secondary">
                                {getChannelLabel(channel)}
                              </Badge>
                            ))}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground text-xs">
                            Kontak Bisnis
                          </dt>
                          <dd className="space-y-0.5 text-xs">
                            <div>
                              Email:{" "}
                              {watchedValues.businessEmail || "Belum diisi"}
                            </div>
                            <div>
                              WhatsApp/Telp:{" "}
                              {watchedValues.businessPhone || "Belum diisi"}
                            </div>
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-muted-foreground text-xs">
                            Warna Merek
                          </dt>
                          <dd className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="border-border size-4 rounded border"
                                style={{
                                  backgroundColor: resolvedPrimaryColor,
                                }}
                              />
                              Utama: {resolvedPrimaryColor}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="border-border size-4 rounded border"
                                style={{
                                  backgroundColor: resolvedAccentColor,
                                }}
                              />
                              Tambahan: {resolvedAccentColor}
                            </span>
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <label className="bg-secondary/60 flex min-h-11 cursor-pointer items-start gap-3 rounded-xl p-4 text-sm sm:p-5">
                    <input
                      className="accent-primary mt-1 size-4 shrink-0"
                      type="checkbox"
                      {...register("approveAutoReply")}
                    />
                    <span>
                      <span className="font-medium">
                        Aktifkan balas otomatis untuk pertanyaan umum (opsional)
                      </span>
                      <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
                        Pertanyaan umum seperti jam buka dan info dasar akan
                        dijawab otomatis. Pertanyaan soal harga khusus,
                        penawaran, atau jadwal rapat disimpan sebagai draf untuk
                        Anda periksa. Keluhan atau masalah penting langsung
                        diteruskan kepada Anda. Aturan ini bisa diubah kapan
                        saja di Pengaturan.
                      </span>
                    </span>
                  </label>
                </div>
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
