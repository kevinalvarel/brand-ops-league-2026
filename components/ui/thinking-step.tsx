"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

import { seconds, Step } from "@/components/ui/thinking-steps-step";
import { useThinking } from "@/hooks/use-thinking";
import type { ThinkingStep } from "@/hooks/use-thinking";

export type { ThinkingStep } from "@/hooks/use-thinking";

type Vars = React.CSSProperties & Record<`--${string}`, string>;

type ThinkingStepsProps = React.ComponentProps<"section"> & {
  steps?: ThinkingStep[];
  active?: boolean;
  title?: string;
  doneTitle?: string;
  accent?: `#${string}`;
  speed?: number;
  autoCollapse?: boolean;
  onDone?: () => void;
};

const SAMPLE: ThinkingStep[] = [
  {
    label: "Membaca fakta Brand Hub",
    detail: "Memuat referensi produk, tarif, dan gaya bahasa aktif",
    ms: 900,
  },
  {
    label: "Memproses instruksi dengan Gemini",
    detail: "Menyusun struktur jawaban dan verifikasi skema",
    ms: 1800,
  },
  {
    label: "Menegakkan guardrail server",
    detail: "Memastikan rujukan fakta dan status persetujuan valid",
    ms: 1100,
  },
];

const CSS = `
.thinking-steps-body { display: grid; grid-template-rows: 1fr; }
.thinking-steps[data-open="false"] .thinking-steps-body { grid-template-rows: 0fr; }
.thinking-steps[data-open="false"] .thinking-steps-chevron { rotate: -90deg; }
@media (prefers-reduced-motion: no-preference) {
  .thinking-steps-body { transition: grid-template-rows 460ms cubic-bezier(0.3, 0, 0.1, 1); }
  .thinking-steps-list { transition: opacity 300ms ease-out, translate 460ms cubic-bezier(0.3, 0, 0.1, 1); }
  .thinking-steps[data-open="false"] .thinking-steps-list { opacity: 0; translate: 0 -6px; }
  .thinking-steps-chevron { transition: rotate 320ms cubic-bezier(0.3, 1.4, 0.5, 1); }
  .thinking-steps-step { animation: thinking-steps-step-in 380ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
  .thinking-steps-progress { transition: stroke-dashoffset 100ms linear; }
  .thinking-steps-fill { animation: thinking-steps-pop 360ms cubic-bezier(0.3, 1.6, 0.5, 1) both; transform-origin: center; transform-box: fill-box; }
  .thinking-steps-check { stroke-dasharray: 1; animation: thinking-steps-draw 320ms 120ms ease-out both; }
  .thinking-steps-rail { transition: scale 380ms cubic-bezier(0.3, 0, 0.1, 1); }
  .thinking-steps-detail { animation: thinking-steps-step-in 300ms ease-out both; }
  .thinking-steps-label[data-swap] { animation: thinking-steps-swap 380ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
}
@keyframes thinking-steps-step-in { from { opacity: 0; translate: 0 -4px; } }
@keyframes thinking-steps-pop { from { scale: 0.2; } }
@keyframes thinking-steps-draw { from { stroke-dashoffset: 1; } }
@keyframes thinking-steps-swap { from { opacity: 0; translate: 0 50%; filter: blur(2px); } }
`;

export function ThinkingSteps({
  steps = SAMPLE,
  active,
  title = "Agen sedang memproses",
  doneTitle,
  accent = "#c45d3e",
  speed = 1,
  autoCollapse = false,
  onDone,
  className,
  style,
  ...props
}: ThinkingStepsProps) {
  const id = React.useId();
  const root = React.useRef<HTMLElement>(null);
  const { clock, displayElapsedMs, starts, total, finished, folded } =
    useThinking(steps, speed, root, active);
  const [chosen, setChosen] = React.useState<boolean | null>(null);
  const open = chosen ?? !(autoCollapse && folded);

  const done = React.useRef(onDone);
  React.useEffect(() => {
    done.current = onDone;
  });
  React.useEffect(() => {
    if (finished) done.current?.();
  }, [finished]);

  const vars: Vars = {
    "--thinking-steps-accent": accent,
    "--thinking-steps-ink": `color-mix(in oklab, ${accent} 62%, var(--foreground))`,
    "--thinking-steps-on-accent": "#ffffff",
    ...style,
  };

  const resolvedDoneTitle =
    doneTitle ?? `Selesai dalam ${Math.max(1, Math.round(total / 1000))} dtk`;

  return (
    <section
      ref={root}
      aria-label="Proses agen AI"
      data-open={open}
      className={cn(
        "thinking-steps w-full max-w-xl rounded-[calc(var(--radius,0.625rem)*1.6)] bg-[color-mix(in_oklab,var(--card)_calc((1-var(--card-glass,0))*100%),transparent)] p-1.5 text-card-foreground shadow-[inset_0_0_0_var(--border-width,1px)_var(--border),var(--thinking-steps-lift)] backdrop-blur-[var(--card-blur,0px)] transition-[translate,scale,box-shadow] [--thinking-steps-lift:var(--card-shadow,0_8px_24px_-16px_rgb(0_0_0/0.18))] motion-reduce:transition-none",
        className,
      )}
      style={vars}
      {...props}
    >
      <style href="thinking-steps" precedence="default">
        {CSS}
      </style>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setChosen(!open)}
        className="flex min-h-10 w-full items-center gap-2 rounded-[calc(var(--radius,0.625rem)*1.1)] px-2.5 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-(--thinking-steps-accent) focus-visible:outline-hidden"
      >
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 rounded-full transition-colors",
            finished
              ? "bg-(--thinking-steps-accent)"
              : "bg-(--thinking-steps-accent)/70 animate-pulse motion-reduce:animate-none",
          )}
        />
        <span
          key={finished ? "done" : "running"}
          data-swap={finished || undefined}
          className="thinking-steps-label font-medium"
        >
          {finished ? resolvedDoneTitle : title}
        </span>
        {finished ? null : (
          <span className="text-muted-foreground ml-auto text-xs tabular-nums">
            {seconds(displayElapsedMs)}
          </span>
        )}
        <ChevronDown
          aria-hidden
          className={cn(
            "thinking-steps-chevron size-4 text-muted-foreground",
            finished && "ml-auto",
          )}
        />
      </button>
      <div id={id} inert={!open} className="thinking-steps-body">
        <div className="min-h-0 overflow-hidden">
          <ol className="thinking-steps-list px-2.5 pt-2 pb-2">
            {steps.map((step, i) =>
              clock >= (starts[i] ?? 0) ? (
                <Step
                  key={i}
                  step={step}
                  start={starts[i] ?? 0}
                  clock={clock}
                  last={i === steps.length - 1}
                />
              ) : null,
            )}
          </ol>
        </div>
      </div>
      <span aria-live="polite" className="sr-only">
        {finished ? resolvedDoneTitle : title}
      </span>
    </section>
  );
}
