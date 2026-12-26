# Plan P0: Lead Finder (Impor CSV, Safe Scraper, Skor ICP & Outreach)

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo)  
> **Status Saat Ini:** UI dan core API Next.js selesai (skor ICP deterministik dan safe scraper lokal); pengayaan pencarian & scoring berbasis `/agent` (Gemini API + rate limit Redis) berada di Fase 2.  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `db/`)

---

## 1. Tujuan & Ruang Lingkup

Menyediakan modul **Lead Finder** untuk menemukan, mengimpor, menilai, dan menyiapkan draf outreach prospek B2B secara aman dan terlacak:

- **Daftar & Detail Prospek:** tabel responsif dengan skor ICP beserta alasannya, sumber URL, status opt-out, dan penghapusan per-prospek.
- **Input Manual & Impor CSV:** parsing CSV di sisi server dengan deduplikasi berbasis domain/email/nama perusahaan.
- **Ekstrak Situs (Safe Scraper):** validasi URL (`http://`/`https://`), blokir alamat privat/loopback (anti-SSRF), pemeriksaan `robots.txt`, serta ekstraksi kontak bisnis publik beserta URL sumber.
- **Draf Outreach & Persetujuan:** membuat draf email/WhatsApp yang masuk ke `approval_requests` (`action_type = "send_outreach"`), menghormati status `opt_out` (HTTP `409`) dan `automation_paused` (Crisis Lock).

### Di Luar Ruang Lingkup Saat Ini (Fase 2 `/agent`)
- Pencarian prospek otomatis multi-sumber & rate limit per domain berbasis Redis.
- Penilaian ICP semantik menggunakan Gemini API di `/agent`.
- Pengiriman email/WhatsApp outreach keluar nyata ke provider eksternal.

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| Route UI | `app/(app)/leads/page.tsx` | Halaman utama Lead Finder (Server Component dalam `<Suspense>`). |
| Route UI | `app/(app)/leads/[section]/page.tsx` | Sub-rute tab Lead Finder (daftar, impor CSV, ekstrak situs). |
| Komponen UI | `components/features/leads-workspace.tsx` | Tabel prospek responsif (`@shadcn/table`), panel detail, form tambah manual, tab Impor CSV, tab Ekstrak Situs, dan pengelolaan draf outreach. |
| API Route | `app/api/leads/route.ts` | `GET` daftar prospek dan `POST` tambah prospek manual. |
| API Route | `app/api/leads/[id]/route.ts` | `DELETE` hapus satu prospek beserta trace `delete_lead`. |
| API Route | `app/api/leads/import/route.ts` | `POST` impor CSV, deduplikasi, dan perhitungan skor ICP awal. |
| API Route | `app/api/leads/scrape/route.ts` | `POST` safe scraping maksimal 5 URL per permintaan (`robots.txt` + anti-SSRF). |
| API Route | `app/api/leads/[id]/outreach/route.ts` | `POST` buat draf outreach (`generate`) atau keputusan (`approve_and_send`, `edit_draft`, `reject`) dengan guard `opt_out` HTTP `409`. |
| Helper & Query | `lib/leads/csv-parser.ts` | Parser CSV aman dan normalisasi kolom. |
| Helper & Query | `lib/leads/safe-scraper.ts` | Validasi URL, pencegahan SSRF, pemeriksaan `robots.txt`, dan ekstraksi kontak publik. |
| Helper & Query | `lib/leads/scoring.ts` | Fungsi murni penilaian skor ICP beserta alasan (bebas `server-only` agar dapat diuji di Vitest). |
| Helper & Query | `lib/leads/queries.ts` | Query terisolasi per `brand_id` untuk daftar prospek, percakapan, dan status outreach. |
| Validasi Zod | `lib/validations/leads.ts` | `createManualLeadSchema`, `csvImportSchema`, `scrapeLeadsSchema`, `generateOutreachSchema`, `outreachDecisionSchema`, `parseTargetUrlsInput`. |
| Unit Test | `lib/__tests__/leads.test.ts` | Pengujian parser CSV, scoring ICP, dan validasi URL. |

### `/agent` (Direncanakan - Fase 2)
- Tool `find_leads` dan `score_lead` di Python FastAPI dengan anti-SSRF DNS resolution, cache `robots.txt`, dan rate limiter domain di Redis.

---

## 3. Dampak Skema Database & Validasi Zod

### Tabel Database Terkait (Sudah Tersedia di `db/schema/`)
- `leads`: `brand_id`, `company_name`, `contact_email`, `contact_phone`, `source_url`, `score`, `score_reason`, `attribution_link_id`.
- `conversations` & `messages`: menyimpan status `opt_out` dan log outreach terkirim.
- `approval_requests`: antrean persetujuan `send_outreach`.
- `execution_traces`: catatan audit impor, scrape, outreach, dan hapus prospek.
- Tidak memerlukan migrasi tabel baru.

### Skema Zod (`lib/validations/leads.ts`)
- `createManualLeadSchema`, `csvImportSchema` (maks 500 KB), `scrapeLeadsSchema` (maks 5 URL/request), dan union `leadOutreachRequestSchema`.

---

## 4. Langkah Verifikasi

1. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/leads.test.ts` lulus.
2. **Lint & Build:**
   ```powershell
   bun run build
   ```
3. **Manual End-to-End (Browser):**
   - Buka `/leads`, tambahkan prospek manual, dan pastikan skor beserta alasannya muncul.
   - Uji tab **Impor CSV** dengan baris duplikat untuk memastikan deduplikasi bekerja.
   - Uji tab **Ekstrak Situs** dengan URL internal (mis. `http://127.0.0.1`) untuk memastikan blokir anti-SSRF menolak permintaan.
   - Buat draf outreach, tinjau di panel detail atau `/approvals`, dan pastikan prospek berstatus `opt_out` ditolak dengan status konflik.

