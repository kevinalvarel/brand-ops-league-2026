"use client";

import { useCallback, useEffect, useState } from "react";

import { AgentThinkingSwitch } from "@/components/features/agent-thinking-switch";
import { type ThinkingStep } from "@/components/features/thinking-step";
import { Badge } from "@/components/ui/badge";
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
import type { VideoState } from "@/lib/media/video-service";

const VIDEO_RATIO_ITEMS = [
  { value: "9:16", label: "9:16 (tegak)" },
  { value: "16:9", label: "16:9 (lebar)" },
];

const VIDEO_STEPS: ThinkingStep[] = [
  {
    label: "Menyiapkan arahan visual video",
    detail: "Menggabungkan caption draf dengan rasio pilihan",
    ms: 1500,
  },
  {
    label: "Merender video / storyboard",
    detail: "Status job diperiksa otomatis setiap 5 detik",
    ms: 8000,
  },
];

const STATUS_LABELS = {
  processing: "Sedang diproses",
  completed: "Selesai",
  failed: "Gagal",
  storyboard: "Storyboard",
} as const;

type VideoResult = { data: VideoState } | { error: string };

async function callVideo(url: string, init?: RequestInit): Promise<VideoResult> {
  const response = await fetch(url, { cache: "no-store", ...init }).catch(
    () => null,
  );
  const data = (await response?.json().catch(() => null)) as
    | (VideoState & { error?: string })
    | null;
  if (!response?.ok || !data?.mode) {
    return { error: data?.error ?? "Status video gagal dimuat." };
  }
  return { data };
}

export function VideoPanel({ draftId }: { draftId: string }) {
  const [state, setState] = useState<VideoState | null>(null);
  const [brief, setBrief] = useState("");
  const [aspectRatio, setAspectRatio] = useState("9:16");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/content/${draftId}/video`;

  const apply = useCallback((result: VideoResult) => {
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    setState(result.data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void callVideo(url).then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [url, apply]);

  const processing = state?.job?.status === "processing";
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => void callVideo(url).then(apply), 5000);
    return () => clearInterval(timer);
  }, [processing, url, apply]);

  async function create() {
    setBusy(true);
    setError(null);
    apply(
      await callVideo(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief, aspectRatio }),
      }),
    );
    setBusy(false);
  }

  const job = state?.job;
  const isModel = state?.mode === "model";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Video pendek</h4>
        <Badge variant="outline">
          {job ? STATUS_LABELS[job.status] : "Belum dibuat"}
        </Badge>
      </div>
      <p className="text-muted-foreground text-xs">
        {!state
          ? "Memuat status video..."
          : isModel
            ? `Video 8 detik dibuat dari caption tersimpan dan memakai kredit Gemini berbayar. Maksimal ${state.dailyLimit} per hari.`
            : "Model video tidak aktif untuk akun ini. Tombol di bawah menyusun storyboard teks dari caption tersimpan."}
      </p>
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
      {job?.status === "completed" ? (
        <video
          aria-label="Video hasil untuk draf ini"
          className="bg-muted max-h-96 w-full max-w-md rounded-lg"
          controls
          height={job.aspectRatio === "9:16" ? 1280 : 720}
          key={job.id}
          preload="metadata"
          src={`${url}/file`}
          width={job.aspectRatio === "9:16" ? 720 : 1280}
        />
      ) : null}
      {job?.status === "storyboard" ? (
        <ol className="border-border bg-muted/30 list-decimal space-y-1.5 rounded-xl border py-3 pr-3 pl-7 text-sm break-words">
          {job.storyboard?.map((scene) => <li key={scene}>{scene}</li>)}
        </ol>
      ) : null}
      {job?.status === "failed" ? (
        <p className="text-destructive text-sm break-words">{job.error}</p>
      ) : null}
      <AgentThinkingSwitch
        active={busy || processing}
        steps={VIDEO_STEPS}
        title={
          processing
            ? "Video sedang diproses (cek otomatis tiap 5 detik)"
            : "Menyiapkan pembuatan video"
        }
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="video-brief">Arahan video (opsional)</Label>
            <Input
              className="h-11 md:h-9"
              id="video-brief"
              maxLength={400}
              onChange={(event) => setBrief(event.target.value)}
              value={brief}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="video-ratio">Rasio</Label>
            <Select
              items={VIDEO_RATIO_ITEMS}
              onValueChange={(value) => {
                if (value !== null) {
                  setAspectRatio(value);
                }
              }}
              value={aspectRatio}
            >
              <SelectTrigger id="video-ratio" size="sm">
                <SelectValue placeholder="Pilih rasio" />
              </SelectTrigger>
              <SelectContent>
                {VIDEO_RATIO_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={busy || processing || !state}
            onClick={() => void create()}
            size="sm"
            type="button"
            variant="outline"
          >
            {isModel ? "Buat Video" : "Buat Storyboard"}
          </Button>
        </div>
      </AgentThinkingSwitch>
    </div>
  );
}
