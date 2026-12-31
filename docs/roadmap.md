# Engineering Roadmap - BrandOps (Monorepo)

> **Acuan Produk:** [PRD.md](./PRD.md) · **Arsitektur Detail:** [ARCHITECTURE.md](./ARCHITECTURE.md)  
> **Stack Utama:**
>
> - **Root Monorepo (Next.js 16 + TypeScript + Tailwind CSS 4 + shadcn/ui Base UI + React Hook Form + Zod + Drizzle ORM):** Frontend UI + Core Backend Services (Route Handlers, Auth & Mode Tamu, CRUD Brand Hub, OAuth Vault, Guardrail Persetujuan, Webhook, Publisher, Tautan Atribusi) + **AI Agents (pemanggilan Gemini API langsung di server Next.js)**.
> - **`/scraper` (Python + FastAPI + Pydantic v2):** Layanan ringan khusus **Safe Web Scraping** (`robots.txt`, DNS anti-SSRF, ekstraksi HTML/kontak publik) untuk Lead Finder dan impor URL Brand Hub.
> - **Data & Infra Serverless:** Neon Serverless PostgreSQL, Upstash Redis Serverless (REST API), Gemini API, Vercel (Next.js) + Railway/Render (Python `/scraper`).
>
> **Strategi Pengerjaan (3 Fase Utama):**
>
> - **Fase 0:** Penuntasan seluruh UI / Frontend untuk semua halaman yang ada.
> - **Fase 1:** Pengurusan seluruh logic Backend, autentikasi, database, guardrail server-side, dan integrasi core.
> - **Fase 2:** Integrasi **AI Agents langsung di Next.js (Gemini API)**, layanan **Python Safe Scraper (`/scraper`)**, benchmark PRD, dan deployment.

---

## 1. Arsitektur Monorepo & Batas Tanggung Jawab

```text
brand-ops/ (Monorepo)
├── app/                     # Next.js App Router (UI + Core API + AI Agents)
│   ├── api/                 # Auth, Onboarding, Brand Hub, Campaigns, Content, Approvals, OAuth, Webhooks, Publish, Leads, Inbox, Analytics, Traces
│   ├── (auth)/              # Halaman Login & Register
│   ├── onboarding/          # Wizard Onboarding Data Perusahaan
│   ├── r/[code]/            # Redirect atribusi klik
│   ├── kontak/[code]/       # Formulir kontak publik tujuan tautan berkode
│   └── (app)/               # Workspace UI (Dashboard, Brand Hub, Kampanye, Studio, Approvals, Publisher, Leads, Inbox, Analytics, Pengaturan)
├── db/                      # Skema Drizzle ORM, migrasi SQL, dan seeder data sintetis
├── lib/
│   ├── agents/              # AI Agents Next.js: Gemini client, planner, claim-checker, inbox classifier, lead scorer, analyst, tracer (Fase 2)
│   ├── guardrails/          # Engine guardrail server-side (Crisis, Claim, Opt-out, WA 24h, Publish backoff)
│   ├── validations/         # Skema Zod bersama (form client, API server, structured output LLM)
│   ├── oauth/               # OAuth 2.0 flow & anti-CSRF state
│   ├── publisher/           # LinkedIn (P0), X (P1), dan penjadwal
│   ├── messaging/           # WhatsApp Cloud API & email Resend
│   ├── follow-ups/          # Follow-up terjadwal (P1)
│   ├── media/               # Video & storyboard (P1)
│   ├── dashboard/           # Ringkasan Harian & data grafik (P1)
│   ├── webhooks/            # Verifikasi HMAC-SHA256 WhatsApp & Email
│   ├── rate-limit.ts        # Upstash Redis REST rate limiter & kuota tamu (+ fallback in-memory)
│   ├── scraper-client.ts    # Typed HTTP client dari Next.js ke Python /scraper (Fase 2)
│   └── crypto.ts            # Enkripsi AES-256-GCM token OAuth
├── components/              # Komponen UI (shadcn Base UI, Notra UI, fitur modul, CrisisControl, ExecutionTraceDrawer)
├── scraper/                 # Python FastAPI + Pydantic v2 khusus Safe Web Scraping (Fase 2)
│   ├── app/
│   │   ├── main.py          # FastAPI entrypoint + X-Internal-Secret
│   │   ├── ssrf.py          # DNS anti-SSRF & blokir IP privat/metadata
│   │   ├── robots.py        # Kepatuhan robots.txt
│   │   └── extractor.py     # Ekstraksi kontak publik & ringkasan halaman perusahaan
│   └── pyproject.toml
└── docs/                    # PRD.md, roadmap.md, ARCHITECTURE.md, plan/
```

### Prinsip Pemisahan Tanggung Jawab

- **Next.js (Frontend + Core Services + AI Agents):** Seluruh UI halaman, CRUD, autentikasi, mode tamu, enkripsi token OAuth, penegakan _guardrail_ persetujuan di server, webhook receiver (Email/WhatsApp), penerbitan konten dengan _idempotency key_, _redirect_ tautan berkode `/r/[code]`, **serta seluruh orkestrasi AI Agent & pemanggilan Gemini API langsung** (`plan_campaign`, `check_claims`, klasifikasi 3 tingkat Inbox, `score_lead`, `generate_asset`, `analyze_performance`, _execution trace_).
- **`/scraper` (Python FastAPI khusus Scraping):** Khusus pengambilan & ekstraksi halaman web publik secara aman (`robots.txt`, DNS anti-SSRF, batas ukuran/timeout, parsing HTML kontak & profil perusahaan). Bersifat _stateless_, tidak terhubung langsung ke PostgreSQL, dan hanya dipanggil dari server Next.js via `X-Internal-Secret`.

---

## 2. Desain Data Inti (PostgreSQL)

Semua tabel operasional wajib memiliki `brand_id` untuk isolasi data per brand dan mendukung penghapusan penuh (UU PDP). Skema dan migrasi dikelola terpusat melalui Drizzle ORM di root monorepo (`db/schema/`).

| Tabel                         | Kolom Kunci                                                                                                                                                                                       | Peran Teknis                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `users` & `sessions`          | `id`, `email`, `password_hash`, `token_hash`, `is_guest`, `active_brand_id`, `expires_at`                                                                                                         | Autentikasi akun & sesi mode tamu terisolasi                                  |
| `brands`                      | `id`, `name`, `industry`, `company_size`, `website_url`, `target_audience`, `bio`, `colors`, `tone_of_voice`, `primary_channels`, `automation_paused`, `is_guest_demo`, `onboarding_completed_at` | Profil perusahaan/brand, status onboarding, & status **Tombol Krisis** global |
| `brand_facts`                 | `id`, `brand_id`, `category`, `key`, `value`, `source_url`, `version`, `updated_at`                                                                                                               | Sumber kebenaran tunggal (produk, harga, SLA, FAQ, kontak)                    |
| `campaigns`                   | `id`, `brand_id`, `prompt`, `plan_json`, `status`                                                                                                                                                 | Rencana kampanye hasil `plan_campaign`                                        |
| `content_drafts`              | `id`, `brand_id`, `campaign_id`, `channel`, `caption`, `media_job_id`, `claim_status`, `approval_status`, `scheduled_at`                                                                          | Draf konten & status kelayakan publikasi                                      |
| `draft_fact_links`            | `id`, `draft_id`, `fact_id`, `fact_version_used`, `claim_text`, `status`                                                                                                                          | Relasi klaim ke fakta untuk invalidasi otomatis saat fakta berubah            |
| `publish_jobs`                | `id`, `draft_id`, `idempotency_key`, `status`, `retry_count`, `external_post_id`, `error_message`                                                                                                 | Mencegah unggahan ganda saat _retry_                                          |
| `leads`                       | `id`, `brand_id`, `company_name`, `contact_email`, `contact_phone`, `source_url`, `score`, `score_reason`, `attribution_link_id`                                                                  | Prospek dari scraping/CSV + skor + asal konten                                |
| `conversations` & `messages`  | `id`, `brand_id`, `lead_id`, `channel`, `direction`, `body`, `risk_level`, `fact_ids`, `opt_out`, `automation_enabled`, `last_inbound_at`                                                         | Inbox Email/WA, jendela 24 jam WA, & log eskalasi                             |
| `approval_requests`           | `id`, `brand_id`, `action_type`, `payload_json`, `status`, `reviewed_by`, `reviewed_at`                                                                                                           | Antrean persetujuan _server-side_                                             |
| `execution_traces`            | `id`, `brand_id`, `run_id`, `tool_name`, `input_json`, `output_json`, `approval_id`, `latency_ms`, `created_at`                                                                                   | Jejak audit seluruh pemanggilan tool agen                                     |
| `attribution_links` & `deals` | `code`, `draft_id`, `clicks`, `lead_id`, `deal_status` (`open`/`won`/`lost`)                                                                                                                      | Tautan berkode untuk **Jejak Konten ke Transaksi**                            |
| `oauth_tokens`                | `id`, `brand_id`, `provider`, `encrypted_access_token`, `encrypted_refresh_token`, `revoked_at`                                                                                                   | Penyimpanan token OAuth terenkripsi & bisa dicabut                            |

Tambahan P1: `follow_ups` (follow-up terjadwal per percakapan), `brand_rules` (aturan `proposed`, `active`, atau `dismissed`), dan kolom `content_drafts.video_job`. Koreksi pengguna dicatat di `execution_traces` (`tool_name = user_correction`).

---

## 3. Kontrak Guardrail & Tool Agen

### Aturan Guardrail Wajib di Server (Bukan Diputuskan LLM)

1. **Enforcement Persetujuan:** Aksi berisiko (`plan_campaign`, `publish_post`, `send_message` selain tingkat `Aman`) tidak boleh langsung dieksekusi; layer server Next.js wajib membuat record di `approval_requests` dan baru memicu eksekusi setelah status `approved`.
2. **Crisis Lock:** Jika `brands.automation_paused = true`, seluruh eksekusi otomatisasi (publish terjadwal, _outreach_, _auto-reply_) wajib ditolak di server.
3. **Claim Lock:** `publish_post` dan `send_message` ditolak di server jika masih ada klaim berstatus `tanpa_sumber` atau `kedaluwarsa`.
4. **Prompt Injection Isolation:** Teks hasil scraping dari `/scraper` dan pesan masuk selalu dibungkus sebagai data terstruktur (_untrusted input_) saat diproses oleh modul AI Agent di Next.js (`lib/agents/*`), tidak pernah digabung ke instruksi sistem.

### Daftar Tool P0 vs P1

- **P0 (Wajib):** `get_brand_facts`, `plan_campaign`, `check_claims`, `generate_asset`, `publish_post`, `find_leads` (via Python `/scraper`), `score_lead`, `send_message`, `analyze_performance`, `trace_attribution`, `pause_automation`.
- **P1 (sudah diimplementasikan):** `review_draft`, `propose_brand_rule`, `daily_brief`.

---

## 4. Tahapan Pengembangan (Fase 0, Fase 1, Fase 2)

### Fase 0: Semua UI / Frontend untuk Seluruh Halaman

Fokus utama Fase 0 adalah menuntaskan seluruh antarmuka (layout, komponen `shadcn/ui` Base UI + Notra UI, responsivitas mobile sampai desktop, aksesibilitas keyboard, serta state loading/empty/error) untuk semua halaman di aplikasi.

- **Entry, Autentikasi & Onboarding**
  - [x] Beranda / Landing Entry (`app/page.tsx`) dengan tombol Mode Tamu & navigasi masuk.
  - [x] Halaman Login (`app/(auth)/login/page.tsx`) & Register (`app/(auth)/register/page.tsx`).
  - [x] Halaman Onboarding Data Perusahaan 4 langkah memakai Notra UI `Stepper` (`app/onboarding/page.tsx`).
- **Workspace Shell Global**
  - [x] Layout Workspace (`app/(app)/layout.tsx` & `AppShell`): sidebar datar terkelompok 4 bagian, Account & Brand Switcher + Logout di footer, header judul dinamis, dan **Tombol Krisis** + banner status krisis.
  - [x] Drawer **Execution Trace** global di header untuk menampilkan kronologi pemanggilan tool agen (`tool_name`, `latency_ms`, status approval, payload).
- **UI Seluruh Halaman Modul**
  - [x] **Dashboard** (`app/(app)/dashboard/page.tsx`): ringkasan profil perusahaan, fakta Brand Hub, draf konten, prospek, dan trace terbaru.
  - [x] **Brand Hub** (`app/(app)/brand-hub/[section]/page.tsx`): tab Profil brand, tab FAQ & fakta berversi, serta tab Cek konsistensi + salin teks per kanal.
  - [x] **Inbox** (`app/(app)/inbox/page.tsx` & `[section]`): daftar percakapan masuk dengan badge 3 tingkat (`Aman`, `Sensitif`, `Berisiko`), detail percakapan + jendela 24 jam WA, kartu draf balasan AI beserta rujukan fakta, aksi eskalasi, opt-out, sunting draf, dan simulator pesan masuk.
  - [x] **Lead Finder** (`app/(app)/leads/page.tsx` & `[section]`): tabel responsif prospek + skor ICP, panel detail & draf outreach, tab Impor CSV, dan tab Ekstrak Situs.
  - [x] **Kampanye** (`app/(app)/campaigns/page.tsx` & `[section]`): form instruksi kampanye, pilihan kanal distribusi selaras OAuth, tampilan rencana sub-tugas, dan tombol tinjau/setujui rencana.
  - [x] **Content Studio** (`app/(app)/studio/page.tsx` & `[section]`): kalender konten, editor caption & status antrean pembuatan gambar generatif, serta tampilan **Cek Klaim** (highlight `bersumber`, `kedaluwarsa`, `tanpa_sumber` dan indikator kunci tombol terbit).
  - [x] **Panel Persetujuan** (`app/(app)/approvals/page.tsx`): tab `Menunggu` / `Disetujui` / `Ditolak`, inspeksi draf & _diff_ klaim kedaluwarsa, serta tombol Setujui, Sunting & Setujui, atau Tolak.
  - [x] **Publisher** (`app/(app)/publisher/page.tsx` & `[section]`): pratinjau per platform, daftar jadwal & status unggahan (termasuk alasan gagal dan coba ulang), dan tautan ke Pengaturan OAuth.
  - [x] **Analytics** (`app/(app)/analytics/page.tsx` & `[section]`): funnel **Jejak Konten ke Transaksi** (konten organik -> klik `/r/[code]` -> percakapan -> prospek -> transaksi `open`/`won`/`lost`) dan tampilan saran revisi kampanye beserta dasarnya.
  - [x] **Pengaturan Terpusat** (`app/(app)/settings/page.tsx`): pengelolaan 4 integrasi OAuth utama (`LinkedIn OAuth`, `Instagram Graph`, `Google OAuth`, `Meta OAuth WhatsApp`) dan penghapusan data permanen UU PDP.

**Target Selesai Fase 0:** Tuntas. Seluruh halaman di `app/` sudah memiliki UI final yang responsif, aksesibel, dan lulus build.

---

### Fase 1: Logic Backend, Auth, Database, Guardrail & Core Services (Next.js)

Fokus utama Fase 1 adalah memastikan seluruh logika backend non-LLM, keamanan, autentikasi, persistensi database, guardrail server-side, dan integrasi eksternal inti berjalan utuh dan teruji di sisi server Next.js (`app/api/*`, `lib/`, `db/`, `proxy.ts`).

- **Database, Auth & Proteksi Sesi**
  - [x] Skema PostgreSQL (16 tabel) via Drizzle ORM, migrasi `drizzle-kit`, adapter dual-driver Neon Serverless & PostgreSQL lokal (`db/`), serta seeder data sintetis (`db/synthetic-seed.ts`, `db/seed.ts`).
  - [x] Auth API (`scrypt` + `HttpOnly` cookie): `register`, `login`, `logout`, `me`, `guest` terisolasi, dan `PATCH /api/session/brand`.
  - [x] Aktifkan penuh proteksi rute sesi di `proxy.ts` dan verifikasi akses ketat di semua Server Component / Route Handler (mengakhiri mode bypass development).
  - [x] Implementasi _rate limiter_ dan kuota pemakaian per sesi tamu (Upstash Redis Serverless / fallback in-memory).
- **Core CRUD, Guardrail & Keamanan**
  - [x] Onboarding & Brand Hub API: `/api/onboarding`, CRUD `brands` (termasuk hapus kaskade UU PDP), CRUD `brand_facts` berversi (`version + 1`), dan **Trigger Invalidasi Fakta** otomatis (`draft_fact_links` -> `kedaluwarsa`, `content_drafts` -> `on_hold`, buat `approval_requests`).
  - [x] **Tombol Krisis** (`PATCH /api/brands/[id]/crisis`) dan OAuth Token Vault AES-256-GCM (`lib/crypto.ts`, `/api/oauth/tokens/*`).
  - [x] Core API **Inbox** (`/api/inbox`, `/api/inbox/[id]`, `/api/inbox/simulate`) & **Lead Finder** (`/api/leads`, `/api/leads/import` CSV + deduplikasi, `/api/leads/scrape` anti-SSRF + `robots.txt`, `/api/leads/[id]/outreach`).
  - [x] Core API **Panel Persetujuan Terpusat** (`/api/approvals`, `/api/approvals/[id]/decide`) dengan penegakan _Crisis Lock_ dan _Claim Lock_ di server.
  - [x] Core API **Kampanye & Content Studio** (`/api/campaigns/*`, `/api/content/*`, endpoint polling/SSE status media job).
  - [x] Core API **Publisher & OAuth Nyata** (`/api/publish/oauth/*` untuk 1 kanal sosial P0, `POST /api/publish` dengan `idempotency_key` unik & _retry exponential backoff_).
  - [x] Core API **Webhook Eksternal** (`/api/webhooks/email`, `/api/webhooks/whatsapp` dengan validasi signature dan penegakan jendela 24 jam `last_inbound_at` + template).
  - [x] Core API **Atribusi, Transaksi & Trace** (`GET /r/[code]` catat klik & redirect, `/api/analytics/*` + update status `deals`, dan `GET /api/traces`).
- **Pengujian Backend**
  - [x] Automated tests (`vitest`) untuk auth, enkripsi OAuth, guardrail persetujuan server-side, invalidasi fakta otomatis, idempotency publish, anti-SSRF, dan penghapusan data UU PDP.

**Target Selesai Fase 1:** Tuntas. Seluruh fitur backend non-LLM, autentikasi penuh, guardrail server-side, webhook, OAuth, dan atribusi `/r/[code]` berjalan stabil dengan 58 unit test lulus.

---

### Fase 2: AI Agents di Next.js (Gemini API), Python Safe Scraper (`/scraper`) & Pengujian End-to-End

Fokus utama Fase 2 adalah mengaktifkan seluruh **AI Agents langsung di server Next.js** (memanggil Gemini API dengan output JSON tervalidasi Zod + fallback deterministik berlabel bila kuota habis) dan membangun layanan **Python FastAPI khusus untuk scraping (`/scraper`)**, lalu menguji metrik PRD dan merilis ke produksi.

- **AI Agents Native di Next.js (`lib/agents/*` + Gemini API)**
  - [x] **Gemini Client & Execution Tracer (`lib/agents/gemini.ts`):** wrapper pemanggilan Gemini API langsung dari Next.js dengan validasi _structured output_ Zod, timeout, batas kuota Upstash Redis, dan pencatatan otomatis ke `execution_traces`.
  - [x] **`plan_campaign` (`lib/agents/campaign-planner.ts`):** mengganti/meningkatkan planner deterministik di `/api/campaigns` agar memecah instruksi kampanye menjadi sub-tugas & kerangka konten berbasis `brand_facts` (target **<= 15 detik**, `plannerMode = "agent_gemini"`).
  - [x] **`check_claims` (`lib/agents/claim-checker.ts`):** ekstraksi & verifikasi klaim (angka maupun naratif) pada draf/balasan terhadap `brand_facts` di `/api/content/[id]/check-claims`, menulis `draft_fact_links` (`bersumber`, `kedaluwarsa`, `tanpa_sumber`).
  - [x] **`generate_asset` (`lib/agents/asset-generator.ts`):** generasi variasi caption (sinkron) dan gambar generatif via Gemini image model + pelacakan status job di Upstash Redis untuk endpoint `GET /api/content/[id]/media-job`.
  - [x] **Inbox Intent & Risk Classifier (`lib/agents/inbox-classifier.ts`):** klasifikasi 3 tingkat (`Aman` / `Sensitif` / `Berisiko`) dengan isolasi _prompt injection_ (_untrusted input_) + draf balasan berbasis `brand_facts` (target auto-reply Aman **<= 30 detik**).
  - [x] **`score_lead` & `analyze_performance` (`lib/agents/lead-scorer.ts`, `lib/agents/analyst.ts`):** penilaian skor kecocokan ICP + alasan terstruktur dari data prospek, serta saran revisi kampanye berbasis data atribusi `/r/[code]` & transaksi (`deals`).
  - [x] **Ekstraksi Fakta Awal dari URL:** memproses ringkasan halaman dari `/scraper` menjadi kandidat profil & `brand_facts` saat onboarding/Brand Hub.
- **Layanan Python Khusus Scraping (`/scraper`)**
  - [x] Inisialisasi service Python ringan di `/scraper`: FastAPI, Pydantic v2, middleware `X-Internal-Secret` (stateless, tanpa koneksi DB langsung).
  - [x] Implementasi _safe scraper_ Python: validasi DNS anti-SSRF, kepatuhan `robots.txt`, ekstraksi HTML/kontak publik terstruktur (`POST /internal/scrape/leads`, `POST /internal/scrape/brand-url`).
  - [x] Bangun `lib/scraper-client.ts` di Next.js untuk memanggil `/scraper` (dengan fallback otomatis ke `lib/leads/safe-scraper.ts` bila `SCRAPER_SERVICE_URL` belum diisi).
- **Pengujian, Benchmark PRD & Deployment**
  - [x] Automated tests: `vitest` di Next.js (structured output AI, ketahanan _prompt injection_, `check_claims`) dan `pytest` di `/scraper` (anti-SSRF, `robots.txt`, ekstraksi HTML).
  - [x] **Benchmark Metrik PRD:** akurasi klasifikasi Inbox **>= 85%** pada 30 sampai 50 pesan uji sintetis (terukur **100%** pada 36 pesan uji live Gemini), latensi `plan_campaign` **<= 15 detik** (terukur **2,37 detik**), auto-reply Aman **<= 30 detik** (terukur maks. **5,38 detik**), dan **100%** klaim/balasan merujuk `brand_fact_id`.
  - [x] Konfigurasi deploy siap rilis (`vercel.json`, `scraper/Dockerfile`, `scraper/render.yaml`, `README.md`) & penataan ulang data sintetis juri (`bun run db:seed:reset`).
  - [ ] Deploy root Next.js (UI + Core + AI Agents) ke **Vercel** dan `/scraper` (Python FastAPI) ke **Railway/Render**, lalu _smoke test_ pada URL publik mode tamu.

**Target Selesai Fase 2:** Seluruh siklus AI Agents di Next.js + Python `/scraper` berjalan utuh, memenuhi metrik PRD, dan siap demo publik.

---

## 5. Pemetaan Service: Next.js vs Python `/scraper`

| Modul                      | Ditangani di Next.js (`app/api/*`, `lib/agents/*`, UI)                                                                                   | Ditangani di Python `/scraper` (FastAPI - Fase 2)                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Onboarding & Brand Hub** | Wizard onboarding, CRUD brand & fakta, versioning, trigger invalidasi draf, cek konsistensi, AI ekstraksi kandidat fakta dari teks situs | Ambil & bersihkan konten HTML aman dari URL perusahaan (`POST /internal/scrape/brand-url`)                            |
| **Kampanye & Agen**        | UI instruksi & rencana, AI `plan_campaign` (Gemini API), simpan status, _Execution Trace_                                                | -                                                                                                                     |
| **Persetujuan & Krisis**   | Enforcement `approval_requests`, keputusan user, **Tombol Krisis**                                                                       | -                                                                                                                     |
| **Content Studio**         | Editor konten, highlight klaim, kunci tombol publish, AI `generate_asset` & `check_claims` (Gemini API), polling/SSE job                 | -                                                                                                                     |
| **Publisher**              | OAuth 2.0 flow & token vault, `publish_post` + `idempotency_key` + _exponential backoff_, pratinjau                                      | -                                                                                                                     |
| **Lead Finder**            | Upload CSV, deduplikasi, UI tabel prospek, AI `score_lead` (Gemini API), draf outreach                                                   | _Safe web scraping_ URL prospek (`POST /internal/scrape/leads`: `robots.txt`, DNS anti-SSRF, ekstraksi kontak publik) |
| **Inbox Agent**            | Webhook Email/WA (HMAC), cek jendela 24 jam, AI klasifikasi 3 tingkat & balasan berbasis `brand_facts` (Gemini API), opt-out, eskalasi   | -                                                                                                                     |
| **Analytics**              | Redirect `/r/[code]`, catat klik/atribusi, status transaksi (`deals`), AI `analyze_performance` & saran revisi rencana (Gemini API)      | -                                                                                                                     |

---

## 6. Roadmap Teknis P1 & Pasca-Rilis

### P1 (selesai, diuji lokal dengan penyedia eksternal tiruan)

Rincian dan hasil uji: [p1-fitur-lanjutan-prd.md](./plan/p1-fitur-lanjutan-prd.md) dan [p1-visualisasi-dashboard.md](./plan/p1-visualisasi-dashboard.md).

- [x] Video pendek (Gemini Omni, atau storyboard bila model tidak diisi) dengan batas harian per brand.
- [x] Uji Sebelum Terbit (`review_draft`).
- [x] Agen Belajar dari Koreksi (`propose_brand_rule`), aturan aktif setelah disetujui.
- [x] Ringkasan Harian (`daily_brief`) di Dashboard, dibaca langsung dari database.
- [x] Follow-up terjadwal, saran konten berikutnya, pencarian perusahaan dengan Google Search, kanal X, dan pembaruan profil WhatsApp lewat API.
- [x] Visualisasi Dashboard.

Belum diuji ke layanan sungguhan: panggilan Gemini untuk fitur P1, posting X, pembaruan profil WhatsApp, migrasi `0003` di Neon, serta cron di Vercel.

### Pasca-Rilis (Skala Produk)

- Sinkronisasi profil lintas semua platform & dukungan penuh seluruh media sosial.
- Editor video terintegrasi di browser.
- Analitik lintas platform & integrasi dua arah ke CRM eksternal.
- Ekspansi Inbox Agent ke kanal chat tambahan.
