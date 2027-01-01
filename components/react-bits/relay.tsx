"use client";
import {
  useState,
  useRef,
  useEffect,
  type ReactNode,
  type CSSProperties,
} from "react";

export type RelayAgent = {
  id: string;
  name: string;
  task?: string;
  badge?: string;
  color?: string;
  icon?: ReactNode;
  disabled?: boolean;
};

export interface RelayProps {
  agents?: RelayAgent[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  label?: string;
  ariaLabel?: string;
  hubIcon?: ReactNode;
  hubSize?: number;
  width?: number | string;
  rowHeight?: number;
  listBasis?: string;
  spacing?: number;
  duration?: number;
  showTasks?: boolean;
  colored?: boolean;
  disabled?: boolean;
  wirePulseKey?: string | number;
  className?: string;
}

const segments = [0.36, 0.22, 0.11, 0.04];
const team: RelayAgent[] = [
  { id: "scout", name: "Scout", task: "Research", color: "#46bfa6" },
  { id: "studio", name: "Studio", task: "Design", color: "#a689ff" },
  { id: "forge", name: "Forge", task: "Engineering", color: "#fc995c" },
];

function Mark({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      width="20"
      height="20"
      aria-hidden="true"
    >
      {index % 3 === 0 ? (
        <>
          {Array.from({ length: 10 }, (_, i) => (
            <rect
              key={i}
              x="10.65"
              y="1"
              width="2.7"
              height="7.9"
              rx="1.35"
              transform={`rotate(${i * 36} 12 12)`}
            />
          ))}
        </>
      ) : index % 3 === 1 ? (
        <path d="M12 12A10 10 0 0 1 2 2h10zm0 0a10 10 0 0 1 10-10v10zm0 0a10 10 0 0 1 10 10H12zm0 0A10 10 0 0 1 2 22V12z" />
      ) : (
        <path d="m1 18 7-13h4l-7 13zm6 0 7-13h4l-7 13zm6 0 5.2-9.6L23 18z" />
      )}
    </svg>
  );
}

export default function Relay({
  agents = team,
  value,
  defaultValue,
  onChange,
  label = "Router",
  ariaLabel = "Assign to agent",
  hubIcon,
  hubSize = 58,
  width = 356,
  rowHeight,
  listBasis = "54%",
  spacing = 12,
  duration = 720,
  showTasks = true,
  colored = true,
  disabled = false,
  wirePulseKey,
  className = "",
}: RelayProps) {
  const [local, setLocal] = useState(
    defaultValue ?? agents.find((a) => !a.disabled)?.id,
  );
  const available = agents.filter((a) => !a.disabled);
  const selected =
    agents.find((a) => a.id === (value ?? local)) ?? available[0];
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const pulse = useRef<SVGGElement>(null);
  const hub = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLSpanElement>(null);
  const speed = useRef(duration);

  useEffect(() => {
    speed.current = duration;
  }, [duration]);

  useEffect(() => {
    if (
      !pulse.current ||
      !hub.current ||
      !target.current ||
      !speed.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const ms = Math.max(100, speed.current);
    const trail = Array.from(pulse.current.children).map((path, i) => {
      const len = segments[i];
      return path.animate(
        [
          { strokeDashoffset: String(0.08 + len), opacity: 0 },
          { strokeDashoffset: String(len - 0.31), opacity: 1, offset: 0.26 },
          { strokeDashoffset: String(len - 0.94), opacity: 1, offset: 0.72 },
          { strokeDashoffset: String(len - 1.42), opacity: 0 },
        ],
        { duration: ms, easing: "cubic-bezier(.36,0,.26,1)" },
      );
    });
    const spin = hub.current.animate(
      [{ transform: "rotate(0deg)" }, { transform: "rotate(90deg)" }],
      {
        duration: ms * 0.84,
        easing: "cubic-bezier(.2,.82,.22,1)",
      },
    );
    const arrival = target.current.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(0.9)", offset: 0.28 },
        { transform: "scale(1.08)", offset: 0.58 },
        { transform: "scale(1)" },
      ],
      { delay: ms * 0.48, duration: ms * 0.62 },
    );
    return () => [...trail, spin, arrival].forEach((a) => a.cancel());
  }, [selected?.id, wirePulseKey]);

  if (!agents.length) return null;

  const choose = (agent: RelayAgent) => {
    if (disabled || agent.disabled || selected?.id === agent.id) return;
    if (value === undefined) setLocal(agent.id);
    onChange?.(agent.id);
  };

  const gap = Math.max(0, spacing);
  const height = rowHeight ?? (showTasks ? 56 : 46);
  const step = height + gap;
  const total = agents.length * step - gap;
  const wire = (i: number) => {
    const y = i * step + height / 2;
    return `M0 ${total / 2} C68 ${total / 2} 52 ${y} 120 ${y}`;
  };
  const d = selected ? wire(agents.indexOf(selected)) : "";
  const styleFor = (a?: RelayAgent) =>
    ({
      "--ar-tint": colored && a?.color ? a.color : "var(--ar-fg)",
    }) as CSSProperties;

  return (
    <div
      className={`[--ar-card:var(--card,light-dark(#fff,#19191b))] [--ar-fg:var(--foreground,light-dark(#19191b,#fafafa))] [--ar-mute:var(--muted-foreground,light-dark(#69696f,#a6a6ae))] [--ar-shadow:0_12px_28px_-18px_rgb(20_20_19/22%),0_0_0_1px_var(--border,light-dark(#14142110,#ffffff1a))] text-[color:var(--ar-fg)] flex items-center max-w-full text-[14px] tracking-[-.015em] ${className}`}
      style={{
        width: typeof width === "number" ? `${width}px` : width,
        gap: 0,
        ...styleFor(selected),
      }}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled}
    >
      <div
        className="relative grid place-items-center shrink-0 rounded-[20px] shadow-[var(--ar-shadow)] bg-[var(--ar-card)] text-[color:var(--ar-tint)] motion-safe:[transition:background-color_.24s,color_.24s,scale_.25s_cubic-bezier(.15,.8,.2,1.3),opacity_.2s]"
        style={{ width: hubSize, height: hubSize }}
      >
        <div
          ref={hub}
          className="grid place-items-center"
          aria-hidden="true"
        >
          {hubIcon ?? (
            <svg
              viewBox="0 0 28 28"
              width="28"
              height="28"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              {[0, 90, 180, 270].map((angle) => (
                <path
                  key={angle}
                  d="M14 14C14 3 19 1 22 4C26 8 20 14 14 14Z"
                  transform={`rotate(${angle} 14 14)`}
                />
              ))}
            </svg>
          )}
        </div>
        {label ? (
          <span className="absolute top-[calc(100%+8px)] left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] leading-[16px] font-medium text-[color:var(--ar-mute)]">
            {label}
          </span>
        ) : null}
      </div>

      <svg
        className="block flex-1 min-w-[34px] sm:min-w-[64px]"
        viewBox={`0 0 120 ${total}`}
        style={{ height: total }}
        preserveAspectRatio="none"
        aria-hidden="true"
        fill="none"
      >
        {agents.map((a, i) => (
          <path
            key={a.id}
            d={wire(i)}
            stroke="currentColor"
            opacity=".16"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {selected ? (
          <g stroke="var(--ar-tint)" strokeWidth="1.8" strokeLinecap="round">
            <path d={d} opacity=".85" vectorEffect="non-scaling-stroke" />
            <g ref={pulse}>
              {segments.map((len, i) => (
                <path
                  key={len}
                  d={d}
                  pathLength="1"
                  stroke={i === 3 ? "white" : undefined}
                  strokeOpacity={i === 3 ? 0.92 : 0.34 + i * 0.25}
                  strokeWidth={4 - i * 0.62}
                  strokeDasharray={`${len} 2`}
                  strokeDashoffset=".45"
                  opacity="0"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          </g>
        ) : null}
      </svg>

      <div
        className="grid min-w-0 shrink-0"
        style={{ flex: `0 0 ${listBasis}`, gap }}
      >
        {agents.map((a, i) => {
          const active = selected?.id === a.id;
          return (
            <button
              type="button"
              ref={(node) => {
                refs.current[i] = node;
              }}
              key={a.id}
              role="radio"
              aria-checked={active}
              tabIndex={
                active || (selected?.disabled && available[0] === a) ? 0 : -1
              }
              disabled={disabled || a.disabled}
              className="group flex items-center min-w-0 gap-2.5 py-1.5 pr-3 pl-2 sm:pr-4 text-inherit bg-[var(--ar-card)] border-0 shadow-[var(--ar-shadow)] rounded-[17px] tracking-[inherit] text-start cursor-pointer [-webkit-tap-highlight-color:transparent] enabled:hover:bg-[color-mix(in_srgb,var(--ar-card),var(--ar-fg)_4%)] aria-checked:bg-[color-mix(in_srgb,var(--ar-card),var(--ar-tint)_12%)] focus-visible:outline-2 focus-visible:outline-[var(--ring,currentColor)] outline-offset-2 disabled:opacity-50 disabled:cursor-default motion-safe:enabled:active:scale-[.985] motion-safe:[transition:background-color_.24s,color_.24s,scale_.25s_cubic-bezier(.15,.8,.2,1.3),opacity_.2s]"
              style={{ ...styleFor(a), height }}
              onClick={() => choose(a)}
              onKeyDown={(e) => {
                const keys = [
                  "ArrowDown",
                  "ArrowRight",
                  "ArrowUp",
                  "ArrowLeft",
                  "Home",
                  "End",
                ];
                if (!keys.includes(e.key)) return;
                e.preventDefault();

                const delta = keys.indexOf(e.key) < 2 ? 1 : -1;
                const next =
                  e.key === "Home"
                    ? available[0]
                    : e.key === "End"
                      ? available[available.length - 1]
                      : available[
                          (available.indexOf(a) + delta + available.length) %
                            available.length
                        ];
                if (!next) return;
                refs.current[agents.indexOf(next)]?.focus();
                choose(next);
              }}
            >
              <span
                className="grid place-items-center h-[calc(100%-6px)] aspect-square rounded-[12px] text-[color:color-mix(in_srgb,var(--ar-tint),var(--ar-fg)_18%)] bg-[color-mix(in_srgb,var(--ar-tint)_14%,var(--ar-card))] shrink-0 group-aria-checked:bg-[var(--ar-tint)] group-aria-checked:text-[#faf9f5] motion-safe:[transition:background-color_.24s,color_.24s,scale_.25s_cubic-bezier(.15,.8,.2,1.3),opacity_.2s]"
                ref={active ? target : undefined}
                aria-hidden="true"
              >
                {a.icon ?? <Mark index={i} />}
              </span>
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block truncate text-[13px] font-semibold sm:text-[14px]">
                  {a.name}
                </span>
                {showTasks && a.task ? (
                  <span className="block truncate text-[11px] font-normal text-[color:var(--ar-mute)] sm:text-[12px]">
                    {a.task}
                  </span>
                ) : null}
              </span>
              {a.badge ? (
                <span className="hidden shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-medium sm:inline-block bg-[color-mix(in_srgb,var(--ar-tint)_14%,transparent)] text-[color:var(--ar-tint)]">
                  {a.badge}
                </span>
              ) : null}
              <span
                className="ms-0.5 size-[7px] rounded-full bg-[var(--ar-tint)] opacity-0 scale-[.4] shrink-0 group-aria-checked:opacity-100 group-aria-checked:scale-100 motion-safe:[transition:background-color_.24s,color_.24s,scale_.25s_cubic-bezier(.15,.8,.2,1.3),opacity_.2s]"
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
