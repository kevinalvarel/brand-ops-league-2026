const AUTH_ENTRY_PATHS = new Set(["/login", "/register"]);

/**
 * Validates an internal redirect target and blocks open redirects or auth-page loops.
 */
export function resolveSafeNextPath(
  rawNext: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!rawNext) {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return fallback;
  }

  if (/[\u0000-\u001f]/.test(trimmed)) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "http://brandops.local");
    if (parsed.origin !== "http://brandops.local") {
      return fallback;
    }
    if (AUTH_ENTRY_PATHS.has(parsed.pathname)) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

