"use client";

import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/ui/agent-thinking-switch";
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
import { Textarea } from "@/components/ui/textarea";
import { type ThinkingStep } from "@/components/ui/thinking-step";
import { toSelectItems } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import {
  COMPANY_INDUSTRIES,
  COMPANY_SIZES,
  type OnboardingInput,
} from "@/lib/validations/onboarding";

const INDUSTRY_ITEMS = toSelectItems(COMPANY_INDUSTRIES);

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

interface StepIdentityProps {
  control: Control<OnboardingInput>;
  register: UseFormRegister<OnboardingInput>;
  errors: FieldErrors<OnboardingInput>;
  companySize: OnboardingInput["companySize"] | undefined;
  extractingUrl: boolean;
  extractNotice: string | null;
  onExtractFromUrl: () => void;
}

export function StepIdentity({
  control,
  register,
  errors,
  companySize,
  extractingUrl,
  extractNotice,
  onExtractFromUrl,
}: StepIdentityProps) {
  return (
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
            aria-describedby={errors.name ? "onb-name-error" : undefined}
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
            <p className="text-destructive text-xs" id="onb-name-error">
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
                    errors.industry ? "onb-industry-error" : undefined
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
            <p className="text-destructive text-xs" id="onb-industry-error">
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
            const selected = companySize === size.value;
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
                  <span className="block text-sm font-medium">{size.label}</span>
                  <span className="text-muted-foreground block text-xs">
                    {size.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {errors.companySize ? (
          <p className="text-destructive text-xs">{errors.companySize.message}</p>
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
                  errors.websiteUrl ? "onb-website-error" : "onb-website-hint"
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
                onClick={onExtractFromUrl}
                size="sm"
                type="button"
                variant="outline"
              >
                Isi Otomatis dari Situs
              </Button>
            </div>
          </AgentThinkingSwitch>
          <p className="text-muted-foreground text-xs" id="onb-website-hint">
            Opsional. Masukkan alamat situs web usaha Anda agar data awal
            terisi otomatis.
          </p>
          {extractNotice ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              {extractNotice}
            </p>
          ) : null}
          {errors.websiteUrl ? (
            <p className="text-destructive text-xs" id="onb-website-error">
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
            <p className="text-destructive text-xs" id="onb-location-error">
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
          aria-describedby={errors.bio ? "onb-bio-error" : "onb-bio-hint"}
          aria-invalid={Boolean(errors.bio)}
          id="onb-bio"
          placeholder="Ceritakan bidang usaha, keunggulan, dan layanan yang Anda tawarkan."
          required
          {...register("bio")}
        />
        <p className="text-muted-foreground text-xs" id="onb-bio-hint">
          Minimal 10 karakter. Akan tampil di profil Pusat Data.
        </p>
        {errors.bio ? (
          <p className="text-destructive text-xs" id="onb-bio-error">
            {errors.bio.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}

