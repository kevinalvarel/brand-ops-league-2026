"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckmarkCircle02Icon,
  PencilEdit01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/features/agent-thinking-switch";
import { type ThinkingStep } from "@/components/features/thinking-step";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import type { AccessibleBrand } from "@/lib/auth/types";
import { cn } from "@/lib/utils";
import {
  brandProfileUpdateSchema,
  type BrandProfileUpdateInput,
} from "@/lib/validations/brand";
import {
  COMPANY_INDUSTRIES,
  COMPANY_INDUSTRY_VALUES,
  COMPANY_SIZES,
  COMPANY_SIZE_VALUES,
  type CompanyIndustryValue,
  type CompanySizeValue,
  getChannelLabel,
  getCompanySizeLabel,
  getIndustryLabel,
  PRIMARY_CHANNEL_VALUES,
  PRIMARY_CHANNELS,
  type PrimaryChannelValue,
} from "@/lib/validations/onboarding";

const EXTRACT_URL_STEPS: ThinkingStep[] = [
  {
    label: "Validasi anti-SSRF & robots.txt",
    detail: "Memeriksa keamanan URL publik via /scraper",
    ms: 1200,
  },
  {
    label: "Mengekstrak profil perusahaan",
    detail: "Menyusun ringkasan dan kontak resmi via Gemini AI",
    ms: 2400,
  },
];

function toFormValues(brand: AccessibleBrand): BrandProfileUpdateInput {
  const industry = (COMPANY_INDUSTRY_VALUES as readonly string[]).includes(
    brand.industry ?? ""
  )
    ? (brand.industry as CompanyIndustryValue)
    : "logistik_distribusi";

  const companySize = (COMPANY_SIZE_VALUES as readonly string[]).includes(
    brand.companySize ?? ""
  )
    ? (brand.companySize as CompanySizeValue)
    : "11-50";

  const channels = brand.primaryChannels.filter(
    (c): c is PrimaryChannelValue =>
      (PRIMARY_CHANNEL_VALUES as readonly string[]).includes(c)
  );

  return {
    name: brand.name,
    industry,
    companySize,
    websiteUrl: brand.websiteUrl ?? "",
    logoUrl: brand.logoUrl ?? "",
    location: brand.location ?? "",
    bio: brand.bio ?? "",
    targetAudience: brand.targetAudience ?? "",
    toneOfVoice: brand.toneOfVoice ?? "",
    primaryColor: brand.colors.primary ?? "#171717",
    accentColor: brand.colors.accent ?? "#b91c1c",
    primaryChannels:
      channels.length > 0 ? channels : ["linkedin", "whatsapp"],
    businessEmail: brand.businessEmail ?? "",
    businessPhone: brand.businessPhone ?? "",
  };
}

export function BrandHubProfileView({
  brand: initialBrand,
  justOnboarded,
}: {
  brand: AccessibleBrand;
  justOnboarded: boolean;
}) {
  const router = useRouter();
  const [brand, setBrand] = useState<AccessibleBrand>(initialBrand);
  const [editing, setEditing] = useState(false);
  const [showOnboardBanner, setShowOnboardBanner] = useState(justOnboarded);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [extractingUrl, setExtractingUrl] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BrandProfileUpdateInput>({
    resolver: zodResolver(brandProfileUpdateSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: toFormValues(initialBrand),
  });

  const watchedColors = useWatch({
    control,
    name: ["primaryColor", "accentColor"],
  });

  function handleStartEdit() {
    reset(toFormValues(brand));
    setServerError(null);
    setSaveFeedback(null);
    setEditing(true);
  }

  async function handleExtractFromUrl() {
    const rawUrl = (getValues("websiteUrl") ?? "").trim();
    if (!rawUrl) {
      setServerError("Isi URL situs web perusahaan terlebih dahulu.");
      return;
    }
    setExtractingUrl(true);
    setServerError(null);
    setSaveFeedback(null);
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
          industry: CompanyIndustryValue;
          bio: string;
          targetAudience: string;
          businessEmail: string;
          businessPhone: string;
        };
        mode?: string;
      } | null;

      if (!response.ok || !data?.profile) {
        setServerError(data?.error ?? "Gagal mengekstrak profil dari URL.");
        return;
      }

      setValue("name", data.profile.name, { shouldValidate: true });
      setValue("industry", data.profile.industry, { shouldValidate: true });
      setValue("bio", data.profile.bio, { shouldValidate: true });
      setValue("targetAudience", data.profile.targetAudience, {
        shouldValidate: true,
      });
      if (data.profile.businessEmail) {
        setValue("businessEmail", data.profile.businessEmail);
      }
      if (data.profile.businessPhone) {
        setValue("businessPhone", data.profile.businessPhone);
      }
      setSaveFeedback(
        `Kandidat profil berhasil diimpor dari situs (${data.mode === "agent_gemini" ? "Gemini AI" : "Fallback"}). Klik Simpan Perubahan untuk menerapkan.`,
      );
    } catch {
      setServerError("Koneksi terputus saat mengekstrak URL.");
    } finally {
      setExtractingUrl(false);
    }
  }

  async function onSubmit(values: BrandProfileUpdateInput) {
    setServerError(null);
    setSaveFeedback(null);
    try {
      const response = await fetch(`/api/brands/${brand.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setServerError(
          data?.error ?? "Gagal memperbarui profil perusahaan."
        );
        return;
      }

      const data = (await response.json()) as { brand: AccessibleBrand };
      setBrand(data.brand);
      setEditing(false);
      setSaveFeedback("Profil perusahaan berhasil diperbarui.");
      router.refresh();
    } catch {
      setServerError("Koneksi terputus. Perubahan profil belum tersimpan.");
    }
  }

  const primaryColorHex = brand.colors.primary ?? "#171717";
  const accentColorHex = brand.colors.accent ?? "#b91c1c";

  const industryItems = COMPANY_INDUSTRIES.map((item) => ({
    value: item.value,
    label: item.label,
  }));

  return (
    <div className="space-y-6">
      <div aria-live="polite" className="space-y-3">
        {showOnboardBanner ? (
          <div className="border-border bg-muted/40 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <HugeiconsIcon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
                icon={CheckmarkCircle02Icon}
              />
              <div className="space-y-0.5">
                <p className="text-sm font-medium">
                  Data perusahaan dan fakta awal sudah tersimpan di Brand Hub
                </p>
                <p className="text-muted-foreground text-xs">
                  Anda dapat meninjau ringkasan profil di bawah, melihat daftar
                  fakta di tab FAQ & fakta, atau mengecek keselarasan antar
                  kanal.
                </p>
              </div>
            </div>
            <Button
              className="min-h-9 shrink-0"
              onClick={() => setShowOnboardBanner(false)}
              size="sm"
              type="button"
              variant="ghost"
            >
              Tutup
            </Button>
          </div>
        ) : null}

        {saveFeedback ? (
          <div className="border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm">
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={CheckmarkCircle02Icon}
            />
            <span>{saveFeedback}</span>
          </div>
        ) : null}
      </div>

      {editing ? (
        <Card>
          <CardHeader>
            <CardTitle>Sunting Profil Perusahaan</CardTitle>
            <CardDescription>
              Perubahan profil akan langsung menjadi acuan seluruh modul
              BrandOps.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-5"
              noValidate
              onSubmit={handleSubmit(onSubmit)}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="bh-name">Nama perusahaan</Label>
                  <Input
                    aria-invalid={Boolean(errors.name)}
                    className="h-11 md:h-10"
                    id="bh-name"
                    {...register("name")}
                  />
                  {errors.name ? (
                    <p className="text-destructive text-xs">
                      {errors.name.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bh-industry">Industri</Label>
                  <Controller
                    control={control}
                    name="industry"
                    render={({ field }) => (
                      <Select
                        items={industryItems}
                        onValueChange={(value) => {
                          if (value !== null) {
                            field.onChange(value);
                          }
                        }}
                        value={field.value}
                      >
                        <SelectTrigger
                          aria-invalid={Boolean(errors.industry)}
                          id="bh-industry"
                        >
                          <SelectValue placeholder="Pilih industri" />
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
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Skala tim</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {COMPANY_SIZES.map((size) => (
                    <label
                      className="border-border flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm"
                      htmlFor={`bh-size-${size.value}`}
                      key={size.value}
                    >
                      <input
                        className="accent-primary size-4"
                        id={`bh-size-${size.value}`}
                        type="radio"
                        value={size.value}
                        {...register("companySize")}
                      />
                      <span>{size.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="bh-website">Situs web</Label>
                  <AgentThinkingSwitch
                    active={extractingUrl}
                    steps={EXTRACT_URL_STEPS}
                    title="Mengekstrak data dari situs"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        aria-invalid={Boolean(errors.websiteUrl)}
                        autoCapitalize="none"
                        autoCorrect="off"
                        className="h-11 flex-1 md:h-10"
                        id="bh-website"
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
                        Impor dari URL
                      </Button>
                    </div>
                  </AgentThinkingSwitch>
                  {errors.websiteUrl ? (
                    <p className="text-destructive text-xs">
                      {errors.websiteUrl.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bh-logo">URL logo</Label>
                  <Input
                    aria-invalid={Boolean(errors.logoUrl)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="h-11 md:h-10"
                    id="bh-logo"
                    placeholder="https://domainanda.com/logo.png"
                    spellCheck={false}
                    type="url"
                    {...register("logoUrl")}
                  />
                  {errors.logoUrl ? (
                    <p className="text-destructive text-xs">
                      {errors.logoUrl.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bh-location">Lokasi</Label>
                  <Input
                    aria-invalid={Boolean(errors.location)}
                    className="h-11 md:h-10"
                    id="bh-location"
                    {...register("location")}
                  />
                  {errors.location ? (
                    <p className="text-destructive text-xs">
                      {errors.location.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bh-bio">Deskripsi perusahaan</Label>
                <Textarea
                  aria-invalid={Boolean(errors.bio)}
                  id="bh-bio"
                  {...register("bio")}
                />
                {errors.bio ? (
                  <p className="text-destructive text-xs">
                    {errors.bio.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="bh-icp">Target klien ideal (ICP)</Label>
                <Textarea
                  aria-invalid={Boolean(errors.targetAudience)}
                  id="bh-icp"
                  {...register("targetAudience")}
                />
                {errors.targetAudience ? (
                  <p className="text-destructive text-xs">
                    {errors.targetAudience.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="bh-tone">Gaya bahasa</Label>
                <Textarea
                  aria-invalid={Boolean(errors.toneOfVoice)}
                  id="bh-tone"
                  {...register("toneOfVoice")}
                />
                {errors.toneOfVoice ? (
                  <p className="text-destructive text-xs">
                    {errors.toneOfVoice.message}
                  </p>
                ) : null}
              </div>

              <Controller
                control={control}
                name="primaryChannels"
                render={({ field }) => (
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">
                      Kanal komunikasi utama
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {PRIMARY_CHANNELS.map((channel) => {
                        const checked = field.value.includes(channel.value);
                        return (
                          <label
                            className={cn(
                              "border-border flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm sm:min-h-9",
                              checked && "border-primary bg-muted/50"
                            )}
                            htmlFor={`bh-ch-${channel.value}`}
                            key={channel.value}
                          >
                            <input
                              checked={checked}
                              className="accent-primary size-4"
                              id={`bh-ch-${channel.value}`}
                              onChange={(event) => {
                                if (event.target.checked) {
                                  field.onChange([
                                    ...field.value,
                                    channel.value,
                                  ]);
                                } else {
                                  field.onChange(
                                    field.value.filter(
                                      (item) => item !== channel.value
                                    )
                                  );
                                }
                              }}
                              type="checkbox"
                            />
                            <span>{channel.label}</span>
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

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="bh-email">Email bisnis</Label>
                  <Input
                    aria-invalid={Boolean(errors.businessEmail)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="h-11 md:h-10"
                    id="bh-email"
                    spellCheck={false}
                    type="email"
                    {...register("businessEmail")}
                  />
                  {errors.businessEmail ? (
                    <p className="text-destructive text-xs">
                      {errors.businessEmail.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bh-phone">WhatsApp / telepon bisnis</Label>
                  <Input
                    aria-invalid={Boolean(errors.businessPhone)}
                    className="h-11 md:h-10"
                    id="bh-phone"
                    type="tel"
                    {...register("businessPhone")}
                  />
                  {errors.businessPhone ? (
                    <p className="text-destructive text-xs">
                      {errors.businessPhone.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="bh-color-primary">Warna utama (hex)</Label>
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="border-border size-10 shrink-0 rounded-lg border"
                      style={{
                        backgroundColor: /^#[0-9a-fA-F]{6}$/.test(
                          watchedColors[0] ?? ""
                        )
                          ? watchedColors[0]
                          : "#171717",
                      }}
                    />
                    <Input
                      aria-invalid={Boolean(errors.primaryColor)}
                      className="h-11 font-mono md:h-10"
                      id="bh-color-primary"
                      {...register("primaryColor")}
                    />
                  </div>
                  {errors.primaryColor ? (
                    <p className="text-destructive text-xs">
                      {errors.primaryColor.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bh-color-accent">Warna aksen (hex)</Label>
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="border-border size-10 shrink-0 rounded-lg border"
                      style={{
                        backgroundColor: /^#[0-9a-fA-F]{6}$/.test(
                          watchedColors[1] ?? ""
                        )
                          ? watchedColors[1]
                          : "#b91c1c",
                      }}
                    />
                    <Input
                      aria-invalid={Boolean(errors.accentColor)}
                      className="h-11 font-mono md:h-10"
                      id="bh-color-accent"
                      {...register("accentColor")}
                    />
                  </div>
                  {errors.accentColor ? (
                    <p className="text-destructive text-xs">
                      {errors.accentColor.message}
                    </p>
                  ) : null}
                </div>
              </div>

              {serverError ? (
                <p className="text-destructive text-sm" role="alert">
                  {serverError}
                </p>
              ) : null}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  className="min-h-11 sm:min-h-9"
                  disabled={isSubmitting}
                  onClick={() => setEditing(false)}
                  type="button"
                  variant="outline"
                >
                  Batal
                </Button>
                <Button
                  className="min-h-11 sm:min-h-9"
                  disabled={isSubmitting}
                  type="submit"
                >
                  {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Identitas & Posisi Pasar</CardTitle>
                <CardDescription>
                  Ringkasan profil perusahaan yang tersimpan di PostgreSQL.
                </CardDescription>
              </div>
              <Button
                className="min-h-11 shrink-0 sm:min-h-9"
                onClick={handleStartEdit}
                size="sm"
                type="button"
                variant="outline"
              >
                <HugeiconsIcon aria-hidden="true" icon={PencilEdit01Icon} />
                <span>Sunting Profil</span>
              </Button>
            </CardHeader>
            <CardContent className="space-y-5">
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Nama Perusahaan
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-2 font-medium">
                  {brand.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      alt={`Logo ${brand.name}`}
                      className="size-8 rounded-md object-contain"
                      height={32}
                      src={brand.logoUrl}
                      width={32}
                    />
                  ) : null}
                  {brand.name}
                </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Bidang Industri
                  </dt>
                  <dd className="mt-0.5">{getIndustryLabel(brand.industry)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Skala Tim</dt>
                  <dd className="mt-0.5">
                    {getCompanySizeLabel(brand.companySize)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Lokasi</dt>
                  <dd className="mt-0.5">
                    {brand.location || "Belum diisi"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground text-xs">Situs Web</dt>
                  <dd className="mt-0.5 font-mono text-xs break-all">
                    {brand.websiteUrl || "Belum diisi"}
                  </dd>
                </div>
              </dl>

              <Separator />

              <div className="space-y-1.5">
                <h3 className="text-muted-foreground text-xs font-medium">
                  Deskripsi Perusahaan
                </h3>
                <p className="text-sm leading-relaxed">
                  {brand.bio || "Belum ada deskripsi perusahaan."}
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-muted-foreground text-xs font-medium">
                  Target Klien Ideal (ICP)
                </h3>
                <p className="text-sm leading-relaxed">
                  {brand.targetAudience || "Belum diisi."}
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-muted-foreground text-xs font-medium">
                  Gaya Bahasa Komunikasi
                </h3>
                <p className="text-sm leading-relaxed">
                  {brand.toneOfVoice || "Belum ditetapkan."}
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Kanal, Kontak & Identitas Visual</CardTitle>
                <CardDescription>
                  Acuan kanal terhubung, kontak resmi, dan warna brand.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <h3 className="text-muted-foreground text-xs font-medium">
                    Kanal Komunikasi Utama
                  </h3>
                  {brand.primaryChannels.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      Belum ada kanal dipilih.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {brand.primaryChannels.map((channel) => (
                        <Badge key={channel} variant="secondary">
                          {getChannelLabel(channel)}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <Separator />

                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground text-xs">
                      Email Bisnis
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs break-all">
                      {brand.businessEmail || "Belum diisi"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground text-xs">
                      WhatsApp / Telepon Bisnis
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs">
                      {brand.businessPhone || "Belum diisi"}
                    </dd>
                  </div>
                </dl>

                <Separator />

                <div className="space-y-2.5">
                  <h3 className="text-muted-foreground text-xs font-medium">
                    Warna Identitas
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="border-border flex items-center gap-2.5 rounded-lg border p-2.5">
                      <span
                        aria-hidden="true"
                        className="border-border size-6 shrink-0 rounded border"
                        style={{ backgroundColor: primaryColorHex }}
                      />
                      <div className="min-w-0">
                        <div className="text-muted-foreground text-[11px]">
                          Utama
                        </div>
                        <div className="truncate font-mono text-xs">
                          {primaryColorHex}
                        </div>
                      </div>
                    </div>

                    <div className="border-border flex items-center gap-2.5 rounded-lg border p-2.5">
                      <span
                        aria-hidden="true"
                        className="border-border size-6 shrink-0 rounded border"
                        style={{ backgroundColor: accentColorHex }}
                      />
                      <div className="min-w-0">
                        <div className="text-muted-foreground text-[11px]">
                          Aksen
                        </div>
                        <div className="truncate font-mono text-xs">
                          {accentColorHex}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="flex flex-wrap gap-2">
                  <Button
                    className="min-h-11 flex-1 sm:min-h-9"
                    nativeButton={false}
                    render={<Link href="/brand-hub/facts" />}
                    size="sm"
                    variant="outline"
                  >
                    Kelola FAQ & Fakta
                  </Button>
                  <Button
                    className="min-h-11 flex-1 sm:min-h-9"
                    nativeButton={false}
                    render={<Link href="/brand-hub/consistency" />}
                    size="sm"
                    variant="outline"
                  >
                    Cek Konsistensi
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Keamanan & Penghapusan Data</CardTitle>
                <CardDescription>
                  Koneksi token OAuth dan penghapusan data brand (UU PDP)
                  dikelola terpusat di halaman Pengaturan.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                  nativeButton={false}
                  render={<Link href="/settings" />}
                  size="sm"
                  variant="outline"
                >
                  Buka Pengaturan
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
