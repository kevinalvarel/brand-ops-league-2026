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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CompanyCandidate } from "@/lib/leads/discovery";

const MAX_PICKS = 5;

const DISCOVER_STEPS: ThinkingStep[] = [
  {
    label: "Menjalankan pencarian Google via Gemini",
    detail: "Menemukan situs perusahaan yang sesuai dengan kriteria ICP",
    ms: 2200,
  },
  {
    label: "Menyaring domain B2B relevan",
    detail: "Menyiapkan daftar URL kandidat untuk diperiksa Safe Scraper",
    ms: 1600,
  },
];

interface SearchResult {
  candidates: CompanyCandidate[];
  suggestionsHtml: string | null;
  sources: Array<{ title: string; uri: string }>;
}

export function CompanySearchPanel({
  onPick,
}: {
  onPick: (urls: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await fetch("/api/leads/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as
      | (SearchResult & {
          error?: string;
          fieldErrors?: Record<string, string[] | undefined>;
        })
      | null;
    setBusy(false);
    if (!response?.ok || !data?.candidates) {
      setError(
        Object.values(data?.fieldErrors ?? {})[0]?.[0] ??
          data?.error ??
          "Pencarian gagal. Coba lagi.",
      );
      return;
    }
    setPicked([]);
    setResult(data);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cari Perusahaan di Web</CardTitle>
        <CardDescription>
          Gemini mencari lewat Google Search. Alamat hasil pencarian belum
          diperiksa sampai Anda menjalankan Safe Scraper di bawah.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <AgentThinkingSwitch
          active={busy}
          steps={DISCOVER_STEPS}
          title="Mencari perusahaan B2B di web"
        >
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => void search(event)}
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="company-query">Perusahaan seperti apa</Label>
              <Input
                className="h-11 md:h-9"
                id="company-query"
                maxLength={200}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Contoh: distributor makanan di Surabaya"
                required
                value={query}
              />
            </div>
            <Button
              className="min-h-11 sm:min-h-9"
              disabled={busy}
              size="sm"
              type="submit"
            >
              Cari perusahaan
            </Button>
          </form>
        </AgentThinkingSwitch>
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
        {result?.candidates.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Tidak ada situs perusahaan baru yang ditemukan. Coba kriteria lain.
          </p>
        ) : null}
        {result && result.candidates.length > 0 ? (
          <div className="space-y-3">
            <ul className="space-y-2">
              {result.candidates.map((candidate) => (
                <li
                  className="border-border rounded-lg border"
                  key={candidate.url}
                >
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 p-3">
                    <input
                      checked={picked.includes(candidate.url)}
                      className="accent-primary mt-0.5 size-4 shrink-0"
                      disabled={
                        !picked.includes(candidate.url) &&
                        picked.length >= MAX_PICKS
                      }
                      onChange={(event) =>
                        setPicked((current) =>
                          event.target.checked
                            ? [...current, candidate.url]
                            : current.filter((url) => url !== candidate.url),
                        )
                      }
                      type="checkbox"
                    />
                    <span className="min-w-0 space-y-0.5 break-words">
                      <span className="block text-sm font-medium">
                        {candidate.name}
                      </span>
                      <span className="text-muted-foreground block font-mono text-xs break-all">
                        {candidate.url}
                      </span>
                      <span className="text-muted-foreground block text-xs">
                        {candidate.reason}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <Button
              className="min-h-11 sm:min-h-9"
              disabled={picked.length === 0}
              onClick={() => onPick(picked)}
              size="sm"
              type="button"
              variant="outline"
            >
              Masukkan {picked.length || ""} URL ke Safe Scraper (maksimal{" "}
              {MAX_PICKS})
            </Button>
          </div>
        ) : null}
        {result?.suggestionsHtml ? (
          // Sandboxed without scripts: the markup comes from a third party.
          <iframe
            className="h-16 w-full border-0"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={`<base target="_blank">${result.suggestionsHtml}`}
            title="Saran pencarian Google"
          />
        ) : null}
        {result && result.sources.length > 0 ? (
          <div className="text-xs">
            <p className="font-medium">Sumber</p>
            <ul className="flex flex-wrap gap-x-4">
              {result.sources.map((source, index) => (
                <li key={`${source.uri}-${index}`}>
                  <a
                    className="text-primary inline-flex min-h-11 items-center underline sm:min-h-8"
                    href={source.uri}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {source.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
