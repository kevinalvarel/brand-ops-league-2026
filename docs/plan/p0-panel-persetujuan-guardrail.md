# Plan P0: Panel Persetujuan Terpusat & Guardrail Server-Side

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo - Target 100% Aksi Berisiko Melewati Persetujuan)  
> **Status Saat Ini:** UI dan core API Next.js selesai dengan penegakan *Crisis Lock* dan *Claim Lock* di sisi server.  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `db/`)

---

## 1. Tujuan & Ruang Lingkup

Menyediakan satu antrean persetujuan terpusat (**Panel Persetujuan** di `/approvals`) untuk meninjau, menyunting, menyetujui, atau menolak seluruh aksi berisiko yang diajukan oleh modul atau agen:

- **Tab Status:** `Menunggu`, `Disetujui`, dan `Ditolak`.
- **Jenis Aksi Tercakup:**
  - `publish_post` (Publikasi Konten)
  - `review_outdated_claims` (Klaim Kedaluwarsa)
  - `send_message` (Balasan Inbox sensitif)
  - `send_outreach` (Outreach Prospek)
  - `plan_campaign` (Rencana Kampanye)
- **Guardrail Wajib di Server:**
  - **Crisis Lock:** persetujuan eksekusi ditolak di server ketika `brands.automation_paused = true`.
  - **Claim Lock:** persetujuan publikasi ditolak ketika masih ada klaim `kedaluwarsa` atau `tanpa_sumber`.
  - Tautan balik cepat ke halaman sumber (`getApprovalSourceHref`) agar pengguna dapat memeriksa konteks penuh.
  - Seluruh keputusan (`approved` / `rejected`) dicatat beserta `reviewed_by`, `reviewed_at`, dan `execution_traces`.

### Di Luar Ruang Lingkup Saat Ini (Fase 2 `/agent`)
- Analisis otomatis diff suntingan/penolakan untuk fitur P1 (`propose_brand_rule` - Agen Belajar dari Koreksi).

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| Route UI | `app/(app)/approvals/page.tsx` | Halaman Panel Persetujuan (Server Component dalam `<Suspense>`). |
| Komponen UI | `components/features/approvals-workspace.tsx` | Tab `Menunggu` / `Disetujui` / `Ditolak`, inspeksi payload & diff klaim, dialog sunting & setujui, serta tombol tolak dengan alasan opsional. |
| API Route | `app/api/approvals/route.ts` | `GET`: daftar seluruh `approval_requests` milik brand aktif beserta konteks item terkait. |
| API Route | `app/api/approvals/[id]/decide/route.ts` | `POST`: eksekusi keputusan `approved` / `rejected` dengan penegakan *Crisis Lock* dan *Claim Lock* di server serta pembaruan status entitas terkait. |
| Query | `lib/approvals/queries.ts` | Query terisolasi per `brand_id` untuk antrean persetujuan dan metadata terkait. |
| Validasi Zod | `lib/validations/approvals.ts` | `approvalDecisionSchema`, `getApprovalActionLabel`, dan `getApprovalSourceHref`. |
| Unit Test | `lib/__tests__/approvals.test.ts` | Pengujian validasi keputusan dan pemetaan label/tautan sumber. |

### `/agent` (Direncanakan - Fase 2)
- Worker di `/agent` wajib memeriksa ulang status `approval_requests` dan flag `automation_paused` sebelum mengeksekusi aksi terjadwal.

---

## 3. Dampak Skema Database & Validasi Zod

### Tabel Database Terkait (Sudah Tersedia di `db/schema/`)
- `approval_requests`: `brand_id`, `action_type`, `payload_json`, `status`, `reviewed_by`, `reviewed_at`.
- Entitas yang diperbarui saat keputusan dijalankan: `campaigns`, `content_drafts`, `draft_fact_links`, `messages`, dan `execution_traces`.
- Tidak memerlukan migrasi tabel baru.

### Skema Zod (`lib/validations/approvals.ts`)
- `approvalDecisionSchema`: `decision` (`"approved" | "rejected"`), `editedBody`, `editedSubject`, dan `reason` opsional.

---

## 4. Langkah Verifikasi

1. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/approvals.test.ts` lulus.
2. **Lint & Build:**
   ```powershell
   bun run build
   ```
3. **Manual End-to-End (Browser):**
   - Buka `/approvals` dan periksa tab `Menunggu`, `Disetujui`, serta `Ditolak`.
   - Aktifkan **Tombol Krisis** dari header, lalu coba setujui item berisiko dan pastikan server menolak karena *Crisis Lock*.
   - Nonaktifkan Tombol Krisis, uji **Sunting & Setujui** serta **Tolak**, lalu pastikan item berpindah tab dan bertahan setelah refresh.

