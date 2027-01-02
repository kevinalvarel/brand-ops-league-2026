"use client";

import type { UseFormRegister } from "react-hook-form";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatFactKeyLabel } from "@/lib/ui-labels";
import {
  getChannelLabel,
  getCompanySizeLabel,
  getFactCategoryLabel,
  getIndustryLabel,
  type OnboardingInput,
} from "@/lib/validations/onboarding";

interface StepReviewProps {
  values: Omit<Partial<OnboardingInput>, "additionalFacts">;
  channels: OnboardingInput["primaryChannels"];
  additionalFacts: Array<{
    category?: string;
    key?: string;
    value?: string;
  }>;
  resolvedPrimaryColor: string;
  resolvedAccentColor: string;
  register: UseFormRegister<OnboardingInput>;
  onJumpToStep: (index: number) => void;
}

export function StepReview({
  values,
  channels,
  additionalFacts,
  resolvedPrimaryColor,
  resolvedAccentColor,
  register,
  onJumpToStep,
}: StepReviewProps) {
  return (
    <div className="space-y-6">
      <div className="border-border divide-border divide-y rounded-xl border">
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">1. Info Bisnis</h3>
            <Button
              className="min-h-9"
              onClick={() => onJumpToStep(0)}
              size="sm"
              type="button"
              variant="ghost"
            >
              Ubah
            </Button>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground text-xs">Nama Usaha</dt>
              <dd className="font-medium">{values.name || "-"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">
                Bidang Usaha &amp; Jumlah Tim
              </dt>
              <dd>
                {getIndustryLabel(values.industry)} (
                {getCompanySizeLabel(values.companySize)})
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">
                Alamat Situs Web
              </dt>
              <dd className="break-all text-xs">
                {values.websiteUrl || "Belum diisi"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Lokasi</dt>
              <dd>{values.location || "Belum diisi"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground text-xs">
                Deskripsi Singkat
              </dt>
              <dd className="leading-relaxed">{values.bio || "-"}</dd>
            </div>
          </dl>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              2. Produk &amp; Info Penting
            </h3>
            <Button
              className="min-h-9"
              onClick={() => onJumpToStep(1)}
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
                {values.targetAudience || "-"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">
                Produk / Layanan Utama
              </dt>
              <dd className="leading-relaxed">
                {values.primaryProduct || "-"}
              </dd>
            </div>
            {values.pricingInfo ? (
              <div>
                <dt className="text-muted-foreground text-xs">
                  Informasi Harga
                </dt>
                <dd>{values.pricingInfo}</dd>
              </div>
            ) : null}
            {values.operationalHours ? (
              <div>
                <dt className="text-muted-foreground text-xs">
                  Jam Operasional
                </dt>
                <dd>{values.operationalHours}</dd>
              </div>
            ) : null}
            {additionalFacts.length > 0 ? (
              <div>
                <dt className="text-muted-foreground text-xs">
                  Info Tambahan ({additionalFacts.length})
                </dt>
                <dd className="mt-1 space-y-1">
                  {additionalFacts.map((fact, idx) => (
                    <div
                      className="text-xs leading-relaxed"
                      key={`${fact.category}-${fact.key}-${idx}`}
                    >
                      <span className="font-medium">
                        {getFactCategoryLabel(fact.category ?? "faq")} (
                        {formatFactKeyLabel(fact.key ?? "")}):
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
              3. Gaya Bahasa, Kanal &amp; Kontak
            </h3>
            <Button
              className="min-h-9"
              onClick={() => onJumpToStep(2)}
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
              <dd className="leading-relaxed">{values.toneOfVoice}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Kanal Utama</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {channels.map((channel) => (
                  <Badge key={channel} variant="secondary">
                    {getChannelLabel(channel)}
                  </Badge>
                ))}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Kontak Bisnis</dt>
              <dd className="space-y-0.5 text-xs">
                <div>Email: {values.businessEmail || "Belum diisi"}</div>
                <div>WhatsApp/Telp: {values.businessPhone || "Belum diisi"}</div>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground text-xs">Warna Merek</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="border-border size-4 rounded border"
                    style={{ backgroundColor: resolvedPrimaryColor }}
                  />
                  Utama: {resolvedPrimaryColor}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="border-border size-4 rounded border"
                    style={{ backgroundColor: resolvedAccentColor }}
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
            Pertanyaan umum seperti jam buka dan info dasar akan dijawab
            otomatis. Pertanyaan soal harga khusus, penawaran, atau jadwal rapat
            disimpan sebagai draf untuk Anda periksa. Keluhan atau masalah
            penting langsung diteruskan kepada Anda. Aturan ini bisa diubah
            kapan saja di Pengaturan.
          </span>
        </span>
      </label>
    </div>
  );
}

