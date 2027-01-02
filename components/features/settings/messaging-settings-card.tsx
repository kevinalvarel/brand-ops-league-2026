"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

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

type Channel = "whatsapp" | "email";

interface ChannelStatus {
  tokenId: string;
  externalId: string;
}

interface Status {
  whatsapp: ChannelStatus | null;
  email: ChannelStatus | null;
  guest: boolean;
}

const FIELDS: Record<
  Channel,
  { title: string; idLabel: string; idHint: string; tokenLabel: string }
> = {
  whatsapp: {
    title: "WhatsApp Cloud API",
    idLabel: "Phone Number ID",
    idHint: "ID angka dari Meta, bukan nomor telepon",
    tokenLabel: "Access token",
  },
  email: {
    title: "Email (Resend)",
    idLabel: "Alamat pengirim",
    idHint: "Nama Brand <halo@domainanda.com>",
    tokenLabel: "API key Resend",
  },
};

export function AutoReplyCard({
  brandId,
  approvedAt,
}: {
  brandId: string;
  approvedAt: string | null;
}) {
  const router = useRouter();
  const [approved, setApproved] = useState(Boolean(approvedAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/brands/${brandId}/auto-reply`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved: !approved }),
    }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      setError("Perubahan belum tersimpan. Coba lagi.");
      return;
    }
    setApproved(!approved);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Aturan balas otomatis</CardTitle>
          <Badge variant={approved ? "secondary" : "outline"}>
            {approved ? "Disetujui" : "Belum disetujui"}
          </Badge>
        </div>
        <CardDescription>
          Aman (FAQ, jam operasional) dibalas otomatis. Sensitif (penawaran,
          harga khusus, rapat) jadi draf. Berisiko (komplain, hukum) diteruskan
          ke Anda. Tanpa persetujuan, balasan Aman juga menunggu Anda.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <Button
          className="min-h-11 sm:min-h-9"
          disabled={busy}
          onClick={() => void toggle()}
          size="sm"
          type="button"
          variant={approved ? "outline" : "default"}
        >
          {busy
            ? "Menyimpan..."
            : approved
              ? "Cabut persetujuan"
              : "Setujui balas otomatis"}
        </Button>
        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function MessagingChannelsCard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<Channel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/channels/messaging", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Status | null) => {
        if (cancelled) return;
        if (data) setStatus(data);
        else setError("Status kanal pesan gagal dimuat. Muat ulang halaman.");
      })
      .catch(() => {
        if (!cancelled) setError("Koneksi terputus saat memuat kanal pesan.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function connect(
    channel: Channel,
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(channel);
    setError(null);
    const response = await fetch("/api/channels/messaging", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel,
        externalId: form.get("externalId"),
        accessToken: form.get("accessToken"),
      }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as
      | (Status & {
          error?: string;
          fieldErrors?: Record<string, string[] | undefined>;
        })
      | null;
    setBusy(null);
    if (!response?.ok || !data) {
      setError(
        Object.values(data?.fieldErrors ?? {})[0]?.[0] ??
          data?.error ??
          "Kanal gagal disambungkan.",
      );
      return;
    }
    formElement.reset();
    setStatus(data);
  }

  async function disconnect(channel: Channel, tokenId: string) {
    setBusy(channel);
    setError(null);
    const response = await fetch(`/api/oauth/tokens/${tokenId}/revoke`, {
      method: "POST",
    }).catch(() => null);
    setBusy(null);
    if (!response?.ok) {
      setError("Kanal gagal diputus.");
      return;
    }
    setStatus((current) =>
      current ? { ...current, [channel]: null } : current,
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Kanal pesan</CardTitle>
        <CardDescription>
          {status?.guest
            ? "Mode tamu selalu mensimulasikan pengiriman. Daftar akun untuk mengirim sungguhan."
            : "Sambungkan agar balasan dan outreach benar-benar terkirim. Pengiriman memakai sambungan di sini, bukan token OAuth di atas. Tanpa sambungan, pesan dicatat sebagai simulasi."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
        {!status && !error ? (
          <p className="text-muted-foreground text-sm">Memuat kanal pesan...</p>
        ) : null}
        {status
          ? (Object.keys(FIELDS) as Channel[]).map((channel) => {
              const field = FIELDS[channel];
              const connected = status[channel];
              return (
                <section className="space-y-3" key={channel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{field.title}</h3>
                    <Badge variant={connected ? "secondary" : "outline"}>
                      {connected ? "Tersambung" : "Simulasi"}
                    </Badge>
                  </div>
                  {connected ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-muted-foreground font-mono text-xs break-all">
                        {connected.externalId}
                      </p>
                      <Button
                        className="min-h-11 sm:min-h-8"
                        disabled={busy !== null}
                        onClick={() =>
                          void disconnect(channel, connected.tokenId)
                        }
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Putuskan
                      </Button>
                    </div>
                  ) : status.guest ? null : (
                    <form
                      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                      onSubmit={(event) => void connect(channel, event)}
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor={`${channel}-id`}>{field.idLabel}</Label>
                        <Input
                          className="h-11 md:h-9"
                          id={`${channel}-id`}
                          name="externalId"
                          placeholder={field.idHint}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`${channel}-token`}>
                          {field.tokenLabel}
                        </Label>
                        <Input
                          autoComplete="off"
                          className="h-11 md:h-9"
                          id={`${channel}-token`}
                          name="accessToken"
                          required
                          type="password"
                        />
                      </div>
                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={busy !== null}
                        size="sm"
                        type="submit"
                      >
                        {busy === channel ? "Menyimpan..." : "Sambungkan"}
                      </Button>
                    </form>
                  )}
                </section>
              );
            })
          : null}
      </CardContent>
    </Card>
  );
}
