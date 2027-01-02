"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { WhatsappProfileFields } from "@/lib/brand-hub/consistency";

interface ProfileState {
  connected: boolean;
  guest: boolean;
  proposed: WhatsappProfileFields;
  current: WhatsappProfileFields | null;
  error: string | null;
}

const FIELDS: Array<[keyof WhatsappProfileFields, string]> = [
  ["about", "Tentang"],
  ["description", "Deskripsi"],
  ["email", "Email"],
  ["address", "Alamat"],
  ["websites", "Situs"],
];

const show = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value.join(", ") : value) || "(kosong)";

async function callProfile(
  method: "GET" | "POST",
): Promise<{ data: ProfileState } | { error: string }> {
  const response = await fetch("/api/channels/whatsapp-profile", {
    method,
    cache: "no-store",
  }).catch(() => null);
  const data = (await response?.json().catch(() => null)) as
    | (ProfileState & { error?: string | null })
    | null;
  if (!response?.ok || !data?.proposed) {
    return { error: data?.error ?? "Profil WhatsApp gagal dimuat." };
  }
  return { data };
}

export function WhatsappProfileCard() {
  const [state, setState] = useState<ProfileState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void callProfile("GET").then((result) => {
      if (cancelled) return;
      if ("error" in result) setError(result.error);
      else setState(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function push() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await callProfile("POST");
    setBusy(false);
    setConfirming(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setState(result.data);
    setNotice("Profil WhatsApp diperbarui dari Brand Hub.");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Perbarui profil WhatsApp lewat API</CardTitle>
        <CardDescription>
          WhatsApp Cloud API mengizinkan perubahan profil bisnis. Isinya
          disusun dari Brand Hub dan baru dikirim setelah Anda konfirmasi.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!state && !error ? (
          <p className="text-muted-foreground text-sm">Memuat profil...</p>
        ) : null}
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <p aria-live="polite" className="text-sm">
          {notice}
        </p>
        {state && !state.connected ? (
          <p className="text-muted-foreground text-sm">
            {state.guest
              ? "Mode tamu tidak bisa mengubah profil sungguhan. Salin teks profil di atas."
              : "WhatsApp Cloud API belum tersambung. "}
            {!state.guest ? (
              <Link className="text-primary underline" href="/settings">
                Sambungkan di Pengaturan
              </Link>
            ) : null}
          </p>
        ) : null}
        {state?.connected && state.error ? (
          <p className="text-muted-foreground text-sm">{state.error}</p>
        ) : null}
        {state ? (
          <dl className="divide-border divide-y text-sm">
            {FIELDS.map(([field, label]) => (
              <div className="space-y-1 py-2.5 first:pt-0" key={field}>
                <dt className="font-medium">{label}</dt>
                {state.current ? (
                  <dd className="text-muted-foreground break-words whitespace-pre-wrap">
                    Saat ini: {show(state.current[field])}
                  </dd>
                ) : null}
                <dd className="break-words whitespace-pre-wrap">
                  Dari Brand Hub: {show(state.proposed[field])}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {state?.connected ? (
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={busy}
            onClick={() => setConfirming(true)}
            size="sm"
            type="button"
          >
            Perbarui profil WhatsApp
          </Button>
        ) : null}
      </CardContent>
      <AlertDialog onOpenChange={setConfirming} open={confirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ganti profil WhatsApp Business?</AlertDialogTitle>
            <AlertDialogDescription>
              Kolom yang terisi dari Brand Hub menggantikan isi profil saat ini
              dan langsung terlihat oleh pelanggan. Kolom kosong tidak diubah.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={() => void push()}
              type="button"
            >
              {busy ? "Mengirim..." : "Ya, perbarui"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
