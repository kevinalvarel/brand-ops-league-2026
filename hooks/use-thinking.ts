"use client";

import * as React from "react";

export type ThinkingStep = { label: string; detail: string; ms: number };

const TICK_MS = 100;
const VISIBLE_RATIO = 0.2;
const FOLD_AFTER_MS = 700;
const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const useReducedMotion = () =>
  React.useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );

function useOnScreen(target: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = React.useState(true);
  const [tabShown, setTabShown] = React.useState(true);
  React.useEffect(() => {
    const el = target.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setInView(!!entry && entry.intersectionRatio >= VISIBLE_RATIO),
      { threshold: [0, VISIBLE_RATIO] },
    );
    observer.observe(el);
    const onVisibility = () => setTabShown(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [target]);
  return inView && tabShown;
}

function timeline(steps: ThinkingStep[]) {
  const starts: number[] = [];
  let total = 0;
  for (const step of steps) {
    starts.push(total);
    total += step.ms;
  }
  return { starts, total };
}

export function useThinking(
  steps: ThinkingStep[],
  speed: number,
  target: React.RefObject<HTMLElement | null>,
  active?: boolean,
) {
  const { starts, total } = React.useMemo(() => timeline(steps), [steps]);
  const [ticked, setTicked] = React.useState(0);
  const [folded, setFolded] = React.useState(false);
  const onScreen = useOnScreen(target);
  const reduced = useReducedMotion();

  const holdPoint = Math.max(total - 150, 0);
  const finished =
    active === true ? false : active === false ? true : ticked >= total;

  const clock =
    active === true
      ? Math.min(ticked, holdPoint)
      : active === false
        ? total
        : reduced
          ? total
          : Math.min(ticked, total);

  const displayElapsedMs =
    active === undefined ? (reduced ? total : Math.min(ticked, total)) : ticked;

  React.useEffect(() => {
    if (finished || !onScreen) return;
    if (active === undefined && reduced) return;
    const timer = window.setTimeout(
      () => setTicked((prev) => prev + TICK_MS),
      TICK_MS / Math.max(speed, 0.1),
    );
    return () => window.clearTimeout(timer);
  }, [finished, onScreen, ticked, speed, active, reduced]);

  React.useEffect(() => {
    if (!finished) return;
    const timer = window.setTimeout(
      () => setFolded(true),
      reduced ? 0 : FOLD_AFTER_MS,
    );
    return () => window.clearTimeout(timer);
  }, [finished, reduced]);

  return {
    clock,
    displayElapsedMs,
    starts,
    total: active === false && ticked > 0 ? ticked : total,
    finished,
    folded,
  };
}
