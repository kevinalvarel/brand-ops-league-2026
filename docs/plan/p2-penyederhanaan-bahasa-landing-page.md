# Rencana Penyederhanaan Bahasa & Pembersihan Kartu Landing Page BrandOps

## Keputusan yang Diterapkan

1. Pengganti istilah `Cek Klaim` / `Klaim Berbukti`: **Cek Info Otomatis** dan **Info Selalu Akurat**.
2. Label tombol jeda di landing page: **Tombol Jeda Darurat** (jelas bagi pemilik bisnis non-teknis).
3. Bagian Keamanan & Jaminan (Seksi 5 & Seksi 7 bawah): **Opsi A** (100% bahasa awam tentang manfaat praktis tanpa jargon tech stack seperti `Next.js`, `FastAPI`, `PostgreSQL`, `Redis`, `AES-256-GCM`, `bcrypt`, `anti-SSRF`, `robots.txt`).
4. Seluruh **footer di dalam card**, garis pemisah footer, catatan kaki teknis, dan barisan chip mono di bawah kartu dihapus agar tampilan bersih dan lapang.

## Daftar File yang Dimodifikasi

- `components/features/landing/landing-data.ts`
- `components/features/landing/hero-scroll-story.tsx`
- `components/features/landing/claim-check-simulator.tsx`
- `components/features/landing/workflow-modules-section.tsx`
- `components/features/landing/guardrail-showcase.tsx`
- `components/features/landing/attribution-relay-section.tsx`
- `components/features/landing/attribution-and-comparison.tsx`
- `lib/__tests__/landing-data.test.ts`

## Verifikasi

1. `bun run test` (termasuk guard anti-`snake_case`, anti-`klaim`/`claim`, dan bebas em-dash).
2. `npx eslint` pada seluruh file yang diubah.
3. `bun run build` (TypeScript + Next.js 16 prerender statis `/`).

