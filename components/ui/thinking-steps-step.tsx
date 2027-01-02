import { cn } from "@/lib/utils";

import type { ThinkingStep } from "@/hooks/use-thinking";

const RING_RADIUS = 6;
const RING = 2 * Math.PI * RING_RADIUS;

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} dtk`;

function Node({ progress, done }: { progress: number; done: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="relative z-10 size-4">
      <circle cx="8" cy="8" r="7.5" className="fill-card" />
      <circle
        cx="8"
        cy="8"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="1.5"
        className="stroke-border"
      />
      <circle
        cx="8"
        cy="8"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        stroke="var(--thinking-steps-accent)"
        strokeDasharray={RING}
        strokeDashoffset={RING * (1 - progress)}
        transform="rotate(-90 8 8)"
        className="thinking-steps-progress"
      />
      {done ? (
        <>
          <circle
            cx="8"
            cy="8"
            r="7"
            fill="var(--thinking-steps-accent)"
            className="thinking-steps-fill"
          />
          <path
            d="M5 8.2 7 10.2 11 6"
            fill="none"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            className="thinking-steps-check stroke-(--thinking-steps-on-accent)"
          />
        </>
      ) : null}
    </svg>
  );
}

export function Step({
  step,
  start,
  clock,
  last,
}: {
  step: ThinkingStep;
  start: number;
  clock: number;
  last: boolean;
}) {
  const spent = Math.min(Math.max(clock - start, 0), step.ms);
  const done = spent >= step.ms;
  return (
    <li className="thinking-steps-step relative flex gap-3 pb-3 last:pb-0">
      {last ? null : (
        <span
          aria-hidden
          className="absolute top-5 -bottom-0.5 left-[7.5px] w-px bg-border"
        >
          <span
            className={cn(
              "thinking-steps-rail block size-full origin-top bg-(--thinking-steps-accent)",
              done ? "scale-y-100" : "scale-y-0",
            )}
          />
        </span>
      )}
      <span className="pt-0.5">
        <Node progress={step.ms > 0 ? spent / step.ms : 1} done={done} />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span
          className={cn(
            "text-sm font-medium",
            done ? "text-foreground" : "text-(--thinking-steps-ink)",
          )}
        >
          {step.label}
        </span>
        {done ? (
          <span className="thinking-steps-detail text-xs text-muted-foreground">
            {step.detail}
          </span>
        ) : null}
      </span>
      <span className="pt-0.5 text-xs text-muted-foreground tabular-nums">
        {seconds(spent)}
        <span className="sr-only">{done ? ", selesai" : ", sedang berjalan"}</span>
      </span>
    </li>
  );
}
