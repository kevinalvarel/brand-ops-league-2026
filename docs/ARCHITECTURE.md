# Arsitektur Sistem — BrandOps

> **Acuan Produk:** [PRD.md](./PRD.md) · **Roadmap:** [roadmap.md](./roadmap.md)  
> **Pola Arsitektur:** Monorepo Hybrid — **Next.js Fullstack** (UI + Core Services + Guardrails) dan **`/agent`** (Python FastAPI + Redis Worker khusus AI Agent & Job Queue), berbagi **Neon Serverless PostgreSQL** dan **Redis**.

---

## 1. Prinsip Desain Arsitektur

1. **Server-Side Guardrails (Zero Trust terhadap LLM):** Keputusan apakah sebuah aksi boleh dieksekusi (`publish_post`, `send_message` sensitif, `plan_campaign`) ditegakkan oleh kode server di Next.js/PostgreSQL, bukan oleh prompt atau output LLM.
2. **Fact-Grounded & Reactive Invalidation:** Setiap klaim pada konten dan balasan ditautkan secara relasional ke `brand_facts` beserta `version`-nya. Perubahan satu fakta otomatis menahan (`on_hold`) seluruh draf dan jadwal yang terdampak.
3. **Multi-Brand Isolation:** Seluruh entitas operasional diikat oleh `brand_id` dan diverifikasi pada setiap query Drizzle ORM untuk mencegah kebocoran lintas brand sekaligus mempermudah penghapusan data total (UU PDP).
4. **Idempotent External Side-Effects:** Setiap aksi keluar (unggah konten, kirim email/WhatsApp) memakai `idempotency_key` sehingga *retry* akibat gangguan jaringan tidak pernah menghasilkan duplikasi.
5. **Untrusted Input Isolation:** Hasil *scraping* web dan pesan masuk pelanggan selalu diperlakukan sebagai data mentah berbatas (*untrusted data*), tidak pernah digabung sebagai instruksi sistem.

---

## 2. Tech Stack & Keputusan Teknis

| Layer | Teknologi | Alasan & Peran |
| --- | --- | --- |
| **Framework Web & Core API** | Next.js 16 (App Router), React 19, TypeScript 5 | Menyatukan Frontend UI dan Core Services (`app/api/*`, Server Actions, middleware auth/guest, redirect `/r/[code]`) dalam satu codebase berketik kuat |
| **UI System & Styling** | **shadcn/ui (Base UI)** + Tailwind CSS 4 | Komponen aksesibel berbasis `@base-ui/react` (headless, fleksibel untuk Dialog/Drawer/Popover kompleks seperti Panel Persetujuan, Tombol Krisis, dan Execution Trace) tanpa *vendor lock-in* |
| **Form & Validasi** | **React Hook Form** + **Zod** (`@hookform/resolvers/zod`) | *Single source of truth* skema validasi di `lib/validations/*` yang dipakai bersama di form client dan Route Handler server |
| **ORM & Migrasi** | **Drizzle ORM** + `drizzle-kit` | Ringan, *edge/serverless-friendly*, SQL-like, *type-safe* penuh dengan TypeScript, dan mendukung driver resmi Neon |
| **Database** | **Neon Serverless PostgreSQL** | PostgreSQL terkelola dengan *connection pooling* bawaan (PgBouncer), *autoscaling*, dan *database branching* (dev/preview/prod) |
| **AI Agent Service** | Python 3.12+, **FastAPI**, **Pydantic v2** (`/agent`) | Ekosistem AI/NLP & *safe scraping* matang; validasi *structured output* LLM ketat via Pydantic |
| **Queue & Scheduler** | **Redis** + Worker Python (ARQ / RQ) | Menjalankan tugas asinkron berat (generate gambar/video generatif, *scheduled publish*, *retry*) tanpa memblokir *request* Next.js |
| **Model AI** | Gemini API (teks/reasoning + model gambar/video) | Perencanaan kampanye, ekstraksi & cek klaim, klasifikasi pesan 3 tingkat, generasi konten |
| **Integrasi Eksternal** | OAuth 2.0 (1 kanal sosial P0), Email provider, WhatsApp Business Platform | Publikasi konten dan percakapan dua arah dengan kepatuhan jendela 24 jam WhatsApp |
| **Deployment** | Vercel (Next.js) + Railway/Render (`/agent` & Worker) + Neon (DB) | Cocok untuk arsitektur serverless frontend/API dan worker *long-running* di `/agent` |

---

## 3. Diagram Arsitektur Sistem

```mermaid
flowchart TB
    subgraph Client["Browser Client"]
        UI["Next.js UI — shadcn Base UI + Tailwind 4"]
        Forms["React Hook Form + Zod"]
    end

    subgraph NextApp["Next.js Fullstack App (Vercel)"]
        Pages["App Router Pages & Server Components"]
        API["Route Handlers (/api/*) & Redirect (/r/[code])"]
        Guard["Server-Side Guardrail & Approval Engine"]
        Vault["OAuth Token Vault (AES-256-GCM)"]
        Drizzle["Drizzle ORM Client"]
    end

    subgraph AgentSvc["AI Agent Service — /agent (Railway/Render)"]
        FastAPI["FastAPI Internal API"]
        Orch["Agent Orchestrator & Tool Runtime"]
        Claims["Claim Checker & Risk Classifier"]
        Scraper["Safe Scraper (robots.txt + Anti-SSRF)"]
        Worker["Redis Worker (Media Gen & Scheduler)"]
    end

    subgraph Data["Data & Queue Layer"]
        Neon[("Neon Serverless PostgreSQL")]
        Redis[("Redis Queue & Rate Limiter")]
    end

    subgraph Ext["External Services"]
        Gemini["Gemini API (Text, Image, Video)"]
        Social["Social Channel API (OAuth)"]
        WA["WhatsApp Business Platform & Email"]
    end

    UI --> Forms
    Forms --> Pages
    Forms --> API
    Pages --> Drizzle
    API --> Guard
    API --> Vault
    Guard --> Drizzle
    Drizzle --> Neon

    API -->|"Internal HTTPS + X-Internal-Secret"| FastAPI
    FastAPI --> Orch
    Orch --> Claims
    Orch --> Scraper
    Orch -->|"Enqueue Jobs"| Redis
    Redis --> Worker

    Orch -->|"Read/Write Traces & Facts"| Neon
    Worker -->|"Update Job Status"| Neon
    Worker -->|"Trigger Approved Publish"| API

    Orch --> Gemini
    Worker --> Gemini
    API --> Social
    API --> WA
    WA -->|"Inbound Webhooks"| API
```

---

## 4. Struktur Direktori Monorepo

```text
brand-ops/
├── app/
│   ├── (auth)/                      # Login, register, dan entry mode tamu
│   ├── (dashboard)/
│   │   ├── layout.tsx               # Shell utama: sidebar, brand switcher, Tombol Krisis, Trace drawer
│   │   ├── brand-hub/               # Profil brand, fakta berversi, cek konsistensi
│   │   ├── campaigns/               # Instruksi kampanye & rencana sub-tugas
│   │   ├── studio/                  # Kalender konten, editor caption, status gambar, Cek Klaim
│   │   ├── approvals/               # Panel Persetujuan terpusat (approve/edit/reject)
│   │   ├── publisher/               # Koneksi OAuth, pratinjau, jadwal & status unggahan
│   │   ├── leads/                   # Impor CSV, scraping aman, skor prospek, draf outreach
│   │   ├── inbox/                   # Percakapan Email/WA, badge risiko, eskalasi, opt-out
│   │   └── analytics/               # Jejak konten organik ke transaksi & saran revisi
│   ├── r/[code]/route.ts            # Tautan berkode: catat klik atribusi & redirect
│   └── api/
│       ├── auth/                    # Sesi akun & mode tamu terisolasi
│       ├── brands/                  # CRUD brand, facts (+ trigger invalidasi), crisis-toggle, delete (UU PDP)
│       ├── campaigns/               # Trigger plan_campaign ke /agent
│       ├── content/                 # CRUD draf, trigger generate_asset & check_claims, status job
│       ├── approvals/               # Daftar & keputusan persetujuan (server-side enforcement)
│       ├── publish/                 # OAuth callback/revoke & publish_post (idempotency)
│       ├── leads/                   # Upload CSV, trigger scrape/score ke /agent
│       ├── inbox/                   # Thread percakapan, balasan manual/approved, toggle otomatisasi
│       ├── webhooks/                # Receiver Email & WhatsApp (+ simulator berlabel)
│       ├── analytics/               # Atribusi & update status deals
│       └── traces/                  # Pembacaan execution_traces per brand/run
├── components/
│   ├── ui/                          # Komponen shadcn/ui berbasis Base UI (@base-ui/react)
│   ├── forms/                       # Form terintegrasi React Hook Form + Zod
│   └── features/                    # CrisisButton, ClaimHighlighter, ApprovalCard, TraceDrawer
├── db/
│   ├── index.ts                     # Koneksi Drizzle ORM ke Neon (HTTP + WebSocket pool)
│   ├── schema/                      # Definisi tabel Drizzle per domain (brands, content, inbox, leads, audit)
│   ├── migrations/                  # Output migrasi drizzle-kit
│   └── seed.ts                      # Seeder data sintetis untuk mode tamu
├── lib/
│   ├── validations/                 # Skema Zod bersama (dipakai RHF di client & Route Handler di server)
│   ├── guardrails/                  # Engine verifikasi approval, crisis lock, claim lock
│   ├── agent-client.ts              # Typed HTTP client dari Next.js ke /agent
│   ├── crypto.ts                    # Enkripsi AES-256-GCM untuk OAuth token vault
│   └── idempotency.ts               # Helper idempotency key & retry policy
├── agent/                           # Service Python terpisah dalam monorepo
│   ├── app/
│   │   ├── main.py                  # FastAPI entrypoint + middleware X-Internal-Secret
│   │   ├── config.py                # Pydantic Settings (DATABASE_URL, REDIS_URL, GEMINI_API_KEY)
│   │   ├── db.py                    # Async Postgres reader/writer (SSL ke Neon)
│   │   ├── orchestrator/            # Planner, tool registry, execution tracer
│   │   ├── tools/                   # plan_campaign, check_claims, generate_asset, find_leads, score_lead, analyze
│   │   ├── scraper/                 # Safe scraper (DNS anti-SSRF, robots.txt, rate limit)
│   │   └── workers/                 # Redis worker: media generation & scheduled publish trigger
│   ├── tests/                       # pytest: SSRF, prompt injection, classifier benchmark, claim checker
│   └── pyproject.toml
├── drizzle.config.ts                # Konfigurasi drizzle-kit (DIRECT_URL ke Neon)
├── components.json                  # Konfigurasi shadcn/ui (preset Base UI)
├── docker-compose.yml               # Redis + /agent lokal (DB memakai Neon dev branch atau Postgres lokal)
└── docs/
```

---

## 5. Desain Database: Drizzle ORM + Neon Serverless PostgreSQL

### 5.1 Strategi Koneksi Neon Serverless
Neon menyediakan dua jenis *connection string*:
- **`DATABASE_URL` (Pooled / PgBouncer):** Dipakai oleh runtime Next.js dan `/agent` untuk menangani banyak koneksi *serverless* secara efisien.
- **`DIRECT_URL` (Direct / Unpooled):** Dipakai khusus oleh `drizzle-kit migrate` / `drizzle-kit push` karena DDL/migrasi tidak cocok lewat *transaction pooling*.

Di Next.js (`db/index.ts`), kita menggunakan dua mode driver Drizzle secara terarah:
- **`drizzle-orm/neon-http`:** Untuk query baca/tulis tunggal berlatensi rendah (daftar brand, inbox, trace, redirect `/r/[code]`).
- **`drizzle-orm/neon-serverless` (WebSocket Pool):** Khusus untuk **transaksi atomik** yang melibatkan beberapa tabel sekaligus (mis. update `brand_facts` + invalidasi `draft_fact_links` + ubah `content_drafts` ke `on_hold` + buat `approval_requests`).

Di `/agent` (Python), koneksi ke Neon memakai `asyncpg` / `psycopg` dengan `sslmode=require` ke `DATABASE_URL` (pooled) serta ukuran pool kecil (`min_size=1, max_size=5`).

### 5.2 Diagram Relasi Entitas (ERD)

```mermaid
erDiagram
    BRANDS ||--o{ BRAND_FACTS : "memiliki"
    BRANDS ||--o{ CAMPAIGNS : "menjalankan"
    BRANDS ||--o{ CONTENT_DRAFTS : "memiliki"
    BRANDS ||--o{ LEADS : "menghasilkan"
    BRANDS ||--o{ CONVERSATIONS : "menerima"
    BRANDS ||--o{ APPROVAL_REQUESTS : "memerlukan"
    BRANDS ||--o{ EXECUTION_TRACES : "mencatat"
    BRANDS ||--o{ OAUTH_TOKENS : "menyimpan"

    CAMPAIGNS ||--o{ CONTENT_DRAFTS : "menghasilkan"
    CONTENT_DRAFTS ||--o{ DRAFT_FACT_LINKS : "merujuk"
    BRAND_FACTS ||--o{ DRAFT_FACT_LINKS : "diverifikasi_oleh"
    CONTENT_DRAFTS ||--o{ PUBLISH_JOBS : "diterbitkan_via"
    CONTENT_DRAFTS ||--o{ ATTRIBUTION_LINKS : "menyisipkan"

    ATTRIBUTION_LINKS ||--o{ LEADS : "melacak"
    LEADS ||--o{ CONVERSATIONS : "memiliki"
    LEADS ||--o{ DEALS : "menjadi"
    CONVERSATIONS ||--o{ MESSAGES : "berisi"
    APPROVAL_REQUESTS ||--o{ EXECUTION_TRACES : "terhubung"
```

### 5.3 Indeks & Batasan Penting
- `brand_facts(brand_id, category, key)` — pencarian cepat fakta per brand.
- `draft_fact_links(fact_id, fact_version_used)` — mempercepat *lookup* seluruh draf terdampak saat satu fakta diubah.
- `publish_jobs(idempotency_key)` **UNIQUE** — jaminan keras anti unggahan ganda.
- `attribution_links(code)` **UNIQUE** — *lookup* instan pada `GET /r/[code]`.
- `approval_requests(brand_id, status, created_at)` — query cepat antrean Panel Persetujuan.
- `execution_traces(brand_id, run_id, created_at)` — penelusuran kronologis *execution trace*.
- Semua relasi anak dari `brands` menggunakan `ON DELETE CASCADE` agar penghapusan data pengguna (UU PDP) tuntas dan bersih.

---

## 6. Alur Data Kritis (Sequence Diagrams)

### 6.1 Skenario Utama: Ubah Harga → Invalidasi Klaim → Persetujuan → Publish

```mermaid
sequenceDiagram
    actor User
    participant UI as Next.js UI (shadcn Base UI)
    participant API as Next.js Route Handler + Drizzle
    participant DB as Neon PostgreSQL
    participant Agent as /agent (FastAPI)
    participant Social as Social API

    User->>UI: Ubah fakta harga di Brand Hub (RHF + Zod)
    UI->>API: PATCH /api/brands/:id/facts/:factId
    API->>DB: BEGIN TX: update brand_facts (version + 1)
    API->>DB: Tandai draft_fact_links lama = "kedaluwarsa"
    API->>DB: Update content_drafts terkait = "on_hold"
    API->>DB: Insert approval_requests (perbaikan klaim)
    API->>DB: COMMIT TX
    API-->>UI: 200 OK + jumlah draf yang ditahan

    User->>UI: Buka Panel Persetujuan & klik Perbaiki / Setujui
    UI->>API: POST /api/approvals/:id/decide (approved)
    API->>Agent: POST /internal/claims/check (verifikasi ulang klaim)
    Agent-->>API: claim_status = "bersumber" + fact_links
    API->>DB: Update approval_requests = "approved", content_drafts = "ready"
    API->>DB: Insert publish_jobs (idempotency_key)
    API->>Social: Publish post (dengan tautan berkode /r/[code])
    Social-->>API: external_post_id
    API->>DB: Update publish_jobs = "published"
    API-->>UI: Status terbit + link konten
```

### 6.2 Alur Inbox Agent: Webhook → Klasifikasi 3 Tingkat → Guardrail Server

```mermaid
sequenceDiagram
    participant Ext as WhatsApp / Email Webhook
    participant API as Next.js Webhook Handler
    participant DB as Neon PostgreSQL
    participant Agent as /agent (Classifier & Claim Checker)

    Ext->>API: POST /api/webhooks/whatsapp (inbound message)
    API->>DB: Cek brands.automation_paused & conversation.opt_out
    API->>DB: Simpan message (direction = inbound, update last_inbound_at)

    alt Automation Paused atau Opt-Out
        API-->>Ext: 200 OK (tidak ada aksi otomatis)
    else Otomatisasi Aktif
        API->>Agent: POST /internal/inbox/classify (untrusted_text + brand_facts)
        Agent->>DB: Catat execution_traces
        Agent-->>API: risk_level + draft_reply + cited_fact_ids + lead_score_delta

        alt risk_level == "Aman" dan semua klaim bersumber
            API->>API: Cek jendela 24 jam WA (atau pilih template disetujui)
            API->>Ext: Kirim balasan otomatis (idempotency_key)
            API->>DB: Simpan outbound message + update lead score
        else risk_level == "Sensitif"
            API->>DB: Insert approval_requests (tunggu persetujuan manusia)
        else risk_level == "Berisiko" atau tidak yakin
            API->>DB: Tandai eskalasi manusia + matikan auto-reply thread
        end
    end
```

---

## 7. Kontrak Komunikasi Internal: Next.js ↔ `/agent`

Semua *endpoint* di `/agent` bersifat internal dan dilindungi oleh:
- Header wajib `X-Internal-Secret` (dicocokkan dengan *constant-time compare*).
- Header `X-Request-Id` & `X-Brand-Id` untuk korelasi log dan *execution trace*.
- Validasi payload ketat: **Zod** di sisi pengirim (Next.js `lib/agent-client.ts`) dan **Pydantic v2** di sisi penerima (`/agent`).

| Endpoint `/agent` | Mode | Input Inti | Output Inti |
| --- | --- | --- | --- |
| `POST /internal/campaigns/plan` | Sinkron (≤ 15 dtk) | `brand_id`, `prompt`, `facts[]` | `plan_steps[]`, `content_outline[]`, `lead_criteria`, `run_id` |
| `POST /internal/claims/check` | Sinkron | `brand_id`, `text`, `facts[]` | `overall_status`, `claims[{text, status, fact_id, fact_version}]` |
| `POST /internal/assets/generate` | Sinkron (teks) / Async Redis (gambar) | `brand_id`, `draft_id`, `asset_type`, `brief` | `caption` atau `job_id` (`queued`) |
| `GET /internal/jobs/{job_id}` | Sinkron (polling) | `job_id` | `status`, `progress`, `artifact_url`, `error` |
| `POST /internal/leads/scrape` | Sinkron / Async | `brand_id`, `target_urls[]`, `icp` | `leads[{company, contact, source_url}]`, `skipped_reasons[]` |
| `POST /internal/leads/score` | Sinkron | `brand_id`, `lead_data`, `context` | `score (0-100)`, `reason` |
| `POST /internal/inbox/classify` | Sinkron (≤ 30 dtk) | `brand_id`, `untrusted_message`, `facts[]` | `risk_level`, `intent`, `suggested_reply`, `fact_ids[]`, `score_delta` |
| `POST /internal/analytics/suggest` | Sinkron | `brand_id`, `attribution_summary` | `insights[]`, `plan_revisions[{action, rationale}]` |

---

## 8. Arsitektur Frontend (shadcn Base UI + React Hook Form + Zod)

### 8.1 Komponen UI dengan shadcn/ui (Base UI)
- Menggunakan preset **Base UI (`@base-ui/react`)** pada `shadcn` sehingga seluruh komponen interaktif memiliki manajemen fokus, navigasi keyboard, dan ARIA yang konsisten:
  - **Panel Persetujuan:** `Tabs` (Menunggu / Disetujui / Ditolak) + `Sheet`/`Drawer` untuk inspeksi draf dan *diff* klaim.
  - **Tombol Krisis:** `AlertDialog` konfirmasi di *top bar* global + *status banner* persisten saat `automation_paused = true`.
  - **Execution Trace:** `Drawer` kronologis yang menampilkan nama tool, durasi (`latency_ms`), status approval, dan payload JSON yang dirapikan.
  - **Content Studio:** Highlight klaim inline (`bersumber` hijau, `kedaluwarsa` kuning, `tanpa_sumber` merah) dengan `Popover` detail sumber fakta dari Brand Hub.

### 8.2 Pola Form End-to-End (React Hook Form + Zod)
Setiap form mengikuti satu pola baku agar validasi client dan server tidak pernah berbeda:

1. Definisikan skema di `lib/validations/<domain>.ts` (contoh: `brandFactSchema`, `campaignPromptSchema`, `approvalDecisionSchema`).
2. Di Client Component, gunakan `useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) })` dan ikat ke komponen input `shadcn` (Base UI).
3. Di Next.js Route Handler (`app/api/.../route.ts`), lakukan validasi ulang `const parsed = schema.safeParse(body)` sebelum menjalankan query Drizzle.

### 8.3 Mode Tamu (*Guest Demo Session*)
- Pengguna dapat masuk tanpa registrasi melalui `POST /api/auth/guest`.
- Server membuat atau mengikat sesi ke *guest brand* berdata sintetis (`is_guest_demo = true`) dengan *rate limit* & kuota pemanggilan model AI per sesi (disimpan di Redis) agar demo publik tetap aman dari penyalahgunaan kuota.

---

## 9. Arsitektur Keamanan, Privasi & Keandalan

### 9.1 Guardrail & Keamanan
- **Prompt Injection:** Di `/agent`, semua konten eksternal (teks web & pesan pelanggan) dimasukkan ke blok data terpisah dengan instruksi sistem eksplisit bahwa konten tersebut adalah data mentah. Keputusan eksekusi aksi tetap diperiksa ulang oleh kode deterministik di server Next.js.
- **Anti-SSRF pada Safe Scraper (`/agent/app/scraper`):**
  1. Hanya izinkan skema `http`/`https`.
  2. Resolve DNS terlebih dahulu dan tolak alamat IP private, loopback, link-local, multicast, dan cloud metadata (`169.254.169.254`).
  3. Nonaktifkan redirect ke IP terlarang, patuhi `robots.txt`, batasi ukuran respons dan timeout, serta terapkan *rate limit* per domain di Redis.
- **OAuth Token Vault:** Access & refresh token tidak pernah disimpan dalam bentuk plaintext; dienkripsi dengan `AES-256-GCM` memakai `OAUTH_ENCRYPTION_KEY` di server dan dapat dicabut kapan saja (`revoked_at`).

### 9.2 Privasi (UU PDP)
- Demo publik dan video hanya menggunakan **data sintetis**.
- Endpoint `DELETE /api/brands/:id` menghapus seluruh data brand beserta fakta, prospek, percakapan, token OAuth, dan *execution trace* secara kaskade (`ON DELETE CASCADE`) serta mencabut token di provider jika didukung.

### 9.3 Keandalan
- **Idempotency:** `publish_post` dan `send_message` menyertakan `idempotency_key` deterministik sehingga percobaan ulang tidak mengirim pesan/post ganda.
- **Retry & Error Handling:** Worker Redis memakai *exponential backoff* maksimal 3 kali; kegagalan permanen dicatat pada `error_message` yang jelas di UI agar pengguna bisa memperbaiki penyebabnya.
- **Graceful Fallback:** Jika API kanal produksi belum disetujui atau kuota model menipis, sistem menyediakan mode simulasi/hasil contoh yang **berlabel jelas** di UI.

---

## 10. Konfigurasi Lingkungan & Deployment

### Environment Variables Utama

| Variabel | Dipakai Oleh | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Next.js & `/agent` | Neon PostgreSQL **pooled** connection string (`sslmode=require`) |
| `DIRECT_URL` | Drizzle Kit (migrasi) | Neon PostgreSQL **direct/unpooled** connection string |
| `REDIS_URL` | Next.js (rate limit) & `/agent` (worker) | Koneksi Redis (Upstash / Railway Redis) |
| `AGENT_SERVICE_URL` | Next.js | Base URL internal/publik menuju service `/agent` |
| `AGENT_INTERNAL_SECRET` | Next.js & `/agent` | Secret autentikasi antar-service (`X-Internal-Secret`) |
| `GEMINI_API_KEY` | `/agent` | Kunci API Gemini untuk LLM & media generatif |
| `OAUTH_ENCRYPTION_KEY` | Next.js | Kunci 32-byte (hex/base64) untuk enkripsi AES-256-GCM token OAuth |
| `NEXT_PUBLIC_APP_URL` | Next.js | URL publik aplikasi (untuk callback OAuth & tautan berkode `/r/[code]`) |

### Topologi Deployment
- **Vercel (Root Monorepo):** Menjalankan Next.js 16 (UI + Core Services + Route Handlers), terhubung ke **Neon Serverless PostgreSQL** melalui `DATABASE_URL` (pooled).
- **Railway atau Render (Subdirektori `/agent`):** Menjalankan 2 proses dari codebase `/agent`:
  1. Web service FastAPI (`uvicorn app.main:app`).
  2. Background worker Redis (`arq` / `rq` worker) untuk generasi gambar/video dan jadwal unggah.
- **Neon:** Menggunakan fitur *branching* — branch `main` untuk produksi/demo publik dan branch `dev` untuk pengembangan & pengujian lokal.

