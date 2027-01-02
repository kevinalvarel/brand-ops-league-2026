"use client";

import { Controller, type UseFormReturn } from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/ui/agent-thinking-switch";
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
import { Textarea } from "@/components/ui/textarea";
import { type ThinkingStep } from "@/components/ui/thinking-step";
import type { SelectOption } from "@/lib/ui-labels";
import type { SimulateInboundInput } from "@/lib/validations/inbox";

interface InboxSimulatorCardProps {
  brandName: string | null;
  form: UseFormReturn<SimulateInboundInput>;
  classifySteps: ThinkingStep[];
  channelItems: SelectOption[];
  tierItems: SelectOption[];
  onClose: () => void;
  onSubmit: (values: SimulateInboundInput) => void;
}

export function InboxSimulatorCard({
  brandName,
  form,
  classifySteps,
  channelItems,
  tierItems,
  onClose,
  onSubmit,
}: InboxSimulatorCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Simulasi Pesan Masuk (Demo)</CardTitle>
        <CardDescription>
          Uji klasifikasi otomatis Aman, Sensitif, atau Berisiko terhadap fakta
          Brand Hub milik {brandName}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AgentThinkingSwitch
          active={form.formState.isSubmitting}
          steps={classifySteps}
          title="Inbox Agent sedang mengklasifikasikan pesan"
        >
          <form
            className="space-y-4"
            noValidate
            onSubmit={form.handleSubmit(onSubmit)}
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="sim-company">Nama perusahaan pengirim</Label>
                <Input
                  aria-invalid={Boolean(form.formState.errors.companyName)}
                  className="h-11 md:h-9"
                  id="sim-company"
                  placeholder="Contoh: PT Sejahtera Logistik"
                  {...form.register("companyName")}
                />
                {form.formState.errors.companyName ? (
                  <p className="text-destructive text-xs">
                    {form.formState.errors.companyName.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sim-channel">Kanal</Label>
                <Controller
                  control={form.control}
                  name="channel"
                  render={({ field }) => (
                    <Select
                      items={channelItems}
                      onValueChange={(value) => {
                        if (value !== null) {
                          field.onChange(value);
                        }
                      }}
                      value={field.value}
                    >
                      <SelectTrigger id="sim-channel" size="sm">
                        <SelectValue placeholder="Pilih kanal" />
                      </SelectTrigger>
                      <SelectContent>
                        {channelItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sim-tier">Mode klasifikasi</Label>
                <Controller
                  control={form.control}
                  name="presetTier"
                  render={({ field }) => (
                    <Select
                      items={tierItems}
                      onValueChange={(value) => {
                        if (value !== null) {
                          field.onChange(value);
                        }
                      }}
                      value={field.value}
                    >
                      <SelectTrigger id="sim-tier" size="sm">
                        <SelectValue placeholder="Pilih mode" />
                      </SelectTrigger>
                      <SelectContent>
                        {tierItems.map((item) => (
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

            <div className="space-y-1.5">
              <Label htmlFor="sim-message">Isi pesan pelanggan</Label>
              <Textarea
                aria-invalid={Boolean(form.formState.errors.message)}
                id="sim-message"
                placeholder="Contoh: Apakah ada harga khusus untuk kontrak rutin 12 ton/bulan?"
                {...form.register("message")}
              />
              {form.formState.errors.message ? (
                <p className="text-destructive text-xs">
                  {form.formState.errors.message.message}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                className="min-h-11 sm:min-h-9"
                onClick={onClose}
                size="sm"
                type="button"
                variant="ghost"
              >
                Batal
              </Button>
              <Button
                className="min-h-11 sm:min-h-9"
                disabled={form.formState.isSubmitting}
                size="sm"
                type="submit"
              >
                Kirim ke Simulasi Inbox
              </Button>
            </div>
          </form>
        </AgentThinkingSwitch>
      </CardContent>
    </Card>
  );
}

