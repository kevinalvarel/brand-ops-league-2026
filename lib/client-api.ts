export type RequestJsonResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; data: T | null };

export async function requestJson<T = unknown>(
  url: string,
  init?: RequestInit,
  fallbackError = "Terjadi kesalahan. Silakan coba lagi.",
): Promise<RequestJsonResult<T>> {
  try {
    const response = await fetch(url, init);
    const data = (await response.json().catch(() => null)) as
      | (T & { error?: unknown })
      | null;

    if (!response.ok || data === null) {
      const serverError =
        data && typeof data === "object" && typeof data.error === "string"
          ? data.error
          : fallbackError;
      return {
        ok: false,
        status: response.status,
        error: serverError,
        data,
      };
    }

    return { ok: true, status: response.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      error: "Koneksi ke server terputus. Silakan coba lagi.",
      data: null,
    };
  }
}

