import Link from "next/link";

import { BrandOpsLogo } from "@/components/features/brandops-logo";
import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

export default function HomePage() {
  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col">
      <header className="border-border flex h-16 items-center justify-between border-b px-4 sm:px-8">
        <Link className="flex items-center" href="/">
          <BrandOpsLogo className="h-7 w-auto" priority />
        </Link>
        <nav aria-label="Akun" className="flex items-center gap-2">
          <Button
            className="min-h-11 sm:min-h-8"
            nativeButton={false}
            render={<Link href="/login" />}
            variant="ghost"
          >
            Masuk
          </Button>
          <Button
            className="min-h-11 sm:min-h-8"
            nativeButton={false}
            render={<Link href="/register" />}
            variant="outline"
          >
            Daftar
          </Button>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-10 px-4 py-12 sm:px-8 sm:py-16">
        <section className="max-w-2xl space-y-5">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Kelola klaim, konten, dan prospek B2B dengan kendali manusia penuh
          </h1>
          <p className="text-muted-foreground text-base leading-relaxed text-pretty sm:text-lg">
            BrandOps menyatukan fakta brand, produksi konten, prospek, dan
            percakapan pelanggan dalam satu ruang kerja. Setiap aksi berisiko
            tetap menunggu persetujuan Anda di sisi server.
          </p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-start">
            <GuestEntryButton className="min-h-11 w-full sm:w-auto" />
            <Button
              className="min-h-11 w-full sm:w-auto"
              nativeButton={false}
              render={<Link href="/login" />}
              size="lg"
              variant="outline"
            >
              Masuk dengan Akun
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            Mode tamu membuat salinan terisolasi data sintetis NusaLogistik B2B
            di PostgreSQL. Perubahan Anda tidak memengaruhi sesi pengunjung lain.
          </p>
        </section>

        <Separator />

        <section
          aria-label="Dua prinsip utama BrandOps"
          className="grid gap-8 sm:grid-cols-2"
        >
          <div className="space-y-2">
            <h2 className="text-base font-medium">1. Klaim Berbukti</h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Setiap klaim harga, layanan, dan FAQ pada konten maupun balasan
              dirujuk ke fakta berversi di Brand Hub. Saat fakta berubah, draf
              terkait otomatis ditahan untuk ditinjau ulang.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="text-base font-medium">
              2. Jejak Konten Organik ke Transaksi
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Tautan berkode menghubungkan konten yang diterbitkan ke klik,
              percakapan, prospek, dan status transaksi sehingga keputusan
              kampanye berikutnya bertumpu pada peluang nyata.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-border text-muted-foreground border-t px-4 py-5 text-xs sm:px-8">
        BrandOps Tahap P0A: pondasi Web App, PostgreSQL, mode tamu terisolasi,
        OAuth Token Vault, dan Tombol Krisis.
      </footer>
    </div>
  );
}
