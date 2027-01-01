"use client";

import { Alert02Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function CrisisControl({
  brandId,
  brandName,
  paused,
  onStatusChange,
}: {
  brandId: string;
  brandName: string;
  paused: boolean;
  onStatusChange: (nextPaused: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetPaused = !paused;

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/brands/${brandId}/crisis`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          automationPaused: targetPaused,
          reason: targetPaused
            ? "Diaktifkan lewat tombol Jeda Darurat di header."
            : "Otomatisasi diaktifkan kembali oleh pengguna.",
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? "Gagal memperbarui status otomatisasi.");
        return;
      }

      const data = (await response.json()) as { automationPaused: boolean };
      onStatusChange(data.automationPaused);
      setOpen(false);
    } catch {
      setError("Koneksi terputus. Status otomatisasi belum berubah.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={
          <Button
            className="min-h-11 sm:min-h-8"
            size="sm"
            type="button"
            variant={paused ? "outline" : "destructive"}
          >
            <HugeiconsIcon
              aria-hidden="true"
              icon={paused ? CheckmarkCircle02Icon : Alert02Icon}
            />
            <span className="hidden sm:inline">
              {paused ? "Aktifkan Otomatisasi" : "Jeda Darurat"}
            </span>
            <span className="sm:hidden">{paused ? "Aktifkan" : "Jeda"}</span>
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {targetPaused
              ? "Hentikan semua otomatisasi?"
              : "Aktifkan kembali otomatisasi?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {targetPaused
              ? `Semua jadwal unggah, pesan perkenalan, dan balasan otomatis untuk ${brandName} akan ditahan hingga Anda mengaktifkannya kembali.`
              : `Bisnis ${brandName} akan kembali mengizinkan aksi otomatis yang sudah lolos pengecekan info dan persetujuan Anda.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Batal</AlertDialogCancel>
          <AlertDialogAction
            disabled={submitting}
            onClick={handleConfirm}
            type="button"
            variant={targetPaused ? "destructive" : "default"}
          >
            {submitting
              ? "Menyimpan..."
              : targetPaused
                ? "Hentikan Sekarang"
                : "Aktifkan Kembali"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

