"use client";

import type { UseFormReturn } from "react-hook-form";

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
import { Textarea } from "@/components/ui/textarea";
import { type ThinkingStep } from "@/components/ui/thinking-step";
import type { ScrapeLeadsInput } from "@/lib/validations/leads";
import { CompanySearchPanel } from "../company-search-panel";

interface LeadsScrapeTabProps {
  form: UseFormReturn<ScrapeLeadsInput>;
  scrapeSteps: ThinkingStep[];
  scrapeSkipped: Array<{ url: string; reason: string }>;
  onSubmit: (values: ScrapeLeadsInput) => void;
}

export function LeadsScrapeTab({
  form,
  scrapeSteps,
  scrapeSkipped,
  onSubmit,
}: LeadsScrapeTabProps) {
  return (
    <div className="space-y-5">
      <CompanySearchPanel
        onPick={(urls) => {
          form.setValue("urlsText", urls.join("\n"), {
            shouldValidate: true,
          });
          form.setFocus("urlsText");
        }}
      />
      <Card>
        <CardHeader>
          <CardTitle>Ekstrak Kontak Publik Situs Perusahaan</CardTitle>
          <CardDescription>
            Safe Scraper memvalidasi DNS untuk mencegah SSRF (menolak IP privat,
            loopback, dan metadata cloud), mematuhi{" "}
            <code className="font-mono">robots.txt</code>, serta menyimpan{" "}
            <code className="font-mono">source_url</code> pada tiap prospek.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AgentThinkingSwitch
            active={form.formState.isSubmitting}
            steps={scrapeSteps}
            title="Safe Scraper & AI sedang memproses URL"
          >
            <form
              className="space-y-4"
              noValidate
              onSubmit={form.handleSubmit(onSubmit)}
            >
              <div className="space-y-1.5">
                <Label htmlFor="scrape-urls">
                  Daftar URL target (1 sampai 5 URL, pisahkan per baris)
                </Label>
                <Textarea
                  aria-invalid={Boolean(form.formState.errors.urlsText)}
                  className="min-h-28 font-mono text-xs"
                  id="scrape-urls"
                  placeholder={
                    "https://perusahaan-target.id/kontak\nhttps://mitra-b2b.co.id"
                  }
                  {...form.register("urlsText")}
                />
                {form.formState.errors.urlsText ? (
                  <p className="text-destructive text-xs">
                    {form.formState.errors.urlsText.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="scrape-keywords">
                  Kata kunci ICP tambahan (opsional)
                </Label>
                <Input
                  className="h-11 md:h-9"
                  id="scrape-keywords"
                  placeholder="Contoh: distributor, manufaktur, kargo, gudang"
                  {...form.register("icpKeywords")}
                />
              </div>

              <div className="flex justify-end">
                <Button
                  className="min-h-11 sm:min-h-9"
                  disabled={form.formState.isSubmitting}
                  size="sm"
                  type="submit"
                >
                  Jalankan Safe Scraper
                </Button>
              </div>
            </form>
          </AgentThinkingSwitch>

          {scrapeSkipped.length > 0 ? (
            <div className="border-border mt-5 space-y-2 rounded-xl border p-4 text-xs">
              <p className="font-medium">
                URL yang dilewati atau diblokir ({scrapeSkipped.length}):
              </p>
              <ul className="text-muted-foreground space-y-1">
                {scrapeSkipped.map((item) => (
                  <li className="font-mono" key={item.url}>
                    {item.url}: {item.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

