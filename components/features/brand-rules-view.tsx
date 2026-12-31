"use client";

import { useState } from "react";

import { AgentThinkingSwitch } from "@/components/features/agent-thinking-switch";
import { type ThinkingStep } from "@/components/features/thinking-step";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BrandRuleItem } from "@/lib/rules/corrections";

const RULE_STEPS: ThinkingStep[] = [
  {
    label: "Membaca riwayat suntingan & penolakan",
    detail: "Mengumpulkan pola koreksi dari Persetujuan, Inbox, dan Leads",
    ms: 1100,
  },
  {
    label: "Merangkum usulan aturan di Gemini",
    detail: "Menyusun aturan ringkas beserta bukti koreksinya",
    ms: 2200,
  },
];

export function BrandRulesView({
  initialRules,
  correctionCount,
}: {
  initialRules: BrandRuleItem[];
  correctionCount: number;
}) {
  const [rules, setRules] = useState(initialRules);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const proposed = rules.filter((rule) => rule.status === "proposed");
  const active = rules.filter((rule) => rule.status === "active");

  async function send(method: "POST" | "PATCH", body?: object) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const response = await fetch("/api/brand-rules", {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      error?: string;
      rules?: BrandRuleItem[];
      added?: number;
    } | null;
    setBusy(false);
    if (!response?.ok || !data?.rules) {
      setError(data?.error ?? "Permintaan gagal. Coba lagi.");
      return;
    }
    setRules(data.rules);
    if (method === "POST") {
      setNotice(
        data.added
          ? `${data.added} usulan aturan baru.`
          : "Belum ada pola baru dari koreksi Anda.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Belajar dari koreksi</CardTitle>
          <CardDescription>
            {correctionCount > 0
              ? `${correctionCount >= 30 ? "30 atau lebih" : correctionCount} suntingan atau penolakan tercatat. Agen merangkum 30 yang terbaru menjadi usulan, dan usulan baru dipakai setelah Anda setujui.`
              : "Belum ada koreksi tercatat. Sunting draf di Persetujuan, Inbox, atau Lead Finder, atau tolak draf di Persetujuan dengan alasan, lalu kembali ke sini."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {correctionCount > 0 ? (
            <AgentThinkingSwitch
              active={busy}
              steps={RULE_STEPS}
              title="Menganalisis koreksi menjadi usulan aturan"
            >
              <Button
                className="min-h-11 sm:min-h-9"
                disabled={busy}
                onClick={() => void send("POST")}
                size="sm"
                type="button"
              >
                Usulkan aturan
              </Button>
            </AgentThinkingSwitch>
          ) : null}
          <p aria-live="polite" className="text-muted-foreground text-sm">
            {notice}
          </p>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          {proposed.length > 0 ? (
            <ul className="divide-border divide-y">
              {proposed.map((rule) => (
                <li className="space-y-2 py-3 first:pt-0" key={rule.id}>
                  <p className="text-sm font-medium break-words">
                    {rule.ruleText}
                  </p>
                  {rule.evidence.length > 0 ? (
                    <ul className="text-muted-foreground space-y-1 text-xs">
                      {rule.evidence.map((quote, index) => (
                        <li className="break-words" key={index}>
                          Dasar: {quote}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      className="min-h-11 sm:min-h-8"
                      disabled={busy}
                      onClick={() =>
                        void send("PATCH", {
                          ruleId: rule.id,
                          status: "active",
                        })
                      }
                      size="sm"
                      type="button"
                    >
                      Setujui
                    </Button>
                    <Button
                      className="min-h-11 sm:min-h-8"
                      disabled={busy}
                      onClick={() =>
                        void send("PATCH", {
                          ruleId: rule.id,
                          status: "dismissed",
                        })
                      }
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Abaikan
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Aturan aktif</CardTitle>
          <CardDescription>
            Dipakai saat agen menyusun rencana, variasi caption, balasan, dan
            outreach.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {active.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Belum ada aturan aktif.
            </p>
          ) : (
            <ul className="divide-border divide-y">
              {active.map((rule) => (
                <li
                  className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
                  key={rule.id}
                >
                  <p className="min-w-0 text-sm break-words">{rule.ruleText}</p>
                  <Button
                    aria-label={`Nonaktifkan aturan: ${rule.ruleText}`}
                    className="min-h-11 shrink-0 self-start sm:min-h-8 sm:self-auto"
                    disabled={busy}
                    onClick={() =>
                      void send("PATCH", {
                        ruleId: rule.id,
                        status: "dismissed",
                      })
                    }
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Nonaktifkan
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
