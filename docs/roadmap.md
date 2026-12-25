# Engineering Roadmap — BrandOps (Monorepo)

> **Acuan Produk:** [PRD.md](./PRD.md) · **Arsitektur Detail:** [ARCHITECTURE.md](./ARCHITECTURE.md)  
> **Stack Utama:**
> - **Root Monorepo (Next.js 16 + TypeScript + Tailwind CSS 4 + shadcn/ui Base UI + React Hook Form + Zod + Drizzle ORM):** Frontend UI + Core Backend Services (Route Handlers / Server Actions, Auth & Mode Tamu, CRUD Brand Hub, OAuth Vault, Guardrail Persetujuan, Webhook, Publisher, Tautan Atribusi).
> - **`/agent` (Python + FastAPI + Pydantic + Redis Worker):** Service khusus AI Agent Orchestrator, Tool Runtime, Cek Klaim, Klasifikasi Inbox, Safe Scraper, dan Job Queue Media/Scheduler.
> - **Data & Infra:** Neon Serverless PostgreSQL (shared DB), Redis, Gemini API, Vercel + Railway/Render.
>
> **Strategi Rilis:** P0 *end-to-end* stabil terlebih dahulu (27 Des – 4 Jan), lalu *hardening* & rilis publik (5–6 Jan). Fitur P1 hanya masuk jika seluruh P0 lulus pengujian.

---

## 1. Arsitektur Monorepo & Batas Tanggung Jawab

```text
brand-ops/ (Monorepo)
├── app/                     # Next.js App Router (UI + API Route Handlers)
│   ├── api/                 # Core Services (Brand Hub, Approvals, OAuth, Webhooks, Publish, /r/[code])
│   └── (dashboard)/         # Halaman UI (Brand Hub, Studio, Approvals, Leads, Inbox, Analytics)
├── lib/                     # Shared TS: DB client/ORM, Guardrail server-side, Auth, OAuth crypto, Agent HTTP client
├── components/              # Komponen UI (termasuk Crisis Button & Execution Trace drawer)
├── agent/                   # Python FastAPI + Pydantic + Redis Worker (khusus AI Agent)
│   ├── app/
│   │   ├── orchestrator/    # Planner & tool runner + execution tracer
│   │   ├── tools/           # plan_campaign, check_claims, generate_asset, find_leads, score_lead, classifier
│   │   ├── scraper/         # Safe scraper (robots.txt + anti-SSRF + rate limit)
│   │   └── workers/         # Redis worker (generate gambar/video, scheduled publish, retry)
│   └── pyproject.toml
├── docs/                    # PRD.md, roadmap.md, ARCHITECTURE.md
└── docker-compose.yml       # Local dev: PostgreSQL + Redis + Agent service
```

### Prinsip Pemisahan Tanggung Jawab
- **Next.js (Frontend + Core Services):** Semua yang bersifat CRUD, autentikasi, mode tamu, enkripsi token OAuth, penegakan *guardrail* persetujuan di server, webhook receiver (Email/WhatsApp), penerbitan konten dengan *idempotency key*, dan *redirect* tautan berkode `/r/[code]`.
- **`/agent` (Python FastAPI + Worker):** Semua proses yang berat di AI/NLP, orkestrasi multi-tool Gemini API, ekstraksi & verifikasi klaim (`check_claims`), klasifikasi 3 tingkat pesan masuk, *safe scraping*, dan eksekusi *background job* (generate gambar & jadwal unggah via Redis).
- **Komunikasi Internal:** Next.js memanggil `/agent` lewat internal REST API ber-token (`AGENT_INTERNAL_SECRET`) atau menaruh job ke Redis. Semua *execution trace* ditulis ke PostgreSQL yang sama agar langsung tampil di UI.

---

## 2. Desain Data Inti (PostgreSQL)

Semua tabel operasional wajib memiliki `brand_id` untuk isolasi data per brand dan mendukung penghapusan penuh (UU PDP). Skema dan migrasi dikelola terpusat (mis. Prisma/Drizzle di root monorepo, dibaca juga oleh `/agent`).

| Tabel | Kolom Kunci | Peran Teknis |
| --- | --- | --- |
| `brands` | `id`, `name`, `logo_url`, `bio`, `colors`, `tone_of_voice`, `automation_paused`, `is_guest_demo` | Profil brand & status **Tombol Krisis** global |
| `brand_facts` | `id`, `brand_id`, `category`, `key`, `value`, `source_url`, `version`, `updated_at` | Sumber kebenaran tunggal (produk, harga, FAQ, kontak) |
| `campaigns` | `id`, `brand_id`, `prompt`, `plan_json`, `status` | Rencana kampanye hasil `plan_campaign` |
| `content_drafts` | `id`, `brand_id`, `campaign_id`, `channel`, `caption`, `media_job_id`, `claim_status`, `approval_status`, `scheduled_at` | Draf konten & status kelayakan publikasi |
| `draft_fact_links` | `id`, `draft_id`, `fact_id`, `fact_version_used`, `claim_text`, `status` | Relasi klaim ↔ fakta untuk invalidasi otomatis saat fakta berubah |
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
1. **Enforcement Persetujuan:** Aksi berisiko (`plan_campaign`, `publish_post`, `send_message` selain tingkat `Aman`) tidak boleh langsung dieksekusi—layer server Next.js wajib membuat record di `approval_requests` dan baru memicu eksekusi setelah status `approved`.
2. **Crisis Lock:** Jika `brands.automation_paused = true`, baik endpoint Next.js maupun worker di `/agent` (publish terjadwal, *outreach*, *auto-reply*) wajib menolak eksekusi.
3. **Claim Lock:** `publish_post` dan `send_message` ditolak di server jika masih ada klaim berstatus `tanpa_sumber` atau `kedaluwarsa`.
4. **Prompt Injection Isolation:** Teks hasil scraping dan pesan masuk selalu dibungkus sebagai data terstruktur (*untrusted input*) di `/agent`, tidak pernah digabung ke instruksi sistem.

### Daftar Tool P0 vs P1
- **P0 (Wajib):** `get_brand_facts`, `plan_campaign`, `check_claims`, `generate_asset`, `publish_post`, `find_leads`, `score_lead`, `send_message`, `analyze_performance`, `trace_attribution`, `pause_automation`.
- **P1 (Opsional jika P0 stabil):** `review_draft`, `propose_brand_rule`, `daily_brief`.

---

## 4. Tahapan Pengembangan (Sprints)

### Tahap 1 — Pondasi Monorepo, DB & Mode Tamu (27 Des)
- **Root Monorepo (Next.js + DB)**
  - [ ] Setup `docker-compose.yml` untuk lokal (PostgreSQL + Redis + `/agent`).
  - [ ] Setup ORM & migrasi (Drizzle/Prisma) untuk seluruh tabel inti di Bagian 2 + *seeder* **data sintetis** (1 brand B2B contoh, fakta harga/FAQ, prospek, percakapan) untuk **mode tamu**.
  - [ ] Implementasi autentikasi akun + *guest session* terisolasi.
  - [ ] Modul enkripsi token OAuth (AES-256-GCM) di `lib/crypto.ts` + endpoint *revoke* token.
  - [ ] Layout dasar Next.js (sidebar modul, *brand switcher*, indikator **Tombol Krisis**, tombol mode tamu).
- **Folder `/agent` (Python FastAPI + Worker)**
  - [ ] Inisialisasi FastAPI + Pydantic v2 + Redis worker + autentikasi header `X-Internal-Secret` dari Next.js.
  - [ ] Endpoint healthcheck & koneksi baca/tulis ke PostgreSQL + Redis yang sama.
- **Target Selesai:** `next dev` dan `/agent` berjalan berdampingan dalam satu monorepo, mode tamu memuat data sintetis dari PostgreSQL, dan Redis worker menerima job uji.

---

### Tahap 2 — Brand Hub, Inti Agen, Cek Klaim & Panel Persetujuan (28–29 Des)
- **Next.js Services & UI (Brand Hub + Guardrail)**
  - [ ] Route Handlers CRUD `brands` & `brand_facts` (setiap edit menaikkan `version` + simpan `source_url` & `updated_at`).
  - [ ] **Trigger Invalidasi Fakta:** Saat `brand_facts` (mis. harga) diubah lewat API Next.js, otomatis tandai `draft_fact_links` versi lama sebagai `kedaluwarsa`, ubah draf/jadwal terkait menjadi `on_hold`, dan buat item perbaikan di `approval_requests`.
  - [ ] Endpoint & UI cek konsistensi antarprofil + tombol salin teks jika API platform tidak mengizinkan *write*.
  - [ ] Endpoint & UI **Panel Persetujuan** (`approve`, `edit+approve`, `reject`), **Execution Trace** drawer, dan **Tombol Krisis** (`pause_automation`) global di header.
- **Service `/agent` (Orchestrator & Cek Klaim)**
  - [ ] Bangun *Agent Orchestrator* berbasis Gemini API dengan *structured output* (Pydantic) + pencatatan otomatis ke `execution_traces`.
  - [ ] Implementasi `get_brand_facts` dan `plan_campaign` (target respons **≤ 15 detik**).
  - [ ] Implementasi `check_claims`: ekstrak klaim dari draf/balasan, cocokkan ke `brand_facts`, tulis `draft_fact_links`, tandai `bersumber` / `kedaluwarsa` / `tanpa_sumber`.
  - [ ] Endpoint impor fakta awal dari URL perusahaan (memakai *safe scraper* anti-SSRF).
- **Target Selesai:** Ubah harga di Brand Hub → draf/jadwal terkait otomatis tertahan → muncul di Panel Persetujuan → bisa disetujui/diperbaiki; Tombol Krisis menahan seluruh eksekusi otomatis.

---

### Tahap 3 — Lead Finder & Inbox Agent (30–31 Des)
- **Service `/agent` (Safe Scraper, Scoring & Classifier)**
  - [ ] Bangun **Safe Scraper**: validasi skema/IP (blokir loopback, private IP, metadata IP untuk cegah SSRF), cek `robots.txt`, *rate limiter* per domain, timeout ketat, simpan `source_url`.
  - [ ] Implementasi `find_leads` dan `score_lead` (skor numerik + alasan terstruktur) + generator draf *outreach*.
  - [ ] Implementasi *Intent & Risk Classifier* Inbox (3 tingkat: `Aman`, `Sensitif`, `Berisiko/Tidak Yakin`) dengan isolasi *prompt injection*.
- **Next.js Services & UI (CSV, Webhook & Inbox)**
  - [ ] Route Handler upload & parser CSV prospek + deduplikasi kontak.
  - [ ] Route Handler webhook Email & WhatsApp Business Platform (cek jendela 24 jam `last_inbound_at`, template disetujui di luar 24 jam, plus simulator webhook berlabel untuk dev/demo bila akses produksi belum aktif).
  - [ ] Routing balasan di server Next.js: `Aman` → panggil `/agent` (`check_claims`) → `send_message` otomatis (**≤ 30 detik**); `Sensitif` → `approval_requests`; `Berisiko` → eskalasi ke manusia & matikan auto-reply.
  - [ ] Halaman **Lead Finder** & **Inbox Agent** (badge risiko, sumber fakta pada balasan, tombol eskalasi/ambil alih, *opt-out*, toggle otomatisasi).
- **Target Selesai:** Prospek masuk dari situs/CSV + skor + draf; 3 jenis pesan masuk (Aman/Sensitif/Berisiko) diproses sesuai aturan guardrail server.

---

### Tahap 4 — Content Studio & Publisher (1–2 Jan)
- **Service `/agent` + Redis Worker (Content Generation & Scheduler)**
  - [ ] Implementasi `generate_asset`: kalender konten & caption (cepat) + gambar generatif (asinkron via Redis worker).
  - [ ] Worker *scheduled publish* yang memanggil kembali mekanisme publish dengan pengecekan ulang `automation_paused` dan `claim_status` tepat sebelum eksekusi.
- **Next.js Services & UI (Studio, OAuth & Publisher)**
  - [ ] Endpoint status *job queue* (polling/SSE) + integrasi `check_claims` di editor konten (highlight klaim bermasalah & kunci tombol terbit sebelum diperbaiki/disahkan).
  - [ ] Alur OAuth untuk **1 kanal sosial nyata** (token terenkripsi di `oauth_tokens`, dapat dicabut).
  - [ ] Implementasi `publish_post` dengan `idempotency_key` unik per `draft_id` + *retry* dengan *exponential backoff* agar tidak ada unggahan ganda.
  - [ ] Halaman **Content Studio** & **Publisher** (kalender, editor caption, progres gambar, pratinjau per platform, jadwal, status & alasan gagal).
- **Target Selesai:** Konten (kalender + caption + gambar) lolos Cek Klaim, disetujui, dan terbit/terjadwal ke 1 kanal nyata tanpa duplikasi.

---

### Tahap 5 — Analyst, Atribusi & Integrasi End-to-End (3 Jan)
- **Next.js Services (Atribusi & Deal Tracking)**
  - [ ] Route Handler `GET /r/[code]` untuk tautan berkode yang otomatis disisipkan di konten terbit, mencatat klik ke `attribution_links`, dan meneruskan pengunjung.
  - [ ] Hubungkan prospek masuk ke `attribution_link_id` + endpoint update status transaksi (`open` / `won` / `lost`).
  - [ ] *Rate limiter* & batas kuota pemakaian model AI per sesi tamu + *fallback* hasil contoh bila kuota menipis.
- **Service `/agent` & UI Analyst**
  - [ ] Implementasi `trace_attribution` dan `analyze_performance` (metrik kanal nyata atau data contoh berlabel, perbandingan konten berbasis peluang/transaksi, saran revisi rencana beserta dasarnya).
  - [ ] Halaman **Analyst** (funnel konten organik → klik/percakapan → prospek → transaksi).
  - [ ] Uji penuh alur *end-to-end* (Alur 1 → Alur 2 → Alur 3 + skenario ubah harga di Brand Hub).
- **Target Selesai:** Seluruh siklus konten → publikasi → prospek → percakapan → transaksi → evaluasi berjalan utuh.

---

### Tahap 6 — Pengujian, Hardening & Deployment (4–6 Jan)
- **4 Jan — Pengujian & *Feature Freeze***
  - [ ] **Automated tests** (Vitest/Jest di Next.js + `pytest` di `/agent`):
    - Guardrail persetujuan server-side (100% aksi berisiko ditolak tanpa approval).
    - Invalidasi klaim otomatis saat `brand_facts` berubah & blokir publikasi untuk klaim `tanpa_sumber`.
    - Idempotency `publish_post` saat *retry*.
    - Anti-SSRF validator, kepatuhan `robots.txt`, & uji ketahanan *prompt injection*.
  - [ ] **Benchmark Metrik PRD:**
    - Set uji klasifikasi (30–50 pesan sintetis berlabel) → akurasi **≥ 85%**.
    - Latency `plan_campaign` (**≤ 15 detik**) & auto-reply Aman (**≤ 30 detik**).
    - 100% balasan/klaim memiliki referensi `brand_fact_id`.
  - [ ] Uji penghapusan data pengguna (UU PDP) dan pencabutan token OAuth.
- **5–6 Jan — Deployment & Verifikasi Produksi**
  - [ ] Deploy root Next.js ke **Vercel** dan folder `/agent` (FastAPI + Worker) + PostgreSQL + Redis ke **Railway/Render**.
  - [ ] *Smoke test* menyeluruh di URL publik pada mode tamu berdata sintetis.
  - [ ] Finalisasi `README.md` (struktur monorepo, setup lokal `docker-compose`, env vars, tautan demo).

---

## 5. Pemetaan Service: Next.js vs `/agent`

| Modul | Ditangani di Next.js (`app/api/*` & UI) | Ditangani di `/agent` (FastAPI + Worker) |
| --- | --- | --- |
| **Brand Hub** | CRUD brand & fakta, versioning, trigger invalidasi draf, cek konsistensi UI | Impor & ekstraksi fakta awal dari URL (safe scraper + LLM) |
| **Kampanye & Agen** | Trigger kampanye, simpan status, tampilan *Execution Trace* | `plan_campaign`, orkestrasi tool, penulisan trace |
| **Persetujuan & Krisis** | Enforcement `approval_requests`, keputusan user, **Tombol Krisis** | Menghormati flag `automation_paused` & status approval sebelum aksi |
| **Content Studio** | Editor konten, highlight klaim, kunci tombol publish, polling/SSE job | `generate_asset` (teks + worker gambar), `check_claims` |
| **Publisher** | OAuth flow & token vault, `publish_post` + `idempotency_key`, pratinjau | Worker *scheduled publish* & *retry* terjadwal |
| **Lead Finder** | Upload CSV, deduplikasi, UI tabel prospek & draf outreach | `find_leads` (safe scraper `robots.txt` + anti-SSRF), `score_lead` |
| **Inbox Agent** | Webhook Email/WA, cek jendela 24 jam, `send_message`, opt-out, eskalasi | Klasifikasi 3 tingkat risiko + generate balasan berbasis `brand_facts` |
| **Analyst** | Redirect `/r/[code]`, catat klik/atribusi, status transaksi (`deals`) | `trace_attribution`, `analyze_performance` & saran revisi rencana |

---

## 6. Roadmap Teknis P1 & Pasca-Rilis

### P1 (Dikerjakan Hanya Jika Seluruh Tahap 1–6 Stabil)
- **Content Studio (`/agent` worker):** Pipeline generasi video pendek dengan batas kuota ketat.
- **Uji Sebelum Terbit (`review_draft` di `/agent`):** Evaluator multi-kriteria (gaya bahasa, klaim berisiko, format kanal, keberatan persona pembeli) sebelum masuk persetujuan.
- **Agen Belajar dari Koreksi (`propose_brand_rule` di `/agent`):** Analisis diff suntingan/penolakan dari `approval_requests` → usulkan aturan baru per brand (aktif setelah disetujui di Next.js).
- **Ringkasan Harian (`daily_brief`):** Job harian agregasi draf menunggu, prospek hangat, pesan belum terjawab, dan sisa kuota model.
- **Integrasi Tambahan:** Pembaruan profil via API yang mengizinkan, kanal publikasi tambahan, *follow-up* terjadwal Inbox Agent, pencarian prospek lebih luas.

### Pasca-Rilis (Skala Produk)
- Sinkronisasi profil lintas semua platform & dukungan penuh seluruh media sosial.
- Editor video terintegrasi di browser.
- Analitik lintas platform & integrasi dua arah ke CRM eksternal.
- Ekspansi Inbox Agent ke kanal chat tambahan.
