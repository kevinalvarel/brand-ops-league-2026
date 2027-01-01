"use client";

import Lenis from "lenis";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

interface LandingScrollContextValue {
  scrollTo: (target: number | string | HTMLElement) => void;
}

const LandingScrollContext = createContext<LandingScrollContextValue | null>(
  null,
);

export function LandingSmoothScroll({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;

    const destroyLenis = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
    };

    const initLenis = () => {
      if (reduceQuery.matches) {
        destroyLenis();
        return;
      }
      if (lenisRef.current) {
        return;
      }

      const lenis = new Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.2,
        anchors: false,
      });

      lenisRef.current = lenis;

      const onFrame = (time: number) => {
        lenis.raf(time);
        rafId = window.requestAnimationFrame(onFrame);
      };

      rafId = window.requestAnimationFrame(onFrame);
    };

    initLenis();
    reduceQuery.addEventListener("change", initLenis);

    return () => {
      reduceQuery.removeEventListener("change", initLenis);
      destroyLenis();
    };
  }, []);

  const scrollTo = useCallback((target: number | string | HTMLElement) => {
    const lenis = lenisRef.current;
    if (lenis) {
      lenis.scrollTo(target, { duration: 1.0 });
      return;
    }

    if (typeof target === "number") {
      window.scrollTo({ top: target, behavior: "smooth" });
      return;
    }

    const element =
      typeof target === "string" ? document.querySelector(target) : target;
    if (element instanceof HTMLElement) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const value = useMemo(() => ({ scrollTo }), [scrollTo]);

  return (
    <LandingScrollContext.Provider value={value}>
      {children}
    </LandingScrollContext.Provider>
  );
}

export function useLandingScroll(): LandingScrollContextValue {
  const ctx = useContext(LandingScrollContext);
  if (!ctx) {
    return {
      scrollTo: (target) => {
        if (typeof target === "number") {
          window.scrollTo({ top: target, behavior: "smooth" });
          return;
        }
        const element =
          typeof target === "string" ? document.querySelector(target) : target;
        if (element instanceof HTMLElement) {
          element.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      },
    };
  }
  return ctx;
}

