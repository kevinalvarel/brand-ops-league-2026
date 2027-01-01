import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BrandOpsLogo } from "@/components/features/brandops-logo";
import { getOptionalSession, needsOnboarding } from "@/lib/auth/session";

async function AuthSessionGuard() {
  const session = await getOptionalSession();
  if (session) {
    redirect(needsOnboarding(session) ? "/onboarding" : "/dashboard");
  }
  return null;
}

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-background text-foreground min-h-svh lg:grid lg:grid-cols-[1.08fr_1fr]">
      <Suspense fallback={null}>
        <AuthSessionGuard />
      </Suspense>
      {/* Editorial left panel built from BrandOps's geometric mark primitives */}
      <aside className="relative hidden overflow-hidden border-r border-neutral-800/70 bg-[#111111] p-10 text-neutral-50 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -bottom-20 h-[440px] w-[440px] text-white/[0.045]"
          fill="currentColor"
          viewBox="0 0 256 256"
        >
          <rect height="200" width="44" x="44" y="28" />
          <circle cx="152" cy="72" r="46" />
          <path d="M106 136 H166 A46 46 0 0 1 166 228 H106 Z" />
        </svg>

        <div className="relative z-10 flex items-center justify-between">
          <Link
            aria-label="BrandOps, kembali ke beranda"
            className="focus-visible:ring-white/60 inline-flex items-center rounded-md outline-none focus-visible:ring-2"
            href="/"
          >
            <Image
              alt="BrandOps"
              className="h-7 w-auto"
              height={256}
              priority
              src="/brand/brandops-lockup-white.svg"
              width={800}
            />
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h2 className="text-[2.15rem] leading-[1.12] font-semibold tracking-[-0.03em] text-balance text-white xl:text-[2.5rem]">
            Setiap klaim terikat fakta Brand Hub.
          </h2>
          <p className="text-sm leading-relaxed text-neutral-300 xl:text-[0.9375rem]">
            Saat harga, SLA, atau FAQ berubah di Brand Hub, draf dan jadwal yang
            memakai fakta lama otomatis ditahan. Semua aksi berisiko menunggu
            persetujuan Anda di server.
          </p>
        </div>

        <div className="relative z-10 max-w-md space-y-3">
          <figure className="rounded-xl border border-white/12 bg-white/[0.03] p-4">
            <figcaption className="flex items-center justify-between gap-3 text-xs text-neutral-400">
              <span>Contoh alur data sintetis (NusaLogistik B2B)</span>
              <span className="rounded border border-white/18 px-2 py-0.5 text-[11px] font-medium text-neutral-200">
                Bersumber
              </span>
            </figcaption>
            <blockquote className="mt-3 text-sm leading-snug text-neutral-100">
              &ldquo;Biaya distribusi pallet rute Jawa mulai Rp 4.200/kg
              (minimal 250 kg) dengan estimasi tiba 24 sampai 48 jam
              kerja.&rdquo;
            </blockquote>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 font-mono text-[11px] text-neutral-400">
              <span className="truncate">
                brand_facts: paket_kargo_reguler
              </span>
              <span className="shrink-0">v1</span>
            </div>
          </figure>
          <p className="text-xs text-neutral-400">
            Mode tamu membuat salinan ruang kerja terisolasi selama 24 jam.
          </p>
        </div>
      </aside>

      {/* Right form stage */}
      <div className="flex min-h-svh flex-col">
        <header className="border-border flex h-16 shrink-0 items-center justify-between border-b px-5 sm:px-8 lg:border-b-0 lg:px-12">
          <Link className="flex items-center lg:hidden" href="/">
            <BrandOpsLogo className="h-6 w-auto" priority />
          </Link>
          <Link
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 lg:ml-auto lg:min-h-9"
            href="/"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4"
              icon={ArrowLeft02Icon}
            />
            <span>Beranda</span>
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:px-12">
          <div className="w-full max-w-[400px]">{children}</div>
        </main>

        <footer className="text-muted-foreground px-5 py-5 text-center text-xs sm:px-8 lg:px-12 lg:text-left">
          Data demo bersifat sintetis. Token OAuth disimpan terenkripsi
          AES-256-GCM.
        </footer>
      </div>
    </div>
  );
}
