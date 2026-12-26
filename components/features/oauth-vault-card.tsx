"use client";

import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface OAuthTokenItem {
  id: string;
  provider: string;
  accountLabel: string;
  scopes: string[];
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  isEncryptedAtRest: boolean;
}

async function fetchTokensRequest(signal?: AbortSignal): Promise<{
  tokens?: OAuthTokenItem[];
  error?: string;
}> {
  const response = await fetch("/api/oauth/tokens", {
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    return { error: data?.error ?? "Gagal memuat daftar token OAuth." };
  }
  const data = (await response.json()) as { tokens: OAuthTokenItem[] };
  return { tokens: data.tokens };
}

export function OAuthVaultCard({ brandId }: { brandId: string }) {
  const [tokens, setTokens] = useState<OAuthTokenItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchTokensRequest(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }
        if (result.error) {
          setError(result.error);
        } else {
          setError(null);
          setTokens(result.tokens ?? []);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("Koneksi terputus saat membaca OAuth Vault.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [brandId]);

  const handleRetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchTokensRequest();
      if (result.error) {
        setError(result.error);
      } else {
        setTokens(result.tokens ?? []);
      }
    } catch {
      setError("Koneksi terputus saat membaca OAuth Vault.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleRevoke(tokenId: string) {
    setRevokingId(tokenId);
    setError(null);
    try {
      const response = await fetch(`/api/oauth/tokens/${tokenId}/revoke`, {
        method: "POST",
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? "Gagal mencabut token.");
        return;
      }
      const data = (await response.json()) as { revokedAt: string };
      setTokens((prev) =>
        prev.map((token) =>
          token.id === tokenId
            ? { ...token, revokedAt: data.revokedAt, isEncryptedAtRest: false }
            : token
        )
      );
    } catch {
      setError("Koneksi terputus saat mencabut token.");
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>OAuth Token Vault (AES-256-GCM)</CardTitle>
        <CardDescription>
          Token disimpan terenkripsi di database dan dapat dicabut kapan saja.
          Nilai token tidak pernah dikirim ke browser.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-muted-foreground text-sm">
            Memuat koneksi kanal terenkripsi...
          </p>
        ) : error ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
            <Button onClick={handleRetry} size="sm" type="button" variant="outline">
              Coba Lagi
            </Button>
          </div>
        ) : tokens.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Belum ada koneksi OAuth untuk brand ini. Alur koneksi kanal sosial
            nyata disiapkan pada Tahap 4 (Publisher).
          </p>
        ) : (
          <div className="divide-border divide-y">
            {tokens.map((token) => {
              const isRevoked = Boolean(token.revokedAt);
              return (
                <div
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  key={token.id}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {token.accountLabel}
                      </span>
                      <Badge variant={isRevoked ? "outline" : "secondary"}>
                        {isRevoked ? "Dicabut" : "Terenkripsi (v1)"}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground font-mono text-xs">
                      provider: {token.provider}
                      {token.scopes.length > 0
                        ? ` | scopes: ${token.scopes.join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    className="min-h-11 shrink-0 sm:min-h-8"
                    disabled={isRevoked || revokingId === token.id}
                    onClick={() => handleRevoke(token.id)}
                    size="sm"
                    type="button"
                    variant="destructive"
                  >
                    {revokingId === token.id
                      ? "Mencabut..."
                      : isRevoked
                        ? "Sudah Dicabut"
                        : "Cabut Token"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
