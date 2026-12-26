# Plan P0: Publisher, Atribusi `/r/[code]` & Analytics Transaksi

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo - Jejak Konten ke Transaksi & Publikasi Idempoten)  
> **Status Saat Ini:** UI dan core API Next.js selesai (publikasi memakai simulasi berlabel dan tautan atribusi nyata di PostgreSQL); integrasi API kanal sosial produksi dan scheduled publish worker berada di Fase 1/2 (`/agent`).  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `db/`)

---

## 1. Tujuan & Ruang Lingkup

Menutup siklus pemasaran ke penjualan melalui dua modul yang saling terhubung lewat tautan berkode `/r/[code]`:

### Publisher (`/publisher`)
- **Pratinjau per Platform:** menampilkan pratinjau caption dan status `claim_status` per draf.
- **Publikasi & Penjadwalan Idempoten:** menghasilkan `idempotency_key` (`publish:<draftId>`) agar klik ulang atau *retry* tidak menimbulkan unggahan ganda.
- **Enforcement Server-Side:** menolak publikasi jika *Crisis Lock* (`automation_paused`) atau *Claim Lock* (`claim_status !== "bersumber"`) aktif.
- **Riwayat Job & Retry:** menampilkan status (`queued`, `processing`, `published`, `failed`), jumlah retry, pesan gagal, dan aksi **Jalankan / Retry**.
- **Pemisahan Keamanan:** koneksi dan pencabutan token OAuth tidak ditaruh di tab Kanal Terhubung Publisher, melainkan diarahkan ke halaman terpusat `/settings`.

### Atribusi (`/r/[code]`) & Analytics (`/analytics`)
- **Redirect Pelacakan Klik (`GET /r/[code]`):** mencatat klik pada `attribution_links` dan meneruskan pengunjung ke URL tujuan brand secara aman.
- **Funnel Jejak Konten ke Transaksi:** menghubungkan konten yang diterbitkan -> klik `/r/[code]` -> percakapan -> prospek -> transaksi (`deals`: `open`, `won`, `lost`) lengkap dengan nilai Rupiah.
- **Pencatatan & Pembaruan Transaksi:** pengguna dapat membuat transaksi baru dari prospek dan mengubah status `open`/`won`/`lost`.

### Di Luar Ruang Lingkup Saat Ini (Fase 1 Lanjutan & Fase 2 `/agent`)
- Publikasi nyata ke API kanal sosial produksi (LinkedIn/Instagram/X).
- Worker scheduled publish berbasis Redis & retry *exponential backoff* di `/agent`.
- Tool `analyze_performance` berbasis Gemini API untuk saran revisi kampanye otomatis.

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| Route UI | `app/(app)/publisher/page.tsx` | Halaman utama Publisher (Server Component dalam `<Suspense>`). |
| Route UI | `app/(app)/publisher/[section]/page.tsx` | Sub-rute tab Publisher (`preview`, `schedule`, `channels`). |
| Route UI | `app/(app)/analytics/page.tsx` | Halaman utama Analytics (Server Component dalam `<Suspense>`). |
| Route UI | `app/(app)/analytics/[section]/page.tsx` | Sub-rute tab Analytics (funnel atribusi, deals). |
| Komponen UI | `components/features/publisher-workspace.tsx` | Pratinjau konten, tombol Terbitkan/Jadwalkan, tabel job + Retry, dan tautan ke `/settings` pada tab Kanal Terhubung. |
| Komponen UI | `components/features/analytics-workspace.tsx` | Ringkasan funnel konten ke transaksi, daftar tautan `/r/[code]`, form tambah transaksi, dan kontrol status `deals`. |
| API Route | `app/api/publish/route.ts` | `POST`: terbitkan langsung (`now`) atau jadwalkan (`schedule`) dengan `idempotency_key` unik dan pembuatan kode `attribution_links`. |
| API Route | `app/api/publish/retry/route.ts` | `POST`: coba ulang job publikasi yang gagal/terjadwal secara idempoten. |
| Redirect Route | `app/r/[code]/route.ts` | `GET`: tambah jumlah klik pada `attribution_links` dan redirect ke situs tujuan. |
| API Route | `app/api/analytics/deals/route.ts` | `GET` daftar transaksi & ringkasan atribusi, `POST` tambah transaksi baru. |
| API Route | `app/api/analytics/deals/[id]/route.ts` | `PATCH` perbarui status transaksi (`open`/`won`/`lost`). |
| Query | `lib/publisher/queries.ts`, `lib/analytics/queries.ts` | Query terisolasi per `brand_id` untuk draf, job publish, tautan atribusi, dan transaksi. |
| Validasi Zod | `lib/validations/publisher-analytics.ts` | `publishDraftSchema`, `retryPublishJobSchema`, `createDealSchema`, `updateDealStatusSchema`, `buildPublishIdempotencyKey`, `formatRupiahId`. |
| Unit Test | `lib/__tests__/publisher-analytics.test.ts` | Pengujian validasi publikasi, idempotency key, transaksi, dan format Rupiah. |

### `/agent` (Direncanakan - Fase 2)
- Scheduled publish worker yang memeriksa ulang `automation_paused` dan `claim_status` tepat sebelum eksekusi.
- Tool `trace_attribution` dan `analyze_performance` berbasis data nyata dari PostgreSQL.

---

## 3. Dampak Skema Database & Validasi Zod

### Tabel Database Terkait (Sudah Tersedia di `db/schema/`)
- `publish_jobs`: `draft_id`, `idempotency_key` (UNIQUE), `status`, `retry_count`, `external_post_id`, `error_message`.
- `attribution_links`: `code` (UNIQUE), `draft_id`, `clicks`.
- `deals`: `lead_id`, `title`, `value_amount`, `status` (`open`/`won`/`lost`).
- `content_drafts` & `execution_traces`.
- Tidak memerlukan migrasi tabel baru.

### Skema Zod (`lib/validations/publisher-analytics.ts`)
- `publishDraftSchema`, `retryPublishJobSchema`, `createDealSchema`, dan `updateDealStatusSchema`.

---

## 4. Langkah Verifikasi

1. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/publisher-analytics.test.ts` lulus.
2. **Lint & Build:**
   ```powershell
   bun run build
   ```
3. **Manual End-to-End (Browser):**
   - Buka `/publisher`, pilih draf berstatus `Bersumber`, lalu klik **Terbitkan (Simulasi)**.
   - Klik ulang tombol yang sama dan pastikan muncul pesan idempotency tanpa membuat job ganda.
   - Salin tautan `/r/[code]` yang dibuat, buka di tab baru, lalu periksa kenaikan jumlah klik di `/analytics`.
   - Tambahkan transaksi baru di `/analytics` untuk prospek terkait dan ubah status menjadi `won`.

