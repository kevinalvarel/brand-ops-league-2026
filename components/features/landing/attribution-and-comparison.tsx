import Link from "next/link";

import { BrandOpsLogo } from "@/components/features/brandops-logo";
import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { Button } from "@/components/ui/button";
import {
  ARCHITECTURE_LAYERS,
  ATTRIBUTION_STEPS,
  COMPARISON_ROWS,
  FOOTER_LINKS,
} from "./landing-data";

export function AttributionAndComparison() {
  return (
    <>
      {/* Section 6: Organic Content to Deal Attribution */}
      <section
        aria-labelledby="atribusi-title"
        className="landing-scroll-reveal mx-auto w-full max-w-[1320px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        id="atribusi"
      >
        <div className="max-w-2xl space-y-3">
          <h2
            className="landing-serif landing-section-title text-foreground font-normal text-balance"
            id="atribusi-title"
          >
            Jejak dari konten organik sampai status transaksi.
          </h2>
          <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
            Bukan sekadar menghitung suka. Tautan berkode mengikat konten yang
            terbit ke klik, percakapan, skor prospek, dan peluang nyata sebagai
            dasar revisi kampanye berikutnya.
          </p>
        </div>

        <ol className="landing-grid mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {ATTRIBUTION_STEPS.map((step, index) => (
            <li
              className="landing-card-3d-subtle flex flex-col justify-between gap-4 rounded-2xl p-4 sm:p-5"
              key={step.id}
            >
              <div className="space-y-2">
                <p className="text-muted-foreground font-mono text-[11px]">
                  Tahap {index + 1}
                </p>
                <h3 className="text-foreground text-sm font-semibold">
                  {step.title}
                </h3>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  {step.detail}
                </p>
              </div>
              <span className="border-border bg-secondary text-foreground w-fit rounded-md border px-2 py-0.5 font-mono text-[11px]">
                {step.artifact}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Section 7: Honest Positioning Comparison & Monorepo Architecture */}
      <section
        aria-labelledby="arsitektur-title"
        className="landing-scroll-reveal bg-secondary/50 border-border border-y py-14 sm:py-20 lg:py-24"
        id="arsitektur"
      >
        <div className="mx-auto w-full max-w-[1320px] space-y-14 px-4 sm:px-6 lg:px-8">
          <div className="space-y-6">
            <div className="max-w-2xl space-y-3">
              <h2
                className="landing-serif landing-section-title text-foreground font-normal text-balance"
                id="arsitektur-title"
              >
                Dirancang dalam pada kebenaran klaim dan atribusi organik.
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
                Banyak perangkat sudah menawarkan jadwal unggah atau inbox AI.
                BrandOps memfokuskan kedalaman pada integritas fakta brand,
                persetujuan server-side, dan keterlacakan prospek.
              </p>
            </div>

            <div className="bg-card border-border overflow-x-auto rounded-[24px] border">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-border border-b">
                    <th className="text-foreground px-5 py-4 font-semibold">
                      Kemampuan
                    </th>
                    <th className="text-foreground px-5 py-4 font-semibold">
                      BrandOps
                    </th>
                    <th className="text-muted-foreground px-5 py-4 font-medium">
                      Pendekatan umum
                    </th>
                    <th className="text-muted-foreground px-5 py-4 font-medium">
                      Dampak operasional
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.capability}>
                      <td className="text-foreground px-5 py-4 font-medium">
                        {row.capability}
                      </td>
                      <td className="px-5 py-4 font-medium text-[var(--landing-olive-strong)]">
                        {row.brandOps}
                      </td>
                      <td className="text-muted-foreground px-5 py-4">
                        {row.typicalSuite}
                      </td>
                      <td className="text-muted-foreground px-5 py-4 text-xs leading-relaxed sm:text-[13px]">
                        {row.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-4">
            <p className="text-muted-foreground text-xs font-medium">
              Arsitektur monorepo hybrid yang berjalan di repositori ini
            </p>
            <div className="landing-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {ARCHITECTURE_LAYERS.map((item) => (
                <div
                  className="bg-card border-border space-y-2 rounded-2xl border p-5"
                  key={item.id}
                >
                  <h3 className="text-foreground text-sm font-semibold">
                    {item.layer}
                  </h3>
                  <p className="text-foreground font-mono text-[11px] leading-relaxed">
                    {item.stack}
                  </p>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {item.role}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 8: Closing Conversion */}
      <section
        aria-labelledby="mulai-title"
        className="landing-scroll-reveal mx-auto w-full max-w-[1320px] px-4 py-16 sm:px-6 sm:py-22 lg:px-8 lg:py-28"
      >
        <div className="landing-hero-canvas border-border relative overflow-hidden rounded-[28px] border px-6 py-12 text-center sm:rounded-[36px] sm:px-10 sm:py-16 lg:py-20">
          <div className="relative z-10 mx-auto max-w-2xl space-y-5">
            <h2
              className="landing-serif landing-section-title text-foreground font-normal text-balance"
              id="mulai-title"
            >
              Uji alur BrandOps langsung tanpa menyiapkan data dulu.
            </h2>
            <p className="text-muted-foreground mx-auto max-w-xl text-sm leading-relaxed sm:text-base">
              Mode tamu membuat salinan ruang kerja sintetis NusaLogistik B2B
              terisolasi selama 24 jam di PostgreSQL. Untuk data perusahaan
              sendiri, buat akun dan jalankan wizard onboarding.
            </p>
            <div className="flex flex-col items-stretch justify-center gap-3 pt-3 sm:flex-row sm:items-center">
              <GuestEntryButton
                className="min-h-11 w-full rounded-xl px-6 text-sm font-medium sm:w-auto"
                label="Coba Mode Tamu (Data Sintetis)"
                variant="default"
              />
              <Button
                className="bg-card/90 border-border hover:bg-secondary min-h-11 w-full rounded-xl px-6 text-sm font-medium sm:w-auto"
                nativeButton={false}
                render={<Link href="/register" />}
                size="lg"
                variant="outline"
              >
                Buat Akun Baru
              </Button>
            </div>
            <p className="text-muted-foreground pt-1 text-xs">
              Sudah punya akun?{" "}
              <Link
                className="text-foreground font-medium underline underline-offset-4"
                href="/login"
              >
                Masuk di sini
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-border bg-background border-t">
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="space-y-2">
          <Link className="inline-flex items-center" href="/">
            <BrandOpsLogo className="h-6 w-auto" />
          </Link>
          <p className="text-muted-foreground max-w-md text-xs leading-relaxed">
            Data demo bersifat sintetis (NusaLogistik B2B). Password disimpan
            dengan bcrypt, token OAuth dienkripsi AES-256-GCM, dan kontrol
            persetujuan ditegakkan di server.
          </p>
        </div>

        <nav
          aria-label="Tautan footer"
          className="flex flex-wrap gap-x-5 gap-y-2"
        >
          {FOOTER_LINKS.map((link) =>
            link.href.startsWith("#") ? (
              <a
                className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center text-sm transition-colors md:min-h-9"
                href={link.href}
                key={link.href}
              >
                {link.label}
              </a>
            ) : (
              <Link
                className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center text-sm transition-colors md:min-h-9"
                href={link.href}
                key={link.href}
              >
                {link.label}
              </Link>
            ),
          )}
        </nav>
      </div>
    </footer>
  );
}

