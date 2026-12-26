# Engineering Roadmap - BrandOps (Monorepo)

> **Acuan Produk:** [PRD.md](./PRD.md) · **Arsitektur Detail:** [ARCHITECTURE.md](./ARCHITECTURE.md)  
> **Stack Utama:**
> - **Root Monorepo (Next.js 16 + TypeScript + Tailwind CSS 4 + shadcn/ui Base UI + React Hook Form + Zod + Drizzle ORM):** Frontend UI + Core Backend Services (Route Handlers / Server Actions, Auth & Mode Tamu, CRUD Brand Hub, OAuth Vault, Guardrail Persetujuan, Webhook, Publisher, Tautan Atribusi).
> - **`/agent` (Python + FastAPI + Pydantic + Redis Worker):** Service khusus AI Agent Orchestrator, Tool Runtime, Cek Klaim, Klasifikasi Inbox, Safe Scraper, dan Job Queue Media/Scheduler.
> - **Data & Infra:** Neon Serverless PostgreSQL (shared DB), Redis, Gemini API, Vercel + Railway/Render.
>
> **Strategi Pengerjaan (3 Fase Utama):**
> - **Fase 0:** Penuntasan seluruh UI / Frontend untuk semua halaman yang ada.
> - **Fase 1:** Pengurusan seluruh logic Backend, autentikasi, database, guardrail server-side, dan integrasi core.
> - **Fase 2:** Pembuatan layanan AI Agents & Worker (`/agent`), integrasi end-to-end, benchmark PRD, dan deployment.

---

## 1. Arsitektur Monorepo & Batas Tanggung Jawab

```text
brand-ops/ (Monorepo)
├── app/                     # Next.js App Router (UI + API Route Handlers)
│   ├── api/                 # Core Services (Auth, Onboarding, Brand Hub, Approvals, OAuth, Webhooks, Publish, /r/[code])
│   ├── (auth)/              # Halaman Login & Register
│   ├── onboarding/          # Wizard Onboarding Data Perusahaan
│   └── (app)/               # Halaman UI Workspace (Dashboard, Brand Hub, Kampanye, Studio, Approvals, Publisher, Leads, Inbox, Analytics)
├── db/                      # Skema Drizzle ORM, migrasi SQL, dan seeder data sintetis
├── lib/                     # Shared TS: DB client/ORM, validasi Zod, Guardrail server-side, Auth, OAuth crypto, Agent HTTP client
├── components/              # Komponen UI (shadcn Base UI, Notra UI, fitur modul, Crisis Button, Trace drawer)
├── agent/                   # Python FastAPI + Pydantic + Redis Worker (khusus AI Agent - Fase 2)
│   ├── app/
│   │   ├── orchestrator/    # Planner & tool runner + execution tracer
│   │   ├── tools/           # plan_campaign, check_claims, generate_asset, find_leads, score_lead, classifier
│   │   ├── scraper/         # Safe scraper (robots.txt + anti-SSRF + rate limit)
│   │   └── workers/         # Redis worker (generate gambar/video, scheduled publish, retry)
│   └── pyproject.toml
├── docs/                    # PRD.md, roadmap.md, ARCHITECTURE.md, plan/
└── docker-compose.yml       # Local dev: PostgreSQL + Redis + Agent service
```

### Prinsip Pemisahan Tanggung Jawab
- **Next.js (Frontend + Core Services):** Semua UI halaman, CRUD, autentikasi, mode tamu, enkripsi token OAuth, penegakan *guardrail* persetujuan di server, webhook receiver (Email/WhatsApp), penerbitan konten dengan *idempotency key*, dan *redirect* tautan berkode `/r/[code]`.
- **`/agent` (Python FastAPI + Worker):** Semua proses yang berat di AI/NLP, orkestrasi multi-tool Gemini API, ekstraksi & verifikasi klaim (`check_claims`), klasifikasi 3 tingkat pesan masuk, *safe scraping* lanjut, dan eksekusi *background job* (generate gambar & jadwal unggah via Redis).
- **Komunikasi Internal:** Next.js memanggil `/agent` lewat internal REST API ber-token (`AGENT_INTERNAL_SECRET`) atau menaruh job ke Redis. Semua *execution trace* ditulis ke PostgreSQL yang sama agar langsung tampil di UI.

---

## 2. Desain Data Inti (PostgreSQL)

Semua tabel operasional wajib memiliki `brand_id` untuk isolasi data per brand dan mendukung penghapusan penuh (UU PDP). Skema dan migrasi dikelola terpusat melalui Drizzle ORM di root monorepo (`db/schema/`), lalu dibaca juga oleh `/agent`.

| Tabel | Kolom Kunci | Peran Teknis |
| --- | --- | --- |
| `users` & `sessions` | `id`, `email`, `password_hash`, `token_hash`, `is_guest`, `active_brand_id`, `expires_at` | Autentikasi akun & sesi mode tamu terisolasi |
| `brands` | `id`, `name`, `industry`, `company_size`, `website_url`, `target_audience`, `bio`, `colors`, `tone_of_voice`, `primary_channels`, `automation_paused`, `is_guest_demo`, `onboarding_completed_at` | Profil perusahaan/brand, status onboarding, & status **Tombol Krisis** global |
| `brand_facts` | `id`, `brand_id`, `category`, `key`, `value`, `source_url`, `version`, `updated_at` | Sumber kebenaran tunggal (produk, harga, SLA, FAQ, kontak) |
| `campaigns` | `id`, `brand_id`, `prompt`, `plan_json`, `status` | Rencana kampanye hasil `plan_campaign` |
| `content_drafts` | `id`, `brand_id`, `campaign_id`, `channel`, `caption`, `media_job_id`, `claim_status`, `approval_status`, `scheduled_at` | Draf konten & status kelayakan publikasi |
| `draft_fact_links` | `id`, `draft_id`, `fact_id`, `fact_version_used`, `claim_text`, `status` | Relasi klaim ke fakta untuk invalidasi otomatis saat fakta berubah |
| `publish_jobs` | `id`, `draft_id`, `idempotency_key`, `status`, `retry_count`, `external_post_id`, `error_message` | Mencegah unggahan ganda saat *retry* |
| `leads` | `id`, `brand_id`, `company_name`, `contact_email`, `contact_phone`, `source_url`, `score`, `score_reason`, `attribution_link_id` | Prospek dari scraping/CSV + skor + asal konten |
| `conversations` & `messages` | `id`, `brand_id`, `lead_id`, `channel`, `direction`, `body`, `risk_level`, `fact_ids`, `opt_out`, `automation_enabled`, `last_inbound_at` | Inbox Email/WA, jendela 24 jam WA, & log eskalasi |
| `approval_requests` | `id`, `brand_id`, `action_type`, `payload_json`, `status`, `reviewed_by`, `reviewed_at` | Antrean persetujuan *server-side* |
| `execution_traces` | `id`, `brand_id`, `run_id`, `tool_name`, `input_json`, `output_json`, `approval_id`, `latency_ms`, `created_at` | Jejak audit seluruh pemanggilan tool agen |
| `attribution_links` & `deals` | `code`, `draft_id`, `clicks`, `lead_id`, `deal_status` (`open`/`won`/`lost`) | Tautan berkode untuk **Jejak Konten ke Transaksi** |
| `oauth_tokens` | `id`, `brand_id`, `provider`, `encrypted_access_token`, `encrypted_refresh_token`, `revoked_at` | Penyimpanan token OAuth terenkripsi & bisa dicabut |

---

## 3. Kontrak Guardrail & Tool Agen

### Aturan Guardrail Wajib di Server (Bukan Diputuskan LLM)
1. **Enforcement Persetujuan:** Aksi berisiko (`plan_campaign`, `publish_post`, `send_message` selain tingkat `Aman`) tidak boleh langsung dieksekusi; layer server Next.js wajib membuat record di `approval_requests` dan baru memicu eksekusi setelah status `approved`.
2. **Crisis Lock:** Jika `brands.automation_paused = true`, baik endpoint Next.js maupun worker di `/agent` (publish terjadwal, *outreach*, *auto-reply*) wajib menolak eksekusi.
3. **Claim Lock:** `publish_post` dan `send_message` ditolak di server jika masih ada klaim berstatus `tanpa_sumber` atau `kedaluwarsa`.
4. **Prompt Injection Isolation:** Teks hasil scraping dan pesan masuk selalu dibungkus sebagai data terstruktur (*untrusted input*) di `/agent`, tidak pernah digabung ke instruksi sistem.

### Daftar Tool P0 vs P1
- **P0 (Wajib):** `get_brand_facts`, `plan_campaign`, `check_claims`, `generate_asset`, `publish_post`, `find_leads`, `score_lead`, `send_message`, `analyze_performance`, `trace_attribution`, `pause_automation`.
- **P1 (Opsional jika P0 stabil):** `review_draft`, `propose_brand_rule`, `daily_brief`.

---

## 4. Tahapan Pengembangan (Fase 0, Fase 1, Fase 2)

### Fase 0: Semua UI / Frontend untuk Seluruh Halaman

Fokus utama Fase 0 adalah menuntaskan seluruh antarmuka (layout, komponen `shadcn/ui` Base UI + Notra UI, responsivitas mobile sampai desktop, aksesibilitas keyboard, serta state loading/empty/error) untuk semua halaman di aplikasi.

- **Entry, Autentikasi & Onboarding**
  - [x] Beranda / Landing Entry (`app/page.tsx`) dengan tombol Mode Tamu & navigasi masuk.
  - [x] Halaman Login (`app/(auth)/login/page.tsx`) & Register (`app/(auth)/register/page.tsx`).
  - [x] Halaman Onboarding Data Perusahaan 4 langkah memakai Notra UI `Stepper` (`app/onboarding/page.tsx`).
- **Workspace Shell Global**
  - [x] Layout Workspace (`app/(app)/layout.tsx` & `AppShell`): sidebar datar 9 modul, Account & Brand Switcher + Logout di footer, header judul dinamis, dan **Tombol Krisis** + banner status krisis.
  - [ ] Drawer **Execution Trace** global di header untuk menampilkan kronologi pemanggilan tool agen (`tool_name`, `latency_ms`, status approval, payload).
- **UI Seluruh Halaman Modul**
  - [x] **Dashboard** (`app/(app)/dashboard/page.tsx`): ringkasan profil perusahaan, fakta Brand Hub, draf konten, prospek, trace terbaru, dan kartu OAuth Token Vault.
  - [x] **Brand Hub** (`app/(app)/brand-hub/[section]/page.tsx`): tab Profil brand (lihat/sunting/hapus UU PDP), tab FAQ & fakta berversi, serta tab Cek konsistensi + salin teks per kanal.
  - [x] **Inbox** (`app/(app)/inbox/page.tsx` & `[section]`): daftar percakapan masuk dengan badge 3 tingkat (`Aman`, `Sensitif`, `Berisiko`), detail percakapan + jendela 24 jam WA, kartu draf balasan AI beserta rujukan fakta, aksi eskalasi, opt-out, sunting draf, dan simulator pesan masuk.
  - [x] **Lead Finder** (`app/(app)/leads/page.tsx` & `[section]`): tabel responsif prospek + skor ICP, panel detail & draf outreach, tab Impor CSV, dan tab Ekstrak Situs.
  - [x] **Kampanye** (`app/(app)/campaigns/page.tsx` & `[section]`): form instruksi kampanye, tampilan rencana sub-tugas yang dipecah agen, dan tombol tinjau/setujui rencana.
  - [x] **Content Studio** (`app/(app)/studio/page.tsx` & `[section]`): kalender konten, editor caption & status antrean pembuatan gambar generatif, serta tampilan **Cek Klaim** (highlight `bersumber`, `kedaluwarsa`, `tanpa_sumber` dan indikator kunci tombol terbit).
  - [x] **Panel Persetujuan** (`app/(app)/approvals/page.tsx`): tab `Menunggu` / `Disetujui` / `Ditolak`, inspeksi draf & *diff* klaim kedaluwarsa, serta tombol Setujui, Sunting & Setujui, atau Tolak.
  - [x] **Publisher** (`app/(app)/publisher/page.tsx` & `[section]`): pratinjau per platform, daftar jadwal & status unggahan (termasuk alasan gagal dan coba ulang), serta halaman koneksi kanal OAuth.
  - [x] **Analytics** (`app/(app)/analytics/page.tsx` & `[section]`): funnel **Jejak Konten ke Transaksi** (konten organik -> klik `/r/[code]` -> percakapan -> prospek -> transaksi `open`/`won`/`lost`) dan tampilan saran revisi kampanye beserta dasarnya.

**Target Selesai Fase 0:** Seluruh halaman di `app/` sudah memiliki UI final yang fungsional secara interaksi, responsif di mobile/tablet/desktop, lolos `bun run lint` & `bun run build`, tanpa tersisa halaman placeholder.

---

### Fase 1: Logic Backend, Auth, Database, Guardrail & Core Services (Next.js)

Fokus utama Fase 1 adalah memastikan seluruh logika backend, keamanan, autentikasi, persistensi database, guardrail server-side, dan integrasi eksternal inti berjalan utuh dan teruji di sisi server Next.js (`app/api/*`, `lib/`, `db/`, `proxy.ts`).

- **Database, Auth & Proteksi Sesi**
  - [x] Skema PostgreSQL (16 tabel) via Drizzle ORM, migrasi `drizzle-kit`, adapter dual-driver Neon Serverless & PostgreSQL lokal (`db/`), serta seeder data sintetis (`db/synthetic-seed.ts`, `db/seed.ts`).
  - [x] Auth API (`scrypt` + `HttpOnly` cookie): `register`, `login`, `logout`, `me`, `guest` terisolasi, dan `PATCH /api/session/brand`.
  - [ ] Aktifkan penuh proteksi rute sesi di `proxy.ts` dan verifikasi akses ketat di semua Server Component / Route Handler (mengakhiri mode bypass development).
  - [ ] Implementasi *rate limiter* dan kuota pemakaian per sesi tamu (Redis / server-side store).
- **Core CRUD, Guardrail & Keamanan**
  - [x] Onboarding & Brand Hub API: `/api/onboarding`, CRUD `brands` (termasuk hapus kaskade UU PDP), CRUD `brand_facts` berversi (`version + 1`), dan **Trigger Invalidasi Fakta** otomatis (`draft_fact_links` -> `kedaluwarsa`, `content_drafts` -> `on_hold`, buat `approval_requests`).
  - [x] **Tombol Krisis** (`PATCH /api/brands/[id]/crisis`) dan OAuth Token Vault AES-256-GCM (`lib/crypto.ts`, `/api/oauth/tokens/*`).
  - [x] Core API **Inbox** (`/api/inbox`, `/api/inbox/[id]`, `/api/inbox/simulate`) & **Lead Finder** (`/api/leads`, `/api/leads/import` CSV + deduplikasi, `/api/leads/scrape` anti-SSRF + `robots.txt`, `/api/leads/[id]/outreach`).
  - [x] Core API **Panel Persetujuan Terpusat** (`/api/approvals`, `/api/approvals/[id]/decide`) dengan penegakan *Crisis Lock* dan *Claim Lock* di server.
  - [ ] Core API **Kampanye & Content Studio** (`/api/campaigns/*`, `/api/content/*`, endpoint polling/SSE status media job).
  - [ ] Core API **Publisher & OAuth Nyata** (`/api/publish/oauth/*` untuk 1 kanal sosial P0, `POST /api/publish` dengan `idempotency_key` unik & *retry exponential backoff*).
  - [ ] Core API **Webhook Eksternal** (`/api/webhooks/email`, `/api/webhooks/whatsapp` dengan validasi signature dan penegakan jendela 24 jam `last_inbound_at` + template).
  - [ ] Core API **Atribusi, Transaksi & Trace** (`GET /r/[code]` catat klik & redirect, `/api/analytics/*` + update status `deals`, dan `GET /api/traces`).
- **Pengujian Backend**
  - [ ] Automated tests (`vitest`) untuk auth, enkripsi OAuth, guardrail persetujuan server-side, invalidasi fakta otomatis, idempotency publish, anti-SSRF, dan penghapusan data UU PDP.

**Target Selesai Fase 1:** Seluruh fitur backend non-LLM, autentikasi penuh, guardrail server-side, webhook, OAuth, dan atribusi `/r/[code]` berjalan stabil dengan cakupan tes terverifikasi.

---

### Fase 2: Pembuatan AI Agents, Redis Worker & Pengujian End-to-End (`/agent`)

Fokus utama Fase 2 adalah membangun layanan agen AI & background worker terpisah di folder `/agent` (Python FastAPI + Pydantic v2 + Redis Worker + Gemini API), menghubungkannya ke Next.js, menguji metrik PRD, dan merilis ke produksi.

- **Pondasi Service `/agent` & Job Queue**
  - [ ] Lengkapi `docker-compose.yml` untuk menjalankan `postgres`, `redis`, `agent` (FastAPI), dan `agent-worker` (ARQ/RQ) secara berdampingan.
  - [ ] Inisialisasi service Python di `/agent`: FastAPI, Pydantic v2, middleware autentikasi `X-Internal-Secret`, koneksi async PostgreSQL (`asyncpg` SSL ke Neon), dan Redis Worker.
  - [ ] Bangun typed HTTP client di Next.js (`lib/agent-client.ts`) dengan validasi Zod di pengirim dan Pydantic v2 di penerima.
- **Orchestrator & Tool Agen P0 (Gemini API)**
  - [ ] **Agent Orchestrator & Execution Tracer:** eksekusi tool terstruktur dengan pencatatan otomatis ke `execution_traces`.
  - [ ] **`get_brand_facts` & `plan_campaign`:** memecah instruksi kampanye menjadi sub-tugas konten & prospek (target **<= 15 detik**).
  - [ ] **`check_claims`:** ekstraksi klaim pada draf/balasan, verifikasi terhadap `brand_facts`, dan penulisan `draft_fact_links` (`bersumber`, `kedaluwarsa`, `tanpa_sumber`).
  - [ ] **`generate_asset` & Scheduled Publish Worker:** generasi kalender/caption (sinkron), gambar generatif (asinkron via Redis worker), serta worker publish terjadwal yang memeriksa ulang `automation_paused` dan `claim_status` tepat sebelum terbit.
  - [ ] **`find_leads` & `score_lead` (AI-enhanced):** safe scraper Python (`robots.txt`, anti-SSRF DNS, *rate limit* per domain di Redis) + penilaian prospek & alasan terstruktur.
  - [ ] **Inbox Intent & Risk Classifier (`Aman` / `Sensitif` / `Berisiko`):** klasifikasi 3 tingkat dengan isolasi *prompt injection* (*untrusted input*) + balasan berbasis `brand_facts` (target auto-reply Aman **<= 30 detik**).
  - [ ] **`trace_attribution` & `analyze_performance`:** evaluasi performa konten organik sampai transaksi & saran revisi rencana kampanye beserta dasarnya.
  - [ ] Impor fakta awal dari URL situs perusahaan ke Brand Hub.
- **Pengujian Agen, Benchmark PRD & Deployment**
  - [ ] Automated tests (`pytest` di `/agent`): anti-SSRF, `robots.txt`, ketahanan *prompt injection*, dan `check_claims`.
  - [ ] **Benchmark Metrik PRD:** akurasi klasifikasi Inbox **>= 85%** pada 30 sampai 50 pesan uji sintetis, latency `plan_campaign` **<= 15 detik**, auto-reply Aman **<= 30 detik**, dan **100%** klaim/balasan merujuk `brand_fact_id`.
  - [ ] Uji penuh alur *end-to-end* (Alur 1 -> Alur 2 -> Alur 3 + skenario demo ubah harga di Brand Hub -> draf ditahan -> disetujui -> terbit -> atribusi prospek).
  - [ ] Deploy root Next.js ke **Vercel** dan `/agent` + Worker + Redis ke **Railway/Render**, lalu *smoke test* pada URL publik mode tamu.

**Target Selesai Fase 2:** Seluruh siklus konten, publikasi, prospek, percakapan, transaksi, dan evaluasi berjalan utuh bersama layanan `/agent` dan siap demo publik.

---

## 5. Pemetaan Service: Next.js vs `/agent`

| Modul | Ditangani di Next.js (`app/api/*` & UI - Fase 0 & 1) | Ditangani di `/agent` (FastAPI + Worker - Fase 2) |
| --- | --- | --- |
| **Onboarding & Brand Hub** | Wizard onboarding, CRUD brand & fakta, versioning, trigger invalidasi draf, cek konsistensi UI | Impor & ekstraksi fakta awal dari URL (safe scraper + LLM) |
| **Kampanye & Agen** | UI instruksi & rencana, simpan status, tampilan *Execution Trace* | `plan_campaign`, orkestrasi tool, penulisan trace |
| **Persetujuan & Krisis** | Enforcement `approval_requests`, keputusan user, **Tombol Krisis** | Menghormati flag `automation_paused` & status approval sebelum aksi |
| **Content Studio** | Editor konten, highlight klaim, kunci tombol publish, polling/SSE job | `generate_asset` (teks + worker gambar), `check_claims` |
| **Publisher** | OAuth flow & token vault, `publish_post` + `idempotency_key`, pratinjau | Worker *scheduled publish* & *retry* terjadwal |
| **Lead Finder** | Upload CSV, deduplikasi, UI tabel prospek & draf outreach | `find_leads` (safe scraper `robots.txt` + anti-SSRF), `score_lead` |
| **Inbox Agent** | Webhook Email/WA, cek jendela 24 jam, `send_message`, opt-out, eskalasi | Klasifikasi 3 tingkat risiko + generate balasan berbasis `brand_facts` |
| **Analytics** | Redirect `/r/[code]`, catat klik/atribusi, status transaksi (`deals`) | `trace_attribution`, `analyze_performance` & saran revisi rencana |

---

## 6. Roadmap Teknis P1 & Pasca-Rilis

### P1 (Dikerjakan Hanya Jika Seluruh Fase 0 sampai Fase 2 Stabil)
- **Content Studio (`/agent` worker):** Pipeline generasi video pendek dengan batas kuota ketat.
- **Uji Sebelum Terbit (`review_draft` di `/agent`):** Evaluator multi-kriteria (gaya bahasa, klaim berisiko, format kanal, keberatan persona pembeli) sebelum masuk persetujuan.
- **Agen Belajar dari Koreksi (`propose_brand_rule` di `/agent`):** Analisis diff suntingan/penolakan dari `approval_requests` untuk mengusulkan aturan baru per brand (aktif setelah disetujui di Next.js).
- **Ringkasan Harian (`daily_brief`):** Job harian agregasi draf menunggu, prospek hangat, pesan belum terjawab, dan sisa kuota model.
- **Integrasi Tambahan:** Pembaruan profil via API yang mengizinkan, kanal publikasi tambahan, *follow-up* terjadwal Inbox Agent, pencarian prospek lebih luas.

### Pasca-Rilis (Skala Produk)
- Sinkronisasi profil lintas semua platform & dukungan penuh seluruh media sosial.
- Editor video terintegrasi di browser.
- Analitik lintas platform & integrasi dua arah ke CRM eksternal.
- Ekspansi Inbox Agent ke kanal chat tambahan.
