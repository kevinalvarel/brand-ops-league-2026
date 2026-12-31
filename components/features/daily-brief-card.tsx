import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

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
      hint: "Tinjau draf terbit atau balasan sensitif",
      count: brief.pendingApprovals,
      href: "/approvals",
    },
    {
      label: "Draf ditahan karena klaim",
      hint: "Perbarui fakta yang berubah di Cek Klaim",
      count: brief.heldDrafts,
      href: "/studio/claims",
    },
    {
      label: "Pesan belum dijawab",
      hint: "Tindak lanjuti percakapan masuk di Inbox",
      count: brief.unanswered,
      href: "/inbox",
    },
    {
      label: "Prospek hangat belum dihubungi",
      hint: "Siapkan draf outreach di Lead Finder",
      count: brief.warmLeads,
      href: "/leads",
    },
    {
      label: "Follow-up dalam 24 jam",
      hint: "Jendela balasan bebas WhatsApp masih terbuka",
      count: brief.followUpsSoon,
      href: "/inbox",
    },
  ].filter((item) => item.count > 0);

  return (
    <section
      aria-labelledby="daily-brief-heading"
      className="bg-background/60 border-border flex flex-col gap-5 rounded-2xl border p-5 sm:p-6"
    >
      <div className="space-y-1">
        <h2
          className="text-base font-semibold tracking-tight"
          id="daily-brief-heading"
        >
          Tindakan hari ini
        </h2>
        <p className="text-muted-foreground text-sm">
          {actions.length > 0
            ? "Prioritas yang menunggu keputusan atau tindak lanjut Anda."
            : "Semua antrean persetujuan, klaim, dan percakapan sudah tertangani."}
        </p>
      </div>

      {actions.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {actions.map((item) => (
            <li key={item.label}>
              <Link
                className="bg-secondary hover:bg-accent focus-visible:ring-ring group flex min-h-14 items-center justify-between gap-4 rounded-2xl px-4 py-3 transition-colors outline-none focus-visible:ring-2"
                href={item.href}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-foreground text-sm font-medium">
                    {item.label}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {item.hint}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="bg-card border-border rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold">
                    {item.count}
                  </span>
                  <HugeiconsIcon
                    aria-hidden="true"
                    className="text-muted-foreground size-4.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    icon={ArrowUpRight01Icon}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="text-muted-foreground border-border mt-auto space-y-1 border-t pt-3.5 text-xs">
        {!brief.geminiConfigured ? (
          <p>
            Gemini belum dikonfigurasi di server, sehingga agen memakai mode
            cadangan deterministik.
          </p>
        ) : null}
        {brief.quota.length > 0 ? (
          <p>
            Sisa kuota sesi tamu hari ini:{" "}
            {brief.quota
              .map(
                (item) => `${item.label} ${item.remaining} dari ${item.limit}`,
              )
              .join(", ")}
            .
          </p>
        ) : null}
        {!isGuest ? (
          <p>
            Akun terdaftar tidak dibatasi kuota harian BrandOps; batas mengikuti
            kuota kunci Gemini di server.
          </p>
        ) : null}
      </div>
    </section>
  );
}
