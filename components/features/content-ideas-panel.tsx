"use client";

import Link from "next/link";
import { useState } from "react";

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
import type { ContentIdea } from "@/lib/agents/content-ideas";
import { getChannelDisplayLabel } from "@/lib/validations/content";

const IDEA_STEPS: ThinkingStep[] = [
  {
    label: "Memeriksa performa tautan & fakta",
    detail: "Menggabungkan data klik /r/[code] dengan fakta Brand Hub",
    ms: 1200,
  },
  {
    label: "Menyusun 3 ide konten di Gemini",
    detail: "Menyiapkan judul, caption awal, dan dasar rekomendasinya",
    ms: 2400,
  },
];

export function ContentIdeasPanel() {
  const [ideas, setIdeas] = useState<ContentIdea[] | null>(null);
  const [mode, setMode] = useState("");
  const [saved, setSaved] = useState<number[]>([]);
  const [busy, setBusy] = useState<"ideas" | number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function post<T>(url: string, body?: object) {
    setError(null);
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as
      | (T & { error?: string })
      | null;
    if (!response?.ok || !data) {
      setError(data?.error ?? "Permintaan gagal. Coba lagi.");
      return null;
    }
    return data;
  }

  async function suggest() {
    setBusy("ideas");
    const data = await post<{ ideas: ContentIdea[]; mode: string }>(
      "/api/analytics/ideas",
    );
    setBusy(null);
    if (!data) return;
    setIdeas(data.ideas);
    setMode(data.mode);
    setSaved([]);
  }

  async function createDraft(idea: ContentIdea, index: number) {
    setBusy(index);
    const data = await post<{ draft: unknown }>("/api/content", {
      channel: idea.channel,
      caption: idea.caption,
    });
    setBusy(null);
    if (data) setSaved((current) => [...current, index]);
  }

  return (
    <section className="space-y-3">
      <AgentThinkingSwitch
        active={busy === "ideas"}
        steps={IDEA_STEPS}
        title="Menyusun 3 saran konten berikutnya"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Saran konten berikutnya</h3>
          <div className="flex flex-wrap items-center gap-2">
            {ideas ? (
              <Badge variant="outline">
                {mode === "agent_gemini" ? "Gemini AI" : "Disusun dari fakta"}
              </Badge>
            ) : null}
            <Button
              className="min-h-11 sm:min-h-8"
              disabled={busy !== null}
              onClick={() => void suggest()}
              size="sm"
              type="button"
              variant="outline"
            >
              Sarankan 3 konten
            </Button>
          </div>
        </div>
      </AgentThinkingSwitch>
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
      {!ideas ? (
        <p className="text-muted-foreground text-sm">
          Ide disusun dari performa tautan atribusi dan fakta Brand Hub.
        </p>
      ) : ideas.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Fakta layanan atau harga belum cukup untuk menyusun ide.{" "}
          <Link className="text-primary underline" href="/brand-hub/facts">
            Lengkapi Brand Hub
          </Link>
          .
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {ideas.map((idea, index) => (
            <Card key={`${index}-${idea.title}`}>
              <CardHeader>
                <CardTitle className="text-base">{idea.title}</CardTitle>
                <CardDescription>
                  {getChannelDisplayLabel(idea.channel)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm leading-relaxed break-words">
                  {idea.caption}
                </p>
                <p className="text-muted-foreground text-xs break-words">
                  Dasar: {idea.basis}
                </p>
                {saved.includes(index) ? (
                  <Button
                    className="min-h-11 sm:min-h-9"
                    nativeButton={false}
                    render={<Link href="/studio" />}
                    size="sm"
                    variant="secondary"
                  >
                    Draf dibuat, buka Studio
                  </Button>
                ) : (
                  <Button
                    className="min-h-11 sm:min-h-9"
                    disabled={busy !== null}
                    onClick={() => void createDraft(idea, index)}
                    size="sm"
                    type="button"
                  >
                    {busy === index ? "Menyimpan..." : "Jadikan draf"}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
