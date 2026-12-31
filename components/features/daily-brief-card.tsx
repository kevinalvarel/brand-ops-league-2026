import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DailyBrief } from "@/lib/dashboard/daily-brief";

export function DailyBriefCard({
  brief,
  isGuest,
}: {
  brief: DailyBrief;
  isGuest: boolean;
}) {
  const actions = [
    {
      label: "Persetujuan menunggu",
      count: brief.pendingApprovals,
      href: "/approvals",
    },
    {
      label: "Draf ditahan karena klaim",
      count: brief.heldDrafts,
      href: "/studio/claims",
    },
    { label: "Pesan belum dijawab", count: brief.unanswered, href: "/inbox" },
    {
      label: "Prospek hangat belum dihubungi",
      count: brief.warmLeads,
      href: "/leads",
    },
    {
      label: "Follow-up dalam 24 jam",
      count: brief.followUpsSoon,
      href: "/inbox",
    },
  ].filter((item) => item.count > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ringkasan hari ini</CardTitle>
        <CardDescription>
          {actions.length > 0
            ? "Hal yang menunggu tindakan Anda."
            : "Tidak ada yang menunggu tindakan Anda."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {actions.length > 0 ? (
          <ul className="divide-border divide-y">
            {actions.map((item) => (
              <li key={item.label}>
                <Link
                  className="hover:bg-muted focus-visible:ring-ring -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 text-sm outline-none focus-visible:ring-2"
                  href={item.href}
                >
                  <span>{item.label}</span>
                  <span className="font-mono font-semibold">{item.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="text-muted-foreground mt-auto space-y-1 text-xs">
          {!brief.geminiConfigured ? (
            <p>
              Gemini belum dikonfigurasi di server, jadi agen memakai mode
              cadangan berbasis aturan.
            </p>
          ) : null}
          {brief.quota.length > 0 ? (
            <p>
              Sisa kuota hari ini:{" "}
              {brief.quota
                .map((item) => `${item.label} ${item.remaining} dari ${item.limit}`)
                .join(", ")}
              .
            </p>
          ) : null}
          {!isGuest ? (
            <p>
              Akun terdaftar tidak dibatasi kuota harian BrandOps untuk agen
              teks. Batasnya mengikuti kuota kunci Gemini di server.
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
