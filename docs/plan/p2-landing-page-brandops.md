# Rencana Implementasi: Landing Page BrandOps Berbasis Scroll-Story (`LANDING-PAGE.md`)

## Keputusan yang Disetujui

1. **Aset Visual Atmosfer Hero & Panel Scroll-Story**: **Opsi B** (kanvas atmosferik murni CSS tonal dengan gradien lembut hangat dan siluet geometris minimal, tanpa gambar raster eksternal maupun lokal).
2. **Tema Halaman Landing**: **Mengikuti Dashboard** (palet Anthropic Warm Cream Light `#FAF9F5` / `#FDFCF9` / `#F2EFE8` / `#141413` / `#C45D3E` dan mode Dark `#141413` / `#1C1B19` / `#262522` / `#F5F3EE` / `#D97757` yang berbagi `ThemeProvider` dan `localStorage` key `brandops-theme`).

## Design Read

> Reading this as: B2B SaaS marketing landing page untuk pengelola brand dan tim pemasaran B2B kecil di Indonesia, dengan bahasa editorial hangat berbasis scroll-story (`LANDING-PAGE.md`), dial **ENERGY 2 / RHYTHM 3 / MOTION 2**.

## Ruang Lingkup File

Seluruh perubahan berada di root **Next.js** (tanpa perubahan skema database, validasi Zod backend, maupun `/scraper`).

### Modifikasi
- `app/layout.tsx`: Menambahkan font editorial `Newsreader` via `next/font/google` (`--font-newsreader`).
- `app/page.tsx`: Merangkai 8 seksi Landing Page BrandOps dalam dokumen semantik statis (`○` prerender).

### File Baru
- `components/features/landing/landing.css`: Token warna scoped `.brandops-landing` (light warm cream + dark charcoal sesuai `workspace-shell.css`), atmosfer CSS tonal Opsi B, tipografi fluid `clamp()`, dan scroll-driven animation aman (`@supports` + `prefers-reduced-motion`).
- `components/features/landing/landing-data.ts`: Data terstruktur tunggal untuk 4 tab scroll-story, simulator Cek Klaim, siklus 6 modul, penguji Inbox 3 tingkat, alur atribusi, perbandingan PRD §8, dan arsitektur monorepo.
- `components/features/landing/landing-nav.tsx`: Floating editorial navbar + mobile menu drawer aksesibel + toggle tema selaras dashboard.
- `components/features/landing/hero-scroll-story.tsx`: Seksi 1 (Hero Canvas & Rising Workspace Preview) dan Seksi 2 (Sticky Split Scroll-Story 4 pilar dengan tab interaktif penuh dan progress bar olive `#627E4A`).
- `components/features/landing/claim-check-simulator.tsx`: Seksi 3 (Simulator interaktif perubahan fakta `v1 -> v2` dan invalidasi draf/jadwal).
- `components/features/landing/workflow-modules-section.tsx`: Seksi 4 (Eksplorasi interaktif siklus 6 modul beserta tool agen dan status persetujuan).
- `components/features/landing/guardrail-showcase.tsx`: Seksi 5 (Panggung kontras gelap dengan penguji Inbox 3 tingkat, demo status Tombol Krisis, dan ringkasan keamanan nyata).
- `components/features/landing/attribution-and-comparison.tsx`: Seksi 6 (Alur atribusi organik ke transaksi), Seksi 7 (Posisi produk PRD §8 & arsitektur monorepo), Seksi 8 (Konversi Mode Tamu vs Akun Baru), dan Footer ringkas.
- `lib/__tests__/landing-data.test.ts`: Unit test integritas data landing (tanpa em-dash, seluruh anchor valid, skenario lengkap).

## Verifikasi
1. `bun run test` (termasuk `landing-data.test.ts`).
2. `npx eslint` pada seluruh file yang dibuat/diubah.
3. `bun run build` (Next.js 16 Turbopack + TypeScript + `cacheComponents: true`).
4. Pemeriksaan responsif & interaktif di browser (desktop `1440x900`, tablet `768x1024`, mobile `390x844`).

