"use client";

import { Alert02Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AddBrandCard } from "@/components/features/settings/add-brand-card";
import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import {
  AutoReplyCard,
  MessagingChannelsCard,
} from "@/components/features/settings/messaging-settings-card";
import { OAuthVaultCard } from "@/components/features/settings/oauth-vault-card";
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
import type { AccessibleBrand } from "@/lib/auth/types";

export function SettingsWorkspace({
  hasSession,
  isGuest,
  userEmail,
  activeBrand,
  brandCount,
  oauthNotice,
}: {
  hasSession: boolean;
  isGuest: boolean;
  userEmail: string | null;
  activeBrand: AccessibleBrand | null;
  brandCount: number;
  oauthNotice?: {
    status: string | null;
    error: string | null;
    provider: string | null;
  };
}) {
  const router = useRouter();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!hasSession || !activeBrand) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Pengaturan Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk mengelola
              koneksi token OAuth dan penghapusan data akun/brand.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/settings" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  async function handleDeleteBrand() {
    if (!activeBrand) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/brands/${activeBrand.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setDeleteError(data?.error ?? "Gagal menghapus data.");
        return;
      }

      const data = (await response.json()) as {
        nextActiveBrandId: string | null;
      };
      setDeleteDialogOpen(false);
      router.push(data.nextActiveBrandId ? "/dashboard" : "/onboarding");
      router.refresh();
    } catch {
      setDeleteError("Koneksi terputus saat menghapus data.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">Pengaturan</h2>
        <p className="text-muted-foreground text-sm">
          Pusat pengelolaan koneksi token OAuth dan penghapusan data brand atau
          akun sesuai UU PDP.
        </p>
      </div>

      {/* Ringkasan Sesi & Brand Aktif */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{activeBrand.name}</CardTitle>
              <Badge variant={isGuest ? "outline" : "secondary"}>
                {isGuest ? "Mode Tamu (Data Sintetis)" : "Akun Terdaftar"}
              </Badge>
            </div>
            <CardDescription>
              {isGuest
                ? "Sesi demo terisolasi. Semua perubahan hanya berlaku pada sesi ini."
                : `Masuk sebagai ${userEmail ?? "pengguna"}.`}
            </CardDescription>
          </div>
          <Button
            className="min-h-11 shrink-0 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/onboarding?edit=1" />}
            size="sm"
            variant="outline"
          >
            Ubah Profil Perusahaan
          </Button>
        </CardHeader>
      </Card>

      {/* Centralized OAuth Connect & Revoke Vault */}
      <OAuthVaultCard brandId={activeBrand.id} oauthNotice={oauthNotice} />

      <AutoReplyCard
        approvedAt={activeBrand.autoReplyApprovedAt}
        brandId={activeBrand.id}
        key={activeBrand.id}
      />
      <MessagingChannelsCard key={`channels-${activeBrand.id}`} />

      <AddBrandCard brandCount={brandCount} />

      {/* Centralized Data Deletion (UU PDP) */}
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle>Menghapus Data</CardTitle>
          <CardDescription>
            Hapus permanen brand <strong>{activeBrand.name}</strong> beserta
            seluruh fakta Brand Hub, draf konten, prospek, percakapan, token
            OAuth, dan execution trace yang terkait. Tindakan ini tidak dapat
            dibatalkan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AlertDialog
            onOpenChange={(nextOpen) => {
              setDeleteDialogOpen(nextOpen);
              if (!nextOpen) {
                setDeleteConfirmText("");
                setDeleteError(null);
              }
            }}
            open={deleteDialogOpen}
          >
            <AlertDialogTrigger
              render={
                <Button
                  className="min-h-11 sm:min-h-9"
                  size="sm"
                  type="button"
                  variant="destructive"
                >
                  <HugeiconsIcon aria-hidden="true" icon={Delete02Icon} />
                  <span>Hapus Data</span>
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Hapus permanen semua data {activeBrand.name}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Seluruh data operasional dan koneksi OAuth milik{" "}
                  <strong className="text-foreground">
                    {activeBrand.name}
                  </strong>{" "}
                  akan dihapus dari PostgreSQL. Ketik{" "}
                  <strong className="text-foreground">
                    {activeBrand.name}
                  </strong>{" "}
                  untuk mengonfirmasi.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <div className="space-y-2">
                <Label htmlFor="settings-delete-confirm">
                  Konfirmasi nama brand
                </Label>
                <Input
                  id="settings-delete-confirm"
                  onChange={(event) => setDeleteConfirmText(event.target.value)}
                  placeholder={activeBrand.name}
                  value={deleteConfirmText}
                />
                {deleteError ? (
                  <p className="text-destructive flex items-center gap-1.5 text-xs">
                    <HugeiconsIcon
                      aria-hidden="true"
                      className="size-3.5"
                      icon={Alert02Icon}
                    />
                    <span>{deleteError}</span>
                  </p>
                ) : null}
              </div>

              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
                <AlertDialogAction
                  disabled={
                    deleting || deleteConfirmText.trim() !== activeBrand.name
                  }
                  onClick={handleDeleteBrand}
                  type="button"
                  variant="destructive"
                >
                  {deleting ? "Menghapus..." : "Hapus Permanen"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}
