"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Add01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  connectOAuthTokenSchema,
  type ConnectOAuthTokenInput,
  OAUTH_PROVIDERS,
} from "@/lib/validations/brand";

type FeaturedProviderId =
  | "linkedin"
  | "instagram"
  | "google"
  | "whatsapp"
  | "x";

const FEATURED_OAUTH_PROVIDERS: readonly {
  id: FeaturedProviderId;
  label: string;
  description: string;
  scopes: readonly string[];
  defaultAccountLabel: string;
}[] = [
  {
    id: "linkedin",
    label: "LinkedIn OAuth",
    description: "Publikasi konten dan pengelolaan profil perusahaan LinkedIn.",
    scopes: ["w_member_social", "r_liteprofile"],
    defaultAccountLabel: "LinkedIn Perusahaan",
  },
  {
    id: "instagram",
    label: "Instagram Graph",
    description: "Publikasi konten dan pembacaan profil akun bisnis Instagram.",
    scopes: ["instagram_basic", "instagram_content_publish"],
    defaultAccountLabel: "Instagram Bisnis",
  },
  {
    id: "google",
    label: "Google OAuth",
    description: "Autentikasi identitas akun Google untuk integrasi workspace.",
    scopes: ["openid", "email", "profile"],
    defaultAccountLabel: "Akun Google Resmi",
  },
  {
    id: "whatsapp",
    label: "Meta OAuth (WhatsApp Business Platform resmi)",
    description: "Pengiriman dan penerimaan pesan lewat Cloud API resmi Meta.",
    scopes: ["whatsapp_business_messaging", "whatsapp_business_management"],
    defaultAccountLabel: "WhatsApp Business Resmi",
  },
  {
    id: "x",
    label: "X (Twitter)",
    description:
      "Publikasi teks dan tautan atribusi. Akses API X berbayar per postingan.",
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    defaultAccountLabel: "Akun X Resmi",
  },
];

function matchProviderToken(provider: string, targetId: FeaturedProviderId) {
  return provider === targetId || provider === `${targetId}_demo`;
}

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

function formatOAuthRedirectMessage(oauthNotice?: {
  status: string | null;
  error: string | null;
  provider: string | null;
}): { tone: "notice" | "error"; text: string } | null {
  if (!oauthNotice) {
    return null;
  }
  const provider = oauthNotice.provider ?? "kanal";
  if (oauthNotice.status === "connected") {
    return {
      tone: "notice",
      text: `Koneksi OAuth 2.0 untuk ${provider} berhasil disambungkan dan dienkripsi AES-256-GCM.`,
    };
  }
  switch (oauthNotice.error) {
    case "not_configured":
      return {
        tone: "error",
        text: `Kredensial OAuth produksi untuk ${provider} belum diisi di .env. Gunakan tombol Sambungkan untuk membuat token simulasi AES-256-GCM.`,
      };
    case "invalid_state":
      return {
        tone: "error",
        text: `Verifikasi state anti-CSRF OAuth untuk ${provider} gagal atau sudah kedaluwarsa. Silakan ulangi koneksi.`,
      };
    case "provider_denied":
      return {
        tone: "error",
        text: `Otorisasi OAuth pada ${provider} dibatalkan oleh pengguna atau penyedia.`,
      };
    case "token_exchange_failed":
    case "missing_token":
      return {
        tone: "error",
        text: `Penukaran kode OAuth ke token gagal pada ${provider}. Periksa Client Secret dan Callback URL.`,
      };
    case "unsupported_provider":
    case "forbidden":
      return {
        tone: "error",
        text: "Permintaan alur OAuth tidak diizinkan.",
      };
    default:
      return null;
  }
}

export function OAuthVaultCard({
  brandId,
  oauthNotice,
}: {
  brandId: string;
  oauthNotice?: {
    status: string | null;
    error: string | null;
    provider: string | null;
  };
}) {
  const [tokens, setTokens] = useState<OAuthTokenItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [showConnectForm, setShowConnectForm] = useState(false);
  const accountLabelInputRef = useRef<HTMLInputElement | null>(null);

  const connectForm = useForm<ConnectOAuthTokenInput>({
    resolver: zodResolver(connectOAuthTokenSchema),
    mode: "onTouched",
    defaultValues: {
      provider: "linkedin",
      accountLabel: "",
      accessToken: "",
      refreshToken: "",
    },
  });

  const { ref: accountLabelFormRef, ...accountLabelRegister } =
    connectForm.register("accountLabel");

  function openConnectForProvider(
    providerId: FeaturedProviderId,
    defaultAccountLabel: string,
  ) {
    connectForm.reset({
      provider: providerId,
      accountLabel: defaultAccountLabel,
      accessToken: "",
      refreshToken: "",
    });
    setError(null);
    setNotice(null);
    setShowConnectForm(true);
    requestAnimationFrame(() => {
      accountLabelInputRef.current?.focus();
    });
  }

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

  async function handleConnect(values: ConnectOAuthTokenInput) {
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/oauth/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        token?: OAuthTokenItem;
      } | null;

      if (!response.ok || !data?.token) {
        setError(data?.error ?? "Gagal menyambungkan token OAuth.");
        return;
      }

      setTokens((prev) => [data.token!, ...prev]);
      connectForm.reset({
        provider: values.provider,
        accountLabel: "",
        accessToken: "",
        refreshToken: "",
      });
      setShowConnectForm(false);
      setNotice(
        `Token OAuth untuk "${data.token.accountLabel}" berhasil dienkripsi dan disimpan.`,
      );
    } catch {
      setError("Koneksi terputus saat menyimpan token OAuth.");
    }
  }

  async function handleRevoke(tokenId: string) {
    setRevokingId(tokenId);
    setError(null);
    setNotice(null);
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
            : token,
        ),
      );
      setNotice(
        "Token OAuth dicabut dan ciphertext telah dihapus dari database.",
      );
    } catch {
      setError("Koneksi terputus saat mencabut token.");
    } finally {
      setRevokingId(null);
    }
  }

  const oauthProviderItems = OAUTH_PROVIDERS.map((item) => ({
    value: item.value,
    label: item.label,
  }));

  const featuredActiveIds = new Set<string>();
  const featuredState = FEATURED_OAUTH_PROVIDERS.map((provider) => {
    const matched = tokens.filter((t) =>
      matchProviderToken(t.provider, provider.id),
    );
    const activeToken = matched.find((t) => !t.revokedAt) ?? null;
    const latestRevoked = activeToken === null ? (matched[0] ?? null) : null;
    if (activeToken) {
      featuredActiveIds.add(activeToken.id);
    }
    return { provider, activeToken, latestRevoked };
  });

  const secondaryTokens = tokens.filter((t) => !featuredActiveIds.has(t.id));
  const redirectFeedback = formatOAuthRedirectMessage(oauthNotice);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle>Koneksi & Token OAuth</CardTitle>
          <CardDescription>
            Pusat pengelolaan token kanal sosial dan pesan. Token selalu
            dienkripsi di server dan nilainya tidak pernah dikirim kembali ke
            browser.
          </CardDescription>
        </div>

        <Button
          className="min-h-11 shrink-0 sm:min-h-9"
          onClick={() => setShowConnectForm((prev) => !prev)}
          size="sm"
          type="button"
        >
          <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
          <span>
            {showConnectForm ? "Tutup Form" : "Sambungkan Token OAuth"}
          </span>
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {redirectFeedback ? (
          <div
            className={
              redirectFeedback.tone === "error"
                ? "border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3.5 py-2.5 text-sm"
                : "border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm"
            }
            role={redirectFeedback.tone === "error" ? "alert" : "status"}
          >
            <span>{redirectFeedback.text}</span>
          </div>
        ) : null}

        {notice ? (
          <div
            className="border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm"
            role="status"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={CheckmarkCircle02Icon}
            />
            <span>{notice}</span>
          </div>
        ) : null}

        {showConnectForm ? (
          <form
            className="border-border bg-muted/20 space-y-4 rounded-xl border p-4"
            noValidate
            onSubmit={connectForm.handleSubmit(handleConnect)}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="oauth-provider">Penyedia kanal</Label>
                <Controller
                  control={connectForm.control}
                  name="provider"
                  render={({ field }) => (
                    <Select
                      items={oauthProviderItems}
                      onValueChange={(value) => {
                        if (value !== null) {
                          field.onChange(value);
                        }
                      }}
                      value={field.value}
                    >
                      <SelectTrigger id="oauth-provider" size="sm">
                        <SelectValue placeholder="Pilih penyedia" />
                      </SelectTrigger>
                      <SelectContent>
                        {OAUTH_PROVIDERS.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="oauth-account-label">Label akun</Label>
                <Input
                  aria-invalid={Boolean(
                    connectForm.formState.errors.accountLabel,
                  )}
                  className="h-11 md:h-9"
                  id="oauth-account-label"
                  placeholder="Contoh: LinkedIn Perusahaan Resmi"
                  ref={(node) => {
                    accountLabelFormRef(node);
                    accountLabelInputRef.current = node;
                  }}
                  {...accountLabelRegister}
                />
                {connectForm.formState.errors.accountLabel ? (
                  <p className="text-destructive text-xs">
                    {connectForm.formState.errors.accountLabel.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="oauth-access-token">
                  Access token (opsional)
                </Label>
                <Input
                  autoComplete="off"
                  className="h-11 font-mono md:h-9"
                  id="oauth-access-token"
                  placeholder="Kosongkan untuk token simulasi demo"
                  type="password"
                  {...connectForm.register("accessToken")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="oauth-refresh-token">
                  Refresh token (opsional)
                </Label>
                <Input
                  autoComplete="off"
                  className="h-11 font-mono md:h-9"
                  id="oauth-refresh-token"
                  placeholder="Opsional"
                  type="password"
                  {...connectForm.register("refreshToken")}
                />
              </div>
            </div>

            <p className="text-muted-foreground text-xs">
              Bila access token dikosongkan, server membuat token simulasi
              berlabel <code className="font-mono">_demo</code> lalu
              mengenkripsinya dengan AES-256-GCM.
            </p>

            <div className="flex justify-end gap-2">
              <Button
                className="min-h-11 sm:min-h-9"
                onClick={() => setShowConnectForm(false)}
                size="sm"
                type="button"
                variant="ghost"
              >
                Batal
              </Button>
              <Button
                className="min-h-11 sm:min-h-9"
                disabled={connectForm.formState.isSubmitting}
                size="sm"
                type="submit"
              >
                {connectForm.formState.isSubmitting
                  ? "Menyimpan & Mengenkripsi..."
                  : "Sambungkan & Enkripsi"}
              </Button>
            </div>
          </form>
        ) : null}

        <Separator />

        <div className="space-y-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-medium">Integrasi OAuth Utama</h3>
            <p className="text-muted-foreground text-xs">
              Alur redirect OAuth produksi belum dihubungkan. Tombol{" "}
              <strong className="text-foreground">Sambungkan</strong> membuka
              form enkripsi token AES-256-GCM (mode simulasi berlabel{" "}
              <code className="font-mono">_demo</code> bila token dikosongkan).
            </p>
          </div>

          {error ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
              <Button
                onClick={handleRetry}
                size="sm"
                type="button"
                variant="outline"
              >
                Coba Lagi
              </Button>
            </div>
          ) : null}

          <div className="divide-border divide-y">
            {featuredState.map(({ provider, activeToken, latestRevoked }) => {
              const isSimulated = Boolean(
                activeToken?.provider.endsWith("_demo"),
              );
              const badgeLabel = activeToken
                ? isSimulated
                  ? "Tersambung (Simulasi)"
                  : "Tersambung"
                : latestRevoked
                  ? "Dicabut"
                  : "Belum Tersambung";

              return (
                <div
                  className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  key={provider.id}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {provider.label}
                      </span>
                      <Badge variant={activeToken ? "secondary" : "outline"}>
                        {loading ? "Memuat..." : badgeLabel}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      {provider.description}
                    </p>
                    <p className="text-muted-foreground font-mono text-xs break-all">
                      scopes:{" "}
                      {(activeToken?.scopes.length
                        ? activeToken.scopes
                        : provider.scopes
                      ).join(", ")}
                      {activeToken
                        ? ` | akun: ${activeToken.accountLabel}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    {activeToken ? (
                      <Button
                        className="min-h-11 sm:min-h-8"
                        disabled={revokingId === activeToken.id}
                        onClick={() => handleRevoke(activeToken.id)}
                        size="sm"
                        type="button"
                        variant="destructive"
                      >
                        {revokingId === activeToken.id
                          ? "Mencabut..."
                          : "Cabut Token"}
                      </Button>
                    ) : (
                      <>
                        <Button
                          className="min-h-11 sm:min-h-8"
                          disabled={loading}
                          onClick={() =>
                            openConnectForProvider(
                              provider.id,
                              provider.defaultAccountLabel,
                            )
                          }
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Sambungkan
                        </Button>
                        <Button
                          className="min-h-11 sm:min-h-8"
                          nativeButton={false}
                          render={
                            <a href={`/api/publish/oauth/${provider.id}/start`} />
                          }
                          size="sm"
                          variant="ghost"
                        >
                          OAuth Redirect
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {!loading && !error && secondaryTokens.length > 0 ? (
          <>
            <Separator />
            <div className="space-y-3">
              <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
                Riwayat & Token Lainnya
              </h3>
              <div className="divide-border divide-y">
                {secondaryTokens.map((token) => {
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
                        <p className="text-muted-foreground font-mono text-xs break-all">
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
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
