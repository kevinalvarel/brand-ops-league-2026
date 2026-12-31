# Arsitektur Sistem: BrandOps

> **Acuan Produk:** [PRD.md](./PRD.md) · **Roadmap:** [roadmap.md](./roadmap.md)  
> **Pola Arsitektur:** Monorepo Hybrid: **Next.js Fullstack** (UI + Core Services + Guardrails + **AI Agents via Gemini API langsung**) dan **`/scraper`** (**Python FastAPI khusus untuk Safe Web Scraping**), didukung **Neon Serverless PostgreSQL** dan **Upstash Redis Serverless**.

---

## 1. Prinsip Desain Arsitektur

1. **Server-Side Guardrails (Zero Trust terhadap LLM):** Keputusan apakah sebuah aksi boleh dieksekusi (`publish_post`, `send_message` sensitif, `plan_campaign`) ditegakkan oleh kode server deterministik di Next.js/PostgreSQL, bukan oleh prompt atau output LLM.
2. **AI Agents Native di Next.js:** Seluruh orkestrasi agen AI dan pemanggilan Gemini API (`plan_campaign`, `check_claims`, klasifikasi Inbox 3 tingkat, `score_lead`, `generate_asset`, `analyze_performance`, `review_draft`, `propose_brand_rule`, saran konten) dijalankan langsung di server Next.js (`lib/agents/*` & `app/api/*`) dengan validasi output terstruktur via Zod agar latensi rendah, berbagi skema Drizzle/TypeScript secara langsung, dan mudah di-deploy di Vercel.
3. **Python Khusus Scraping (`/scraper`):** Layanan Python FastAPI dipisahkan khusus untuk tugas *web scraping* aman (`find_leads` dan impor profil/fakta awal dari URL situs perusahaan) agar isolasi jaringan anti-SSRF, parsing HTML kompleks, dan kepatuhan `robots.txt` tidak membebani runtime serverless Next.js.
4. **Fact-Grounded & Reactive Invalidation:** Setiap klaim pada konten dan balasan ditautkan secara relasional ke `brand_facts` beserta `version`-nya. Perubahan satu fakta otomatis menahan (`on_hold`) seluruh draf dan jadwal yang terdampak.
5. **Multi-Brand Isolation & Idempotent Side-Effects:** Seluruh entitas operasional diikat oleh `brand_id` (mendukung hapus total UU PDP) dan setiap aksi keluar (unggah konten, kirim email/WhatsApp, webhook masuk) memakai `idempotency_key`.
6. **Untrusted Input Isolation:** Hasil *scraping* dari `/scraper` dan pesan masuk pelanggan selalu diperlakukan sebagai data mentah berbatas (*untrusted data*), tidak pernah digabung sebagai instruksi sistem pada prompt Gemini.

---

## 2. Tech Stack & Keputusan Teknis

| Layer | Teknologi | Alasan & Peran |
| --- | --- | --- |
| **Framework Web, Core API & AI Agents** | Next.js 16 (App Router), React 19, TypeScript 5 | Menyatukan Frontend UI, Core Services (`app/api/*`, auth/guest, guardrail, webhook, OAuth, publisher, `/r/[code]`), dan **AI Agents (pemanggilan Gemini API langsung + *execution trace*)** dalam satu codebase berketik kuat |
| **UI System & Styling** | **shadcn/ui (Base UI)** + Tailwind CSS 4 | Komponen aksesibel berbasis `@base-ui/react` untuk Dialog, Sheet/Drawer, Tabs, Collapsible (Panel Persetujuan, Tombol Krisis, Execution Trace) |
| **Form & Validasi** | **React Hook Form** + **Zod** (`@hookform/resolvers/zod`) | *Single source of truth* skema validasi di `lib/validations/*` untuk form client, Route Handler server, dan *structured output* Gemini API |
| **ORM & Migrasi** | **Drizzle ORM** + `drizzle-kit` | Ringan, *serverless-friendly*, *type-safe* penuh dengan TypeScript, dan mendukung driver resmi Neon |
| **Database** | **Neon Serverless PostgreSQL** | PostgreSQL terkelola dengan *connection pooling* (PgBouncer), *autoscaling*, dan *database branching* |
| **Cache, Rate Limit & Job State** | **Upstash Redis Serverless** (REST API) | *Rate limiting*, kuota sesi tamu, dan status job gambar. Jadwal unggah dan follow-up disimpan di PostgreSQL |
| **Model AI** | Gemini API (dipanggil langsung dari server Next.js via SDK / REST) | Perencanaan kampanye, cek klaim, klasifikasi pesan 3 tingkat, skor prospek, generasi konten/gambar |
| **Layanan Scraping Khusus (`/scraper`)** | Python 3.12+, **FastAPI**, **Pydantic v2** | Khusus *safe web scraping* (DNS anti-SSRF, `robots.txt`, ekstraksi HTML/kontak publik & metadata profil perusahaan) |
| **Integrasi Eksternal** | OAuth 2.0 (LinkedIn, X dengan PKCE, Instagram Graph, Google, Meta), WhatsApp Cloud API, Resend, webhook Email & WhatsApp | Publikasi konten dan percakapan dua arah dengan kepatuhan jendela 24 jam WhatsApp |
| **Deployment** | Vercel (Next.js fullstack + AI Agents, dan project terpisah untuk `/scraper`; Railway/Render sebagai alternatif) + Neon + Upstash | Topologi ringan: hampir seluruh beban aplikasi & AI berjalan serverless di Vercel, Python hanya aktif saat scraping |

---

## 3. Diagram Arsitektur Sistem

```mermaid
flowchart TB
    subgraph Client["Browser Client"]
        UI["Next.js UI (shadcn Base UI + Tailwind 4)"]
        Forms["React Hook Form + Zod"]
    end

    subgraph NextApp["Next.js Fullstack App + AI Agents (Vercel)"]
        Pages["App Router Pages & Server Components"]
        API["Route Handlers (/api/*) & Redirect (/r/[code])"]
        Guard["Server-Side Guardrail & Approval Engine"]
        Agents["AI Agents Module (lib/agents/*: Planner, Claims, Classifier, Scorer, Analyst)"]
        Vault["OAuth Token Vault (AES-256-GCM)"]
        Drizzle["Drizzle ORM Client"]
    end

    subgraph ScraperSvc["Python Safe Scraper Service - /scraper (Railway/Render)"]
        FastAPI["FastAPI Internal API"]
        Scraper["Safe Scraper (DNS Anti-SSRF, robots.txt, HTML Extractor)"]
    end

    subgraph Data["Serverless Data Layer"]
        Neon[("Neon Serverless PostgreSQL")]
        Upstash[("Upstash Redis Serverless REST")]
    end

    subgraph Ext["External Services"]
        Gemini["Gemini API (Text, Image, Video)"]
        Social["Social Channel API (OAuth 2.0)"]
        WA["WhatsApp Business Platform & Email"]
        Web["Public Company Websites"]
    end

    UI --> Forms
    Forms --> Pages
    Forms --> API
    Pages --> Drizzle
    API --> Guard
    API --> Agents
    API --> Vault
    Guard --> Drizzle
    Agents --> Drizzle
    Drizzle --> Neon

    API -->|"Rate Limit & Job State (HTTPS REST)"| Upstash
    Agents -->|"Direct Server API Call"| Gemini
    API -->|"Internal HTTPS + X-Internal-Secret (Scraping Only)"| FastAPI
    FastAPI --> Scraper
    Scraper -->|"robots.txt & Bounded HTTP"| Web

    API --> Social
    API --> WA
    WA -->|"Inbound Webhooks (HMAC)"| API
```

---

## 4. Struktur Direktori Monorepo

```text
brand-ops/
├── app/
│   ├── (auth)/                      # Login, register, dan entry mode tamu
│   ├── onboarding/                  # Wizard onboarding data perusahaan
│   ├── kontak/[code]/               # Formulir kontak publik tujuan tautan berkode
│   ├── (app)/
│   │   ├── layout.tsx               # Shell utama: sidebar terkelompok, switcher akun, Tombol Krisis, Trace drawer
│   │   ├── dashboard/               # Ringkasan Harian, pintasan modul, grafik funnel & aktivitas
│   │   ├── brand-hub/               # Profil brand, fakta berversi, cek konsistensi
│   │   ├── campaigns/               # Instruksi kampanye & rencana sub-tugas
│   │   ├── studio/                  # Kalender konten, editor caption, status gambar, Cek Klaim
│   │   ├── approvals/               # Panel Persetujuan terpusat (approve/edit/reject)
│   │   ├── publisher/               # Pratinjau, jadwal & status unggahan idempoten
│   │   ├── leads/                   # Impor CSV, scraping aman, skor prospek, draf outreach
│   │   ├── inbox/                   # Percakapan Email/WA, badge risiko, eskalasi, opt-out
│   │   ├── analytics/               # Jejak konten organik ke transaksi & saran revisi
│   │   └── settings/                # Pengaturan terpusat: OAuth Vault & Hapus Data UU PDP
│   ├── r/[code]/route.ts            # Tautan berkode: catat klik atribusi & redirect
│   └── api/
│       ├── auth/                    # Sesi akun & mode tamu terisolasi
│       ├── onboarding/              # Simpan profil awal & fakta awal
│       ├── brands/                  # CRUD brand, facts (+ trigger invalidasi), crisis-toggle, delete (UU PDP)
│       ├── campaigns/               # Trigger AI plan_campaign langsung di Next.js
│       ├── content/                 # CRUD draf, AI generate_asset & check_claims, polling/SSE media job
│       ├── approvals/               # Daftar & keputusan persetujuan (server-side enforcement)
│       ├── publish/                 # OAuth 2.0 flow (/oauth/[provider]/start & callback), publish & retry backoff
│       ├── oauth/                   # Daftar metadata, simpan & cabut token OAuth terenkripsi
│       ├── leads/                   # Upload CSV, panggil Python /scraper, AI score_lead, draf outreach
│       ├── inbox/                   # Thread percakapan, AI classifier & balasan, opt-out, eskalasi
│       ├── webhooks/                # Receiver Email & WhatsApp (HMAC + jendela 24 jam)
│       ├── analytics/               # Atribusi, deals, & AI analyze_performance
│       ├── brand-rules/             # Usulan & persetujuan aturan tulisan
│       ├── channels/                # Kredensial kanal pesan & profil WhatsApp
│       ├── public/inquiry/          # Penerima formulir kontak publik
│       ├── cron/tick/               # Jadwal unggah & follow-up (Bearer CRON_SECRET)
│       └── traces/                  # Pembacaan execution_traces per brand
├── components/
│   ├── ui/                          # Komponen shadcn/ui berbasis Base UI (@base-ui/react)
│   ├── notra-ui/                    # Sidebar & Stepper
│   └── features/                    # Workspace per modul, CrisisControl, ExecutionTraceDrawer, OAuthVaultCard
├── db/
│   ├── index.ts                     # Koneksi Drizzle ORM ke Neon (HTTP + WebSocket pool) & pg lokal
│   ├── schema/                      # Definisi tabel Drizzle (auth, brands, content, leads-inbox, audit, assist)
│   ├── migrations/                  # Output migrasi drizzle-kit
│   └── synthetic-seed.ts            # Seeder data sintetis untuk mode tamu
├── lib/
│   ├── agents/                      # Modul AI Agents Next.js (Gemini client, planner, claim-checker, classifier, scorer, analyst, tracer)
│   ├── validations/                 # Skema Zod bersama (RHF client, Route Handler server, & structured output AI)
│   ├── guardrails/                  # Engine verifikasi approval, crisis lock, claim lock, WA 24h, publish backoff
│   ├── oauth/                       # Konfigurasi OAuth 2.0 & signed anti-CSRF state
│   ├── publisher/                   # LinkedIn, X, dan penjadwal
│   ├── messaging/                   # WhatsApp Cloud API & Resend, opt-out, cek klaim pesan
│   ├── follow-ups/                  # Follow-up terjadwal
│   ├── claims/                      # Teks klaim dan tautan fakta per draf
│   ├── rules/                       # Pencatatan koreksi untuk usulan aturan
│   ├── media/                       # Video Gemini Omni & storyboard
│   ├── dashboard/                   # Ringkasan Harian & data grafik
│   ├── webhooks/                    # Verifikasi HMAC-SHA256 Meta & Email
│   ├── scraper-client.ts            # Typed HTTP client dari Next.js ke Python /scraper
│   ├── rate-limit.ts                # Upstash Redis REST rate limiter & kuota tamu (+ fallback in-memory)
│   └── crypto.ts                    # Enkripsi AES-256-GCM untuk OAuth token vault
├── scraper/                         # Service Python terpisah khusus Safe Web Scraping (Fase 2)
│   ├── app/
│   │   ├── main.py                  # FastAPI entrypoint + middleware X-Internal-Secret
│   │   ├── config.py                # Pydantic Settings (SCRAPER_INTERNAL_SECRET, timeout, batas ukuran)
│   │   ├── ssrf.py                  # Validasi DNS anti-SSRF & blokir IP private/metadata
│   │   ├── robots.py                # Parser & kepatuhan robots.txt
│   │   └── extractor.py             # Ekstraksi HTML/kontak publik prospek & profil perusahaan
│   ├── tests/                       # pytest: anti-SSRF, robots.txt, ekstraksi HTML aman
│   └── pyproject.toml
├── instrumentation.ts               # Pewaktu lokal untuk jadwal unggah & follow-up
├── drizzle.config.ts                # Konfigurasi drizzle-kit (DIRECT_URL ke Neon)
├── components.json                  # Konfigurasi shadcn/ui (preset Base UI)
├── proxy.ts                         # Next.js 16 Proxy: proteksi rute sesi
└── docs/
```

---

## 5. Desain Database: Drizzle ORM + Neon Serverless PostgreSQL

### 5.1 Strategi Koneksi Neon Serverless
Neon menyediakan dua jenis *connection string*:
- **`DATABASE_URL` (Pooled / PgBouncer):** Dipakai oleh runtime Next.js (Core Services & AI Agents) untuk menangani banyak koneksi *serverless* secara efisien.
- **`DIRECT_URL` (Direct / Unpooled):** Dipakai khusus oleh `drizzle-kit migrate` / `drizzle-kit push` karena DDL/migrasi tidak cocok lewat *transaction pooling*.

Di Next.js (`db/index.ts`), kita menggunakan dua mode driver Drizzle secara terarah:
- **`drizzle-orm/neon-http`:** Untuk query baca/tulis tunggal berlatensi rendah (daftar brand, inbox, trace, redirect `/r/[code]`).
- **`drizzle-orm/neon-serverless` (WebSocket Pool):** Khusus untuk **transaksi atomik** yang melibatkan beberapa tabel sekaligus (mis. update `brand_facts` + invalidasi `draft_fact_links` + ubah `content_drafts` ke `on_hold` + buat `approval_requests`).

Layanan Python `/scraper` bersifat **stateless** dan **tidak perlu koneksi langsung ke PostgreSQL**; seluruh hasil ekstraksi dikembalikan via JSON ke Next.js lalu divalidasi Zod, dinilai oleh AI Agent Next.js, dan disimpan lewat Drizzle ORM.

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
    CONVERSATIONS ||--o{ FOLLOW_UPS : "menjadwalkan"
    BRANDS ||--o{ BRAND_RULES : "menetapkan"
```

### 5.3 Indeks & Batasan Penting
- `brand_facts(brand_id, category, key)` untuk pencarian cepat fakta per brand.
- `draft_fact_links(fact_id, fact_version_used)` untuk mempercepat *lookup* seluruh draf terdampak saat satu fakta diubah.
- `publish_jobs(idempotency_key)` **UNIQUE** untuk jaminan keras anti unggahan ganda.
- `attribution_links(code)` **UNIQUE** untuk *lookup* instan pada `GET /r/[code]`.
- `approval_requests(brand_id, status, created_at)` untuk query cepat antrean Panel Persetujuan.
- `execution_traces(brand_id, run_id, created_at)` untuk penelusuran kronologis *execution trace*.
- `follow_ups(brand_id, status, send_at)` dan `brand_rules(brand_id, status)` untuk follow-up jatuh tempo dan aturan aktif.
- Semua relasi anak dari `brands` menggunakan `ON DELETE CASCADE` agar penghapusan data pengguna (UU PDP) tuntas dan bersih.

---

## 6. Alur Data Kritis (Sequence Diagrams)

### 6.1 Skenario Utama: Ubah Harga -> Invalidasi Klaim -> Persetujuan -> Publish

```mermaid
sequenceDiagram
    actor User
    participant UI as Next.js UI (shadcn Base UI)
    participant API as Next.js Route Handler + AI Agents
    participant Gemini as Gemini API
    participant DB as Neon PostgreSQL
    participant Social as Social API (OAuth)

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
    API->>Gemini: check_claims (verifikasi klaim terhadap brand_facts terbaru)
    Gemini-->>API: JSON terstruktur (claim_status = "bersumber" + fact_links)
    API->>DB: Update approval_requests = "approved", content_drafts = "ready"
    API->>DB: Insert publish_jobs (idempotency_key)
    API->>Social: Publish post (dengan tautan berkode /r/[code])
    Social-->>API: external_post_id
    API->>DB: Update publish_jobs = "published" + execution_traces
    API-->>UI: Status terbit + link konten
```

### 6.2 Alur Inbox Agent: Webhook -> Klasifikasi 3 Tingkat di Next.js -> Guardrail Server

```mermaid
sequenceDiagram
    participant Ext as WhatsApp / Email Webhook
    participant API as Next.js Webhook Handler + AI Classifier
    participant Gemini as Gemini API
    participant DB as Neon PostgreSQL

    Ext->>API: POST /api/webhooks/whatsapp (HMAC-SHA256 verified)
    API->>DB: Cek brands.automation_paused & conversation.opt_out
    API->>DB: Simpan message (direction = inbound, update last_inbound_at)

    alt Automation Paused atau Opt-Out
        API-->>Ext: 200 OK (tidak ada aksi otomatis)
    else Otomatisasi Aktif
        API->>Gemini: Classify untrusted_text + brand_facts (structured JSON)
        Gemini-->>API: risk_level + draft_reply + cited_fact_ids + lead_score_delta
        API->>DB: Catat execution_traces

        alt risk_level == "Aman", klaim bersumber, dan balas otomatis sudah disetujui brand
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

### 6.3 Alur Lead Finder & Impor URL: Next.js -> Python `/scraper` -> Gemini Scoring

```mermaid
sequenceDiagram
    actor User
    participant API as Next.js (/api/leads/scrape)
    participant Scraper as Python /scraper (FastAPI)
    participant Web as Situs Perusahaan Publik
    participant Gemini as Gemini API
    participant DB as Neon PostgreSQL

    User->>API: Kirim daftar URL target + kata kunci ICP
    API->>Scraper: POST /internal/scrape/leads (X-Internal-Secret)
    Scraper->>Scraper: Validasi DNS anti-SSRF & cek robots.txt
    Scraper->>Web: HTTP GET berbatas ukuran & timeout
    Web-->>Scraper: HTML halaman publik
    Scraper-->>API: Data mentah terstruktur (company, contacts, excerpt, skipped_reasons)
    API->>Gemini: score_lead (nilai kecocokan ICP + alasan dari data mentah berbatas)
    Gemini-->>API: score (0-100) + reason
    API->>DB: Deduplikasi & simpan leads + execution_traces
    API-->>User: Daftar prospek tersimpan + alasan dilewati
```

### 6.4 Pekerjaan Terjadwal

Di `next dev` dan `next start`, pewaktu di `instrumentation.ts` berjalan tiap menit. Di Vercel, `vercel.json` memanggil `GET /api/cron/tick` sekali sehari dengan `CRON_SECRET`. Keduanya menerbitkan draf yang jatuh tempo (hanya yang disetujui, klaimnya bersumber, dan brand tidak dalam krisis) serta mengirim follow-up yang jatuh tempo.

---

## 7. Kontrak Komunikasi Internal: Next.js <-> Python `/scraper`

Layanan Python `/scraper` hanya menangani **safe scraping** (stateless). Semua endpoint dilindungi oleh:
- Header wajib `X-Internal-Secret` (dicocokkan dengan *constant-time compare*).
- Header `X-Request-Id` & `X-Brand-Id` untuk korelasi log dan *execution trace*.
- Validasi payload ketat: **Zod** di pengirim (Next.js `lib/scraper-client.ts`) dan **Pydantic v2** di penerima (`/scraper`).

| Endpoint `/scraper` | Mode | Input Inti | Output Inti |
| --- | --- | --- | --- |
| `GET /health` | Sinkron | - | `status: "ok"` |
| `POST /internal/scrape/leads` | Sinkron (berbatas timeout) | `target_urls[]` (maks. 5), `respect_robots: true` | `results[{source_url, company_name, contact_email, contact_phone, excerpt}]`, `skipped[{url, reason}]` |
| `POST /internal/scrape/brand-url` | Sinkron (berbatas timeout) | `website_url` | `title`, `description`, `contact_email`, `contact_phone`, `page_excerpts[]` (untuk diekstrak menjadi kandidat `brand_facts` oleh Gemini di Next.js) |

Seluruh fungsi AI Agent lainnya (`plan_campaign`, `check_claims`, `generate_asset`, `score_lead`, `classify_inbox`, `analyze_performance`) berjalan **langsung di dalam Next.js (`lib/agents/*`)** tanpa hop HTTP tambahan ke Python.

---

## 8. Arsitektur Frontend (shadcn Base UI + React Hook Form + Zod)

### 8.1 Komponen UI dengan shadcn/ui (Base UI)
- Menggunakan preset **Base UI (`@base-ui/react`)** pada `shadcn`:
  - **Panel Persetujuan:** `Tabs` (Menunggu / Disetujui / Ditolak) + dialog sunting/tolak.
  - **Tombol Krisis:** `AlertDialog` konfirmasi di header global + *status banner* persisten saat `automation_paused = true`.
  - **Execution Trace:** `Sheet` drawer kanan + `Collapsible` payload JSON input/output, filter pencarian, dan status approval.
  - **Content Studio:** Highlight klaim inline (`bersumber`, `kedaluwarsa`, `tanpa_sumber`) aman tanpa `dangerouslySetInnerHTML`.

### 8.2 Pola Form & Output AI End-to-End (React Hook Form + Zod)
Skema di `lib/validations/<domain>.ts` menjadi kontrak tunggal untuk:
1. Form client via `useForm` + `zodResolver`.
2. Validasi input Route Handler via `schema.safeParse(body)`.
3. Validasi *structured output* JSON dari Gemini API di `lib/agents/*` sebelum data masuk ke PostgreSQL.

### 8.3 Mode Tamu (*Guest Demo Session*)
- Pengguna masuk tanpa registrasi melalui `POST /api/auth/guest`.
- Server membuat sesi tamu terisolasi dengan brand sintetis (`is_guest_demo = true`) serta *rate limit* dan kuota harian per sesi yang ditegakkan lewat Upstash Redis REST (`lib/rate-limit.ts`).

---

## 9. Arsitektur Keamanan, Privasi & Keandalan

### 9.1 Guardrail & Keamanan
- **Prompt Injection (di Next.js `lib/agents/*`):** Semua konten eksternal (teks web dari `/scraper` dan pesan pelanggan) dibungkus sebagai data mentah terpisah (*untrusted input*) dan output LLM divalidasi skema Zod. Keputusan eksekusi aksi tetap ditegakkan secara deterministik di `lib/guardrails/policy.ts`.
- **Anti-SSRF pada Safe Scraper (`/scraper` & fallback lokal `lib/leads/safe-scraper.ts`):**
  1. Hanya izinkan skema `http`/`https`, tolak kredensial pada URL.
  2. Resolve DNS terlebih dahulu dan tolak alamat IP private, loopback, link-local, multicast, dan cloud metadata (`169.254.169.254`).
  3. Tolak redirect ke host internal, patuhi `robots.txt`, batasi ukuran respons dan timeout, serta terapkan *rate limit* di Next.js via Upstash Redis.
- **OAuth Token Vault:** Access & refresh token dienkripsi dengan `AES-256-GCM` memakai `OAUTH_ENCRYPTION_KEY` di server dan dapat dicabut kapan saja di `/settings`.

### 9.2 Privasi (UU PDP)
- Demo publik dan video hanya menggunakan **data sintetis**.
- Endpoint `DELETE /api/brands/:id` (dipusatkan di `/settings`) menghapus seluruh data brand beserta fakta, prospek, percakapan, token OAuth, dan *execution trace* secara kaskade (`ON DELETE CASCADE`).

### 9.3 Keandalan
- **Idempotency:** `publish_post`, `send_message`, dan webhook masuk menyertakan `idempotency_key` unik sehingga percobaan ulang tidak menimbulkan duplikasi.
- **Retry & Exponential Backoff:** Percobaan ulang publikasi dibatasi maksimal 3 kali dengan jeda eksponensial (`lib/guardrails/policy.ts`); kegagalan permanen dicatat pada `error_message`.
- **Video:** berkas hasil Gemini Omni diproksi lewat `/api/content/[id]/video/file` sehingga API key tidak sampai ke browser.
- **Graceful Fallback:** Jika API kanal produksi, kunci `GEMINI_API_KEY`, atau layanan `/scraper` belum aktif, sistem menyediakan fallback deterministik/simulasi yang **berlabel jelas** di UI.

---

## 10. Konfigurasi Lingkungan & Deployment

### Environment Variables Utama

| Variabel | Dipakai Oleh | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Next.js | Neon PostgreSQL **pooled** connection string (`sslmode=require`) |
| `DIRECT_URL` | Drizzle Kit (migrasi) | Neon PostgreSQL **direct/unpooled** connection string |
| `UPSTASH_REDIS_REST_URL` | Next.js | URL REST API Upstash Redis Serverless (rate limit, kuota tamu, status job) |
| `UPSTASH_REDIS_REST_TOKEN` | Next.js | Token autentikasi Upstash Redis REST API |
| `GEMINI_API_KEY` | Next.js (`lib/agents/*`) | Kunci API Gemini untuk AI Agents (perencanaan, cek klaim, klasifikasi, skor, konten) |
| `SCRAPER_SERVICE_URL` | Next.js (`lib/scraper-client.ts`) | Base URL menuju layanan Python `/scraper` (opsional; fallback ke safe scraper lokal Next.js jika belum diisi) |
| `SCRAPER_INTERNAL_SECRET` | Next.js & `/scraper` | Secret autentikasi antar-service (`X-Internal-Secret`) |
| `OAUTH_ENCRYPTION_KEY` | Next.js | Kunci 32-byte (64 hex) untuk enkripsi AES-256-GCM token OAuth |
| `GEMINI_MODEL`, `GEMINI_IMAGE_MODEL` | Next.js | Opsional; bawaan ada di `lib/env.ts` |
| `GEMINI_VIDEO_MODEL`, `VIDEO_DAILY_LIMIT` | Next.js | Opsional; tanpa model video, Studio menyusun storyboard |
| `X_CLIENT_ID`, `X_CLIENT_SECRET` | Next.js | Opsional; tanpa keduanya kanal X disimulasikan |
| `CRON_SECRET` | Next.js | Bearer token `/api/cron/tick` |
| `DB_DRIVER` | Next.js | Opsional; paksa driver `neon` atau `pg` |
| `NEXT_PUBLIC_APP_URL` | Next.js | URL publik aplikasi (callback OAuth & tautan berkode `/r/[code]`) |
| `LINKEDIN_*`, `META_*`, `GOOGLE_*`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `EMAIL_WEBHOOK_SECRET` | Next.js | Kredensial OAuth 2.0 produksi dan secret verifikasi webhook (opsional untuk demo) |

### Topologi Deployment
- **Vercel (Root Monorepo):** Menjalankan seluruh **Next.js 16** (UI + Core Services + AI Agents yang memanggil Gemini API langsung), terhubung ke **Neon Serverless PostgreSQL** dan **Upstash Redis Serverless**.
- **Vercel project kedua, Railway, atau Render (Subdirektori `/scraper`):** Menjalankan 1 proses ringan **Python FastAPI** khusus untuk *safe web scraping* (`uvicorn app.main:app`) saat dipanggil oleh Lead Finder atau impor URL Brand Hub.
- **Neon:** Branch `main` untuk produksi/demo publik dan branch `dev` untuk pengembangan lokal.
