"use client";

import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Controller,
  type Control,
  type FieldArrayWithId,
  type FieldErrors,
  type UseFieldArrayAppend,
  type UseFieldArrayRemove,
  type UseFormRegister,
} from "react-hook-form";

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
import { toSelectItems } from "@/lib/ui-labels";
import {
  FACT_CATEGORIES,
  type OnboardingInput,
} from "@/lib/validations/onboarding";

const FACT_CATEGORY_ITEMS = toSelectItems(FACT_CATEGORIES);

interface StepFactsProps {
  control: Control<OnboardingInput>;
  register: UseFormRegister<OnboardingInput>;
  errors: FieldErrors<OnboardingInput>;
  fields: FieldArrayWithId<OnboardingInput, "additionalFacts">[];
  append: UseFieldArrayAppend<OnboardingInput, "additionalFacts">;
  remove: UseFieldArrayRemove;
}

export function StepFacts({
  control,
  register,
  errors,
  fields,
  append,
  remove,
}: StepFactsProps) {
  return (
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
            errors.targetAudience ? "onb-icp-error" : "onb-icp-hint"
          }
          aria-invalid={Boolean(errors.targetAudience)}
          id="onb-icp"
          placeholder="Contoh: Pemilik toko grosir atau manajer pembelian pabrik yang butuh pengiriman rutin antar-kota."
          required
          {...register("targetAudience")}
        />
        <p className="text-muted-foreground text-xs" id="onb-icp-hint">
          Dipakai sebagai acuan saat mencari calon klien dan menulis konten
          promosi.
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
            errors.primaryProduct ? "onb-product-error" : "onb-product-hint"
          }
          aria-invalid={Boolean(errors.primaryProduct)}
          id="onb-product"
          placeholder="Contoh: Pengiriman kargo rutin antar-kota dengan estimasi tiba 1 sampai 2 hari kerja."
          required
          {...register("primaryProduct")}
        />
        <p className="text-muted-foreground text-xs" id="onb-product-hint">
          Otomatis disimpan di Pusat Data pada bagian Layanan.
        </p>
        {errors.primaryProduct ? (
          <p className="text-destructive text-xs" id="onb-product-error">
            {errors.primaryProduct.message}
          </p>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="onb-pricing">Informasi harga atau paket awal</Label>
          <Textarea
            aria-describedby={
              errors.pricingInfo ? "onb-pricing-error" : "onb-pricing-hint"
            }
            aria-invalid={Boolean(errors.pricingInfo)}
            id="onb-pricing"
            placeholder="Contoh: Mulai Rp 4.200/kg untuk pengiriman minimal 250 kg."
            {...register("pricingInfo")}
          />
          <p className="text-muted-foreground text-xs" id="onb-pricing-hint">
            Opsional. Otomatis disimpan di Pusat Data pada bagian Harga.
          </p>
          {errors.pricingInfo ? (
            <p className="text-destructive text-xs" id="onb-pricing-error">
              {errors.pricingInfo.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="onb-hours">Jam operasional layanan</Label>
          <Input
            aria-describedby={
              errors.operationalHours ? "onb-hours-error" : "onb-hours-hint"
            }
            aria-invalid={Boolean(errors.operationalHours)}
            className="h-11 md:h-10"
            enterKeyHint="next"
            id="onb-hours"
            placeholder="Contoh: Senin sampai Sabtu, 08.00 sampai 18.00 WIB"
            {...register("operationalHours")}
          />
          <p className="text-muted-foreground text-xs" id="onb-hours-hint">
            Opsional. Dipakai untuk menjawab pertanyaan umum pelanggan secara
            otomatis.
          </p>
          {errors.operationalHours ? (
            <p className="text-destructive text-xs" id="onb-hours-error">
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
              Tambahkan hingga 5 info seperti garansi, wilayah jangkauan, atau
              syarat layanan.
            </p>
          </div>
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={fields.length >= 5}
            onClick={() => append({ category: "faq", key: "", value: "" })}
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
            Belum ada info tambahan. Anda bisa menambah atau mengubahnya kapan
            saja di menu Pusat Data.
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
                    <Label htmlFor={`fact-cat-${index}`}>Kategori</Label>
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
                            aria-invalid={Boolean(rowError?.category)}
                            className="bg-card"
                            id={`fact-cat-${index}`}
                          >
                            <SelectValue placeholder="Pilih kategori" />
                          </SelectTrigger>
                          <SelectContent>
                            {FACT_CATEGORIES.map((cat) => (
                              <SelectItem key={cat.value} value={cat.value}>
                                {cat.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor={`fact-key-${index}`}>Judul info</Label>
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
                    <Label htmlFor={`fact-val-${index}`}>Penjelasan</Label>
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
                      <HugeiconsIcon aria-hidden="true" icon={Delete02Icon} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

