# Plan P0: Inbox Agent Tiga Tingkat (Email & WhatsApp Business)

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo)  
> **Status Saat Ini:** UI dan core API Next.js selesai (klasifikasi deterministik lokal); klasifikasi AI/LLM dan webhook eksternal berada di Fase 1/2 (`/agent`).  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `db/`)

---

## 1. Tujuan & Ruang Lingkup

Menyediakan workspace **Inbox** terpadu untuk mengelola percakapan masuk lintas WhatsApp Business dan Email dengan kebijakan balasan tiga tingkat risiko:

- **Aman:** pertanyaan umum seperti jam operasional, FAQ, atau cakupan layanan dapat dibalas otomatis (dengan rujukan fakta `brand_facts`).
- **Sensitif:** pertanyaan harga, diskon, kontrak, atau jadwal rapat menjadi draf AI yang wajib disetujui manusia sebelum dikirim.
- **Berisiko:** komplain, keterlambatan, hukum, atau topik di luar Brand Hub diteruskan ke manusia tanpa draf balasan otomatis.

Fitur tambahan yang dicakup:
- Indikator jendela balasan bebas 24 jam WhatsApp Business (`computeWhatsappWindow`).
- Aksi **Setujui & Kirim**, **Sunting Draf**, **Teruskan ke Manusia** (eskalasi), **Tandai Opt-out**, toggle otomatisasi per percakapan, serta balasan manual.
- **Simulator Pesan Masuk** untuk menguji alur ketiga tingkat risiko tanpa bergantung pada webhook eksternal.

### Di Luar Ruang Lingkup Saat Ini (Fase 1 Lanjutan & Fase 2 `/agent`)
- Webhook eksternal produksi (`/api/webhooks/email`, `/api/webhooks/whatsapp`) beserta verifikasi signature provider.
- Klasifikasi maksud berbasis Gemini API dengan isolasi prompt injection penuh di `/agent`.
- Pengiriman pesan keluar nyata ke Meta Cloud API / Email Provider (saat ini simulasi berlabel di sisi server).

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| Route UI | `app/(app)/inbox/page.tsx` | Halaman utama Inbox (Server Component dalam `<Suspense>`). |
| Route UI | `app/(app)/inbox/[section]/page.tsx` | Sub-rute tab Inbox (`conversations`, `simulate`, dll.). |
| Komponen UI | `components/features/inbox-workspace.tsx` | Daftar percakapan, detail pesan, badge 3 tingkat risiko, indikator jendela 24 jam WA, rujukan fakta, aksi eskalasi/opt-out/sunting/kirim, dan simulator pesan masuk. |
| API Route | `app/api/inbox/route.ts` | `GET`: daftar percakapan beserta pesan, status approval, dan jendela 24 jam WA. |
| API Route | `app/api/inbox/[id]/route.ts` | `POST`: eksekusi aksi `approve_and_send`, `edit_draft`, `escalate`, `toggle_opt_out`, `toggle_automation`, dan `send_manual_reply`. |
| API Route | `app/api/inbox/simulate/route.ts` | `POST`: membuat pesan masuk simulasi, menjalankan klasifikasi 3 tingkat, dan membuat `approval_requests` (untuk `sensitif`) atau auto-reply (untuk `aman`). |
| Query & Helper | `lib/inbox/queries.ts` | Query terisolasi per `brand_id` untuk percakapan, pesan, dan fakta rujukan. |
| Validasi Zod | `lib/validations/inbox.ts` | Skema `inboxDecisionSchema`, `simulateInboundSchema`, helper `computeWhatsappWindow`, dan `classifyInboundMessage`. |
| Seeder | `db/synthetic-seed.ts` | Data sintetis 3 tingkat: `CV Karya Logam` (`sensitif`), `UD Maju Bersama` (`berisiko`), dan `PT Mitra Pangan` (`aman`). |
| Unit Test | `lib/__tests__/inbox.test.ts` | Pengujian validasi keputusan, simulasi, jendela 24 jam WA, dan klasifikasi 3 tingkat. |

### `/agent` (Direncanakan - Fase 2)
- Klasifikasi intent & tingkat risiko berbasis LLM (Pydantic v2 schema + isolasi untrusted input).
- Generator draf balasan terikat `brand_facts` dengan target auto-reply `aman` `<= 30 detik` dan akurasi klasifikasi `>= 85%`.

---

## 3. Dampak Skema Database & Validasi Zod

### Tabel Database Terkait (Sudah Tersedia di `db/schema/`)
- `conversations`: `brand_id`, `lead_id`, `channel`, `opt_out`, `automation_enabled`, `last_inbound_at`.
- `messages`: `conversation_id`, `direction`, `body`, `risk_level`, `fact_ids`, `idempotency_key` (UNIQUE nullable).
- `approval_requests`: antrean persetujuan untuk `action_type = "send_message"`.
- `execution_traces`: jejak audit setiap aksi keputusan dan simulasi.
- Tidak memerlukan migrasi tabel baru.

### Skema Zod (`lib/validations/inbox.ts`)
- `inboxDecisionSchema`: validasi aksi `approve_and_send`, `edit_draft`, `escalate`, `toggle_opt_out`, `toggle_automation`, `send_manual_reply`.
- `simulateInboundSchema`: `companyName`, `channel` (`whatsapp`/`email`), `message`, dan `presetTier` (`auto`/`aman`/`sensitif`/`berisiko`).

---

## 4. Langkah Verifikasi

1. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/inbox.test.ts` lulus seluruhnya.
2. **Lint & Build:**
   ```powershell
   bun run build
   ```
3. **Manual End-to-End (Browser):**
   - Buka `/inbox` dengan sesi tamu dan pastikan 3 percakapan sintetis muncul (`Sensitif`, `Berisiko`, `Aman`).
   - Pada `CV Karya Logam`, sunting draf lalu uji tombol **Setujui & Kirim**.
   - Uji tombol **Tandai Opt-out** dan **Teruskan ke Manusia** lalu verifikasi perubahan status bertahan setelah refresh.
   - Buka tab simulator pesan masuk, kirim contoh pesan `aman`, `sensitif`, dan `berisiko`, lalu cek hasilnya di daftar percakapan dan `/approvals`.

