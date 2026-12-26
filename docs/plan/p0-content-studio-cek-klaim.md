# Plan P0: Content Studio & Cek Klaim

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo - Pembeda Utama BrandOps)  
> **Status Saat Ini:** UI dan core API Next.js selesai (Cek Klaim deterministik dan antrean media job simulasi); generasi gambar/video async via Redis Worker dan ekstraksi klaim berbasis Gemini API berada di Fase 2 (`/agent`).  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `db/`)

---

## 1. Tujuan & Ruang Lingkup

Menyediakan workspace **Content Studio** sebagai pusat produksi konten harian sekaligus penegakan **Cek Klaim** berbasis fakta Brand Hub:

- **Kalender & Daftar Draf:** menampilkan draf konten lintas kanal (`linkedin`, `instagram`, `x`, `whatsapp`, `email`) dengan status (`draft`, `on_hold`, `ready`, `scheduled`, `published`).
- **Editor Caption & Jadwal:** buat, sunting, jadwalkan, atau hapus draf konten (terhubung opsional ke `campaign_id`).
- **Cek Klaim Interaktif:** mengekstrak angka/klaim kuantitatif dari caption, menautkannya ke `brand_facts`, dan menampilkan highlight segmen React yang aman (tanpa `dangerouslySetInnerHTML`) untuk status:
  - `bersumber` (hijau/netral)
  - `kedaluwarsa` (kuning/peringatan, misalnya akibat kenaikan versi fakta)
  - `tanpa_sumber` (merah/ditahan)
- **Claim Lock & Sinkronisasi:** tombol terbit/kirim ke persetujuan dikunci jika masih ada klaim `tanpa_sumber` atau `kedaluwarsa`, lengkap dengan aksi sinkronisasi versi fakta (`sync_version`) atau pengesahan manual (`approve_manual`).
- **Antrean Media Job (Simulasi):** mencatat permintaan pembuatan aset gambar ke `media_job_id` dengan status yang terlihat di UI.

### Di Luar Ruang Lingkup Saat Ini (Fase 2 `/agent`)
- Pembuatan gambar/video generatif nyata melalui Redis Worker di `/agent`.
- Tool `check_claims` berbasis LLM untuk klaim naratif non-angka.

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| Route UI | `app/(app)/studio/page.tsx` | Halaman utama Content Studio (Server Component dalam `<Suspense>`). |
| Route UI | `app/(app)/studio/[section]/page.tsx` | Sub-rute tab Content Studio (kalender, editor, `claims`). |
| Komponen UI | `components/features/studio-workspace.tsx` | Daftar/kalender draf, editor caption, highlight Cek Klaim, aksi sinkronisasi/pengesahan klaim, antrean media job, dan ajukan persetujuan. |
| API Route | `app/api/content/route.ts` | `GET` daftar draf & fakta referensi, `POST` buat draf baru. |
| API Route | `app/api/content/[id]/route.ts` | `PATCH` perbarui draf, `DELETE` hapus draf. |
| API Route | `app/api/content/[id]/check-claims/route.ts` | `POST` jalankan ekstraksi klaim, tulis ulang `draft_fact_links`, dan perbarui `claim_status`. |
| API Route | `app/api/content/[id]/claims/[linkId]/route.ts` | `POST` jalankan `sync_version` atau `approve_manual` pada satu tautan klaim dan hitung ulang status draf. |
| API Route | `app/api/content/[id]/media-job/route.ts` | `POST` buat job media simulasi berlabel pada draf. |
| API Route | `app/api/content/[id]/submit-approval/route.ts` | `POST` ajukan draf ke `approval_requests` (`publish_post` / `review_outdated_claims`). |
| Query | `lib/content/queries.ts` | Query terisolasi per `brand_id` untuk draf, fakta, tautan klaim, dan jadwal. |
| Validasi Zod | `lib/validations/content.ts` | `createDraftSchema`, `updateDraftSchema`, `claimActionSchema`, `mediaJobSchema`, `extractClaimChecks`, `computeOverallClaimStatus`, dan `highlightCaptionSegments`. |
| Invalidasi Fakta | `lib/brand-hub/fact-invalidation.ts` | Helper bersama yang menandai `draft_fact_links` menjadi `kedaluwarsa` dan `content_drafts` menjadi `on_hold` saat fakta di Brand Hub berubah. |
| Unit Test | `lib/__tests__/content.test.ts` | Pengujian ekstraksi klaim, kalkulasi status keseluruhan, dan pemecahan segmen highlight caption. |

### `/agent` (Direncanakan - Fase 2)
- Tool `generate_asset` (teks sinkron + gambar/video asinkron via Redis Worker) dan `check_claims` berbasis Gemini API.

---

## 3. Dampak Skema Database & Validasi Zod

### Tabel Database Terkait (Sudah Tersedia di `db/schema/`)
- `content_drafts`: `brand_id`, `campaign_id`, `channel`, `caption`, `media_job_id`, `claim_status`, `approval_status`, `scheduled_at`, `status`.
- `draft_fact_links`: `draft_id`, `fact_id`, `fact_version_used`, `claim_text`, `status`.
- `approval_requests` & `execution_traces`.
- Tidak memerlukan migrasi tabel baru.

### Skema Zod (`lib/validations/content.ts`)
- `createDraftSchema`, `updateDraftSchema`, `claimActionSchema` (`sync_version` / `approve_manual`), dan `mediaJobSchema`.

---

## 4. Langkah Verifikasi

1. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/content.test.ts` lulus.
2. **Lint & Build:**
   ```powershell
   bun run build
   ```
3. **Manual End-to-End (Browser):**
   - Buat draf baru di `/studio` dengan angka harga yang sesuai fakta Brand Hub, lalu jalankan **Cek Klaim** dan pastikan status `Bersumber`.
   - Ubah angka harga di caption menjadi tidak sesuai fakta, jalankan ulang **Cek Klaim**, dan pastikan status `Tanpa Sumber` menahan pengiriman/publikasi.
   - Uji skenario unggulan: ubah fakta harga di `/brand-hub/facts`, lalu buka `/studio/claims` dan pastikan draf terkait berubah ke `on_hold` dengan klaim `Kedaluwarsa`.

