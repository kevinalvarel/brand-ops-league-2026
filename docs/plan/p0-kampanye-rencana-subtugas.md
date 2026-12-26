# Plan P0: Kampanye & Pemecahan Rencana Sub-Tugas

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo)  
> **Status Saat Ini:** UI dan core API Next.js selesai (planner deterministik berlabel `demo_rule_based`); integrasi `plan_campaign` berbasis Gemini API berada di Fase 2 (`/agent`).  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `db/`)

---

## 1. Tujuan & Ruang Lingkup

Memungkinkan pengguna memasukkan instruksi kampanye berbahasa natural (misalnya target industri, durasi `7`/`14`/`30` hari, dan pilihan kanal) lalu menerima rencana kampanye terstruktur yang siap ditinjau dan disetujui:

- **Form Brief Kampanye:** validasi instruksi, durasi, target industri, dan kanal utama.
- **Rencana Sub-Tugas Terstruktur:** menampilkan langkah operasional, kerangka konten (`contentOutline`), kriteria prospek, dan rujukan fakta `brand_facts` yang dipakai.
- **Alur Persetujuan & Konversi ke Draf:** setiap rencana kampanye baru masuk ke `approval_requests` (`action_type = "plan_campaign"`). Setelah disetujui, pengguna dapat langsung membuat draf konten ke Content Studio dari `contentOutline` (`action = "create_drafts"`).
- **Manajemen Siklus Kampanye:** setujui, tolak, selesaikan (`complete`), atau hapus kampanye.

### Di Luar Ruang Lingkup Saat Ini (Fase 2 `/agent`)
- Orkestrasi `plan_campaign` berbasis Gemini API (target latensi `<= 15 detik`) yang menandai `plannerMode = "agent_gemini"`.

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| Route UI | `app/(app)/campaigns/page.tsx` | Halaman utama Kampanye (Server Component dalam `<Suspense>`). |
| Route UI | `app/(app)/campaigns/[section]/page.tsx` | Sub-rute tab Kampanye (`new`, `plan`, dll.). |
| Komponen UI | `components/features/campaigns-workspace.tsx` | Daftar kampanye, form brief baru, pratinjau rencana sub-tugas, aksi setujui/tolak/selesai/hapus, dan konversi ke draf Content Studio. |
| API Route | `app/api/campaigns/route.ts` | `GET` daftar kampanye, `POST` buat rencana kampanye baru + `approval_requests` (`plan_campaign`). |
| API Route | `app/api/campaigns/[id]/route.ts` | `PATCH` aksi (`approve`, `reject`, `complete`, `create_drafts`) dan `DELETE` hapus kampanye. |
| Query | `lib/campaigns/queries.ts` | Query terisolasi per `brand_id` untuk kampanye, approval terkait, dan fakta. |
| Validasi Zod | `lib/validations/campaigns.ts` | `campaignBriefSchema`, `campaignActionSchema`, `buildDeterministicCampaignPlan`, `normalizeCampaignPlanJson`, `getCampaignStatusLabel`. |
| Unit Test | `lib/__tests__/campaigns.test.ts` | Pengujian validasi brief dan generator rencana kampanye deterministik. |

### `/agent` (Direncanakan - Fase 2)
- Tool `plan_campaign` berbasis Gemini API yang menulis `plan_json` berformat sama dengan `plannerMode = "agent_gemini"` dan mencatat `execution_traces`.

---

## 3. Dampak Skema Database & Validasi Zod

### Tabel Database Terkait (Sudah Tersedia di `db/schema/`)
- `campaigns`: `brand_id`, `prompt`, `plan_json` (jsonb), `status`.
- `content_drafts`: menerima draf baru hasil aksi `create_drafts`.
- `approval_requests`: antrean persetujuan `action_type = "plan_campaign"`.
- `execution_traces`: jejak audit pembuatan dan aksi kampanye.
- Tidak memerlukan migrasi tabel baru.

### Skema Zod (`lib/validations/campaigns.ts`)
- `campaignBriefSchema`: `prompt` (10-800 karakter), `durationDays` (`"7" | "14" | "30"`), `targetIndustry`, `channels` (min 1).
- `campaignActionSchema`: `approve`, `reject`, `complete`, `create_drafts`.

---

## 4. Langkah Verifikasi

1. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/campaigns.test.ts` lulus.
2. **Lint & Build:**
   ```powershell
   bun run build
   ```
3. **Manual End-to-End (Browser):**
   - Buka `/campaigns`, buat kampanye baru untuk durasi 14 hari dengan minimal 1 kanal.
   - Verifikasi rencana sub-tugas, kerangka konten, dan rujukan fakta tampil.
   - Setujui kampanye (di `/campaigns` atau `/approvals`), klik aksi pembuatan draf, dan pastikan draf baru muncul di `/studio`.

