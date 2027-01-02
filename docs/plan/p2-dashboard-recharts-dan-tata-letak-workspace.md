# Plan P2: Redesign `/dashboard` dengan Recharts, Pertukaran Sub-Navigasi & Penyederhanaan Workspace

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P2` (Peningkatan UX, visualisasi Recharts, dan konsistensi lebar kanvas seluruh halaman workspace)  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/(app)/**`, `components/features/**`, `components/notra-ui/**`, `lib/dashboard/**`). Layanan `/scraper` tidak berubah.

## 1. Tujuan & Perubahan Utama

1. **Pertukaran Sub-Navigasi Sidebar (`brandops-nav.tsx`):**
   - Grup **Ringkasan:** `Beranda` (`/dashboard`), `Laporan` (`/analytics`).
   - Grup **Manajemen** (sebelumnya `Evaluasi`): `Data Bisnis` (`/brand-hub`), `Pengaturan` (`/settings`).
2. **Redesign `/dashboard` dengan Recharts (`dashboard-recharts-workspace.tsx`):**
   - Header bisnis + tanggal WIB + tombol fungsional **Ekspor CSV**, pemilih rentang (`7 / 14 / 28 hari terakhir`), dan `+ Buat Promosi`.
   - 4 kartu KPI dengan mini `<BarChart>` sparkline Recharts dari data harian nyata PostgreSQL.
   - Baris analitik 8:4 berisi grouped `<BarChart>` Recharts (`Aktivitas Promosi`: mingguan `Minggu 1` sampai `Minggu 4` pada 28 hari) dan kartu `Sebaran Konten & Funnel` dengan bar tersegmentasi + toggle `Status Draf` / `Funnel`.
   - Baris operasional 8:4 berisi `Perlu Ditangani Hari Ini` (tab `Perlu Tindakan` / `Draf Terbaru`) dan `Calon Klien Teratas`.
   - Menghapus kartu duplikat `Data resmi bisnis` dari `/dashboard` serta komponen lama `dashboard-overview.tsx` dan `daily-brief-card.tsx`.
3. **Penyederhanaan Kartu & Pelebaran Kanvas (`max-w-[1680px]`):**
   - Mengganti batas `max-w-6xl` / `max-w-5xl` / `max-w-4xl` menjadi `max-w-[1680px]` di seluruh halaman dan skeleton `app/(app)/**` serta komponen workspace terkait.
   - `/analytics`: menambahkan grafik Recharts `Corong Promosi ke Penjualan`, menyederhanakan judul, melonggarkan lebar sel tabel.
   - `/brand-hub`: menghapus kartu pengalihan `Keamanan & Penghapusan Data` dan tombol navigasi tab duplikat; menyusun kartu WhatsApp & perbandingan profil manual 2 kolom.
   - `/publisher`: menghapus tab pengalihan `Kanal Terhubung` (rute `/publisher/channels` diarahkan ke `/settings`) dan menggantinya dengan tombol header `Kelola Kanal OAuth`.
   - `/settings`: menghapus kartu ringkasan sesi duplikat dan menata kartu pengaturan dalam grid 2 kolom.
   - `/campaigns`: menghapus `max-w-3xl` pada form `Buat Rencana Kampanye Baru` dan menata form dalam grid 12 kolom (7:5).
   - `/studio`, `/approvals`, `/leads`, `/inbox`: pelebaran kontainer, penyesuaian proporsi kolom, dan penyeragaman judul.

## 2. Dampak Skema Database & Validasi Zod

- Tidak ada perubahan skema tabel maupun migrasi Drizzle.
- `lib/dashboard/overview.ts` memperluas jendela query baca dari 14 menjadi 28 hari dan menambahkan agregasi harian baca-saja untuk `approval_requests` dan `content_drafts`.
- Tidak ada skema Zod baru.

## 3. File Utama

- Diubah: `components/notra-ui/navigations/app-sidebar/constants/brandops-nav.tsx`, `lib/dashboard/overview.ts`, `lib/dashboard/series.ts`, `lib/__tests__/p1-features.test.ts`, seluruh halaman & skeleton `app/(app)/**`, serta workspace di `components/features/{analytics,approvals,brand-hub,campaigns,inbox,leads,publisher,settings,studio}/`.
- Baru: `components/features/dashboard/dashboard-recharts-workspace.tsx`, `docs/plan/p2-dashboard-recharts-dan-tata-letak-workspace.md`.
- Dihapus: `components/features/dashboard/dashboard-overview.tsx`, `components/features/dashboard/daily-brief-card.tsx`.

## 4. Verifikasi

- `npm run test`
- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`
- Pemeriksaan browser lokal (Mode Tamu) pada desktop lebar, tablet, dan mobile, termasuk light/dark mode dan click-through kontrol interaktif.

