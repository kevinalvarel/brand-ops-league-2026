"use client";

import { useState } from "react";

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
import { Textarea } from "@/components/ui/textarea";
import type { AccessibleBrand } from "@/lib/auth/types";
import { compareChannelProfile } from "@/lib/brand-hub/consistency";
import { getChannelLabel } from "@/lib/validations/onboarding";

const FIELDS = [
  ["displayName", "Nama tampilan"],
  ["bio", "Bio"],
  ["website", "Tautan situs"],
  ["email", "Email"],
  ["phone", "Telepon"],
] as const;

/** Platforms rarely expose profiles by API, so the user pastes what each one shows. */
export function ChannelProfilesCard({ brand }: { brand: AccessibleBrand }) {
  const [profiles, setProfiles] = useState(brand.channelProfiles);
  const [openChannel, setOpenChannel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const channels =
    brand.primaryChannels.length > 0
      ? brand.primaryChannels
      : ["linkedin", "instagram", "whatsapp", "email"];

  async function save(
    channel: string,
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/brands/${brand.id}/channel-profiles`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, ...Object.fromEntries(form) }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      error?: string;
      channelProfiles?: AccessibleBrand["channelProfiles"];
    } | null;
    setBusy(false);
    if (!response?.ok || !data?.channelProfiles) {
      setError(data?.error ?? "Profil kanal gagal disimpan.");
      return;
    }
    setProfiles(data.channelProfiles);
    setOpenChannel(null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Perbedaan antarprofil</CardTitle>
        <CardDescription>
          Tempel isi profil tiap kanal apa adanya. Kolom yang berbeda dari Brand
          Hub ditandai, lalu salin teks yang benar dari daftar di atas.
        </CardDescription>
      </CardHeader>
      <CardContent className="divide-border divide-y">
        {error ? (
          <p className="text-destructive pb-3 text-sm" role="alert">
            {error}
          </p>
        ) : null}
        {channels.map((channel) => {
          const profile = profiles[channel];
          const differences = profile
            ? compareChannelProfile(brand, profile)
            : [];
          const open = openChannel === channel;
          return (
            <section className="space-y-3 py-3.5 first:pt-0" key={channel}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold">
                    {getChannelLabel(channel)}
                  </h3>
                  <Badge
                    variant={
                      !profile
                        ? "outline"
                        : differences.length > 0
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {!profile
                      ? "Belum dicatat"
                      : differences.length > 0
                        ? `${differences.length} berbeda`
                        : "Selaras"}
                  </Badge>
                </div>
                <Button
                  aria-expanded={open}
                  className="min-h-11 sm:min-h-8"
                  onClick={() => setOpenChannel(open ? null : channel)}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {open ? "Tutup" : profile ? "Perbarui isi" : "Isi profil"}
                </Button>
              </div>

              {differences.length > 0 ? (
                <dl className="space-y-2 text-xs">
                  {differences.map((difference) => (
                    <div key={difference.field}>
                      <dt className="font-medium">{difference.field}</dt>
                      <dd className="text-destructive break-words">
                        Di kanal: {difference.actual}
                      </dd>
                      <dd className="text-muted-foreground break-words">
                        Seharusnya: {difference.expected}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {open ? (
                <form
                  className="space-y-3"
                  onSubmit={(event) => void save(channel, event)}
                >
                  {FIELDS.map(([name, label]) => (
                    <div className="space-y-1.5" key={name}>
                      <Label htmlFor={`${channel}-${name}`}>{label}</Label>
                      {name === "bio" ? (
                        <Textarea
                          defaultValue={profile?.bio ?? ""}
                          id={`${channel}-${name}`}
                          maxLength={2000}
                          name={name}
                        />
                      ) : (
                        <Input
                          className="h-11 md:h-9"
                          defaultValue={profile?.[name] ?? ""}
                          id={`${channel}-${name}`}
                          name={name}
                        />
                      )}
                    </div>
                  ))}
                  <Button
                    className="min-h-11 sm:min-h-9"
                    disabled={busy}
                    size="sm"
                    type="submit"
                  >
                    {busy ? "Menyimpan..." : "Simpan dan bandingkan"}
                  </Button>
                </form>
              ) : null}
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}
