"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  PencilEdit01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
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

  async function handleDeleteBrand() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/brands/${brand.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setDeleteError(data?.error ?? "Gagal menghapus data brand.");
        return;
      }

      const data = (await response.json()) as {
        nextActiveBrandId: string | null;
      };
      setDeleteDialogOpen(false);
      router.push(data.nextActiveBrandId ? "/dashboard" : "/onboarding");
      router.refresh();
    } catch {
      setDeleteError("Koneksi terputus saat menghapus data brand.");
    } finally {
      setDeleting(false);
    }
  }

  const primaryColorHex = brand.colors.primary ?? "#171717";
  const accentColorHex = brand.colors.accent ?? "#b91c1c";

  const selectClassName =
    "border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 flex h-11 w-full rounded-lg border px-3 text-base transition-colors outline-none focus-visible:ring-3 md:h-10 md:text-sm";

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
                  <select
                    aria-invalid={Boolean(errors.industry)}
                    className={selectClassName}
                    id="bh-industry"
                    {...register("industry")}
                  >
                    {COMPANY_INDUSTRIES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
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
                  <Input
                    aria-invalid={Boolean(errors.websiteUrl)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="h-11 md:h-10"
                    id="bh-website"
                    spellCheck={false}
                    type="url"
                    {...register("websiteUrl")}
                  />
                  {errors.websiteUrl ? (
                    <p className="text-destructive text-xs">
                      {errors.websiteUrl.message}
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
                  <dd className="mt-0.5 font-medium">{brand.name}</dd>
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
                <CardTitle>Penghapusan Data (UU PDP)</CardTitle>
                <CardDescription>
                  Hapus permanen brand ini beserta seluruh fakta, draf konten,
                  prospek, percakapan, token OAuth, dan trace terkait.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AlertDialog
                  onOpenChange={(nextOpen) => {
                    setDeleteDialogOpen(nextOpen);
                    if (!nextOpen) {
                      setDeleteConfirmText("");
                      setDeleteError(null);
                    }
                  }}
                  open={deleteDialogOpen}
                >
                  <AlertDialogTrigger
                    render={
                      <Button
                        className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                        size="sm"
                        type="button"
                        variant="destructive"
                      >
                        <HugeiconsIcon aria-hidden="true" icon={Delete02Icon} />
                        <span>Hapus Data Brand</span>
                      </Button>
                    }
                  />
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        Hapus permanen {brand.name}?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        Tindakan ini menghapus seluruh data operasional brand
                        di PostgreSQL (UU PDP) dan tidak dapat dibatalkan. Ketik{" "}
                        <strong className="text-foreground">{brand.name}</strong>{" "}
                        untuk mengonfirmasi.
                      </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="space-y-2">
                      <Label htmlFor="delete-brand-confirm">
                        Konfirmasi nama brand
                      </Label>
                      <Input
                        id="delete-brand-confirm"
                        onChange={(event) =>
                          setDeleteConfirmText(event.target.value)
                        }
                        placeholder={brand.name}
                        value={deleteConfirmText}
                      />
                      {deleteError ? (
                        <p className="text-destructive flex items-center gap-1.5 text-xs">
                          <HugeiconsIcon
                            aria-hidden="true"
                            className="size-3.5"
                            icon={Alert02Icon}
                          />
                          <span>{deleteError}</span>
                        </p>
                      ) : null}
                    </div>

                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={deleting}>
                        Batal
                      </AlertDialogCancel>
                      <AlertDialogAction
                        disabled={
                          deleting || deleteConfirmText.trim() !== brand.name
                        }
                        onClick={handleDeleteBrand}
                        type="button"
                        variant="destructive"
                      >
                        {deleting ? "Menghapus..." : "Hapus Permanen"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
