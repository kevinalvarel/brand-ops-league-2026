"use client";

import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  type OnboardingInput,
  PRIMARY_CHANNELS,
  TONE_PRESETS,
} from "@/lib/validations/onboarding";

interface StepVoiceProps {
  control: Control<OnboardingInput>;
  register: UseFormRegister<OnboardingInput>;
  setValue: UseFormSetValue<OnboardingInput>;
  errors: FieldErrors<OnboardingInput>;
  toneOfVoice: string | undefined;
  resolvedPrimaryColor: string;
  resolvedAccentColor: string;
}

export function StepVoice({
  control,
  register,
  setValue,
  errors,
  toneOfVoice,
  resolvedPrimaryColor,
  resolvedAccentColor,
}: StepVoiceProps) {
  return (
    <div className="space-y-6">
      <fieldset className="space-y-2.5">
        <legend className="text-sm font-medium">
          Pilih contoh gaya bahasa (opsional)
        </legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {TONE_PRESETS.map((preset) => {
            const isSelected = toneOfVoice === preset.text;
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
        <p className="text-muted-foreground text-xs" id="onb-tone-hint">
          Anda bisa mengubah kalimat di atas agar sesuai dengan karakter usaha
          Anda.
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
                          field.onChange([...field.value, channel.value]);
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
            <p className="text-destructive text-xs" id="onb-email-error">
              {errors.businessEmail.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="onb-phone">Nomor WhatsApp / telepon</Label>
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
            <p className="text-destructive text-xs" id="onb-phone-error">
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
            Klik kotak warna untuk memilih langsung, atau ketik kode warnanya.
          </p>
          {errors.primaryColor ? (
            <p className="text-destructive text-xs" id="onb-primary-color-error">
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
            <p className="text-destructive text-xs" id="onb-accent-color-error">
              {errors.accentColor.message}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

