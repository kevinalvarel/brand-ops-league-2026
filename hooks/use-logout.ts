"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

export function useLogout(redirectTo = "/") {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const logout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push(redirectTo);
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }, [redirectTo, router]);

  return { loggingOut, logout };
}

