"use client";

import { useSyncExternalStore } from "react";

const HOVER_QUERY = "(hover: hover) and (pointer: fine)";

function subscribeHover(onStoreChange: () => void): () => void {
  const media = window.matchMedia(HOVER_QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getHoverSnapshot(): boolean {
  return window.matchMedia(HOVER_QUERY).matches;
}

function getServerHoverSnapshot(): boolean {
  return false;
}

export function useHoverCapable(): boolean {
  return useSyncExternalStore(
    subscribeHover,
    getHoverSnapshot,
    getServerHoverSnapshot,
  );
}

