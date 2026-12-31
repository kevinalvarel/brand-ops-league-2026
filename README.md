# BrandOps

**Agen Pemasaran dan Penjualan B2B** (Tech League 2026, Software Development).

BrandOps adalah aplikasi web berbasis agen AI untuk pengelola pemasaran bisnis jasa B2B kecil yang menjalankan siklus konten, prospek, percakapan, hingga analisis dengan **persetujuan manusia pada setiap aksi berisiko**.

Dua janji utama BrandOps:
1. **Klaim Berbukti:** Setiap klaim pada konten, email, dan balasan dapat dilacak ke fakta di **Brand Hub**. Saat satu fakta berubah (misalnya harga), seluruh draf dan jadwal yang memakai fakta lama otomatis ditahan.
2. **Jejak Konten Organik ke Transaksi:** Setiap prospek dan status transaksinya dapat dilacak kembali ke konten organik atau sumber yang membawanya lewat tautan berkode `/r/[code]`.

---

## Fitur Utama (P0)

| Modul / Fitur | Ringkasan Kemampuan |
| --- | --- |
| **Brand Hub** | Menyimpan profil brand, produk, harga, FAQ, gaya bahasa, sumber fakta, versi pembaruan, ekstraksi kandidat fakta dari URL, dan deteksi perbedaan antarprofil. |
| **Cek Klaim** | Menandai setiap klaim sebagai `bersumber`, `kedaluwarsa`, atau `tanpa_sumber` via Gemini AI + verifikasi server-side. Mengunci publikasi jika masih ada klaim bermasalah. |
| **Content Studio** | Kalender konten, editor caption, 3 variasi caption berbasis Brand Hub, dan pembuatan aset gambar generatif (Gemini Image + pelacakan status di Upstash Redis). |
| **Publisher** | Pratinjau per platform, koneksi OAuth terenkripsi AES-256-GCM, unggah langsung/terjadwal dengan `idempotency_key` dan *exponential backoff*. Kanal tanpa kredensial berlabel simulasi. |
| **Lead Finder** | Impor CSV, ekstraksi kontak bisnis publik lewat layanan Python `/scraper` (patuh `robots.txt` + anti-SSRF), skor prospek ICP oleh AI, dan draf *outreach*. |
| **Inbox Agent** | Klasifikasi pesan masuk Email & WhatsApp dalam 3 tingkat (`Aman` balas otomatis <= 30 dtk, `Sensitif` jadi draf persetujuan, `Berisiko` eskalasi ke manusia) dengan isolasi *prompt injection* dan kepatuhan jendela 24 jam WhatsApp. |
| **Analyst & Atribusi** | Tautan berkode (`/r/[code]`) membuka halaman kontak `/kontak/[code]`, lalu menghubungkan konten organik -> percakapan -> prospek -> status transaksi (`open`/`won`/`lost`), disertai rekomendasi revisi kampanye berbasis data oleh Gemini AI. |
| **Panel Persetujuan & Tombol Krisis** | Guardrail *server-side* untuk semua aksi berisiko, *execution trace* seluruh pemanggilan tool, dan satu tombol krisis untuk menahan semua otomatisasi. |

## Fitur Lanjutan (P1)

| Fitur | Letak | Catatan |
| --- | --- | --- |
| **Visualisasi Dashboard** | Dashboard | Pintasan modul, funnel klik sampai transaksi, aktivitas harian 14 hari, serta posisi draf dan prospek. |
| **Ringkasan Harian** | Dashboard | Persetujuan dan draf yang menunggu, pesan belum dijawab, prospek hangat, follow-up 24 jam, sisa kuota. |
| **Uji Sebelum Terbit** | Content Studio | Saran gaya bahasa, klaim berisiko, format kanal, dan keberatan pembeli. Pengguna memilih saran yang diterapkan. |
| **Agen Belajar dari Koreksi** | Brand Hub > Aturan tulisan | Suntingan dan penolakan dirangkum jadi usulan aturan. Aturan dipakai agen setelah disetujui. |
| **Follow-up terjadwal** | Inbox | Batal otomatis saat pelanggan membalas atau opt-out, ditahan selama Tombol Krisis aktif. |
| **Saran konten berikutnya** | Analytics > Saran Revisi | Tiga ide dari performa tautan atribusi dan fakta Brand Hub, bisa langsung jadi draf. |
| **Cari perusahaan di web** | Lead Finder > Ekstrak Situs | Gemini dengan Google Search. Hasil terpilih tetap lewat Safe Scraper. |
| **Video pendek** | Content Studio | Gemini Omni bila `GEMINI_VIDEO_MODEL` diisi, khusus akun terdaftar. Selain itu storyboard teks. |
| **Kanal X** | Pengaturan, Publisher | OAuth 2.0 PKCE, teks dan tautan atribusi. |
| **Profil WhatsApp lewat API** | Brand Hub > Cek konsistensi | Pratinjau dan konfirmasi sebelum profil bisnis diganti. |

---

## Arsitektur & Tech Stack

Proyek ini disusun sebagai **monorepo hybrid**:

- **Root (`Next.js Fullstack + AI Agents`):** Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, **shadcn/ui (Base UI)**, **React Hook Form + Zod**, **Drizzle ORM**, dan **AI Agents native (`lib/agents/*` memanggil Gemini API langsung)** untuk UI, Auth & Mode Tamu, CRUD Brand Hub, OAuth Vault, Guardrail Persetujuan, Webhook, Publisher, Atribusi `/r/[code]`, serta seluruh orkestrasi AI.
- **`/scraper` (`Python Safe Scraper Service`):** Python 3.12+, **FastAPI**, **Pydantic v2**, `httpx`, dan BeautifulSoup khusus untuk *safe web scraping* (`X-Internal-Secret`, DNS anti-SSRF, `robots.txt`, ekstraksi HTML kontak & profil perusahaan). Bersifat *stateless* tanpa koneksi database langsung.
- **Data & Infra Serverless:** **Neon Serverless PostgreSQL** dan **Upstash Redis Serverless (REST API)** untuk *rate limit*, kuota tamu, dan status media job.

```text
brand-ops/
├── app/
│   ├── (auth)/ & (app)/ # Next.js App Router UI & Workspace
│   ├── r/[code]/          # Redirect atribusi klik konten organik
│   ├── kontak/[code]/     # Formulir kontak publik tujuan tautan berkode
│   └── api/               # Route Handlers tipis (delegasi via ApiController ke Service Layer)
├── components/            # Komponen shadcn/ui (Base UI), form RHF+Zod, dan workspace modul
├── db/                    # Skema Drizzle ORM, migrasi, dan seeder data sintetis juri
├── lib/
│   ├── server/            # ApiController, hierarki AppHttpError, dan ExecutionTracer
│   ├── agents/            # Framework BaseAgent + GeminiClient (planner, claim-checker, asset, inbox, scorer, analyst, extractor)
│   ├── guardrails/        # GuardrailEngine (Crisis, Claim, Opt-out, WA 24h, Publish backoff)
│   ├── approvals/         # ApprovalService (Strategy Pattern per actionType) & queries
│   ├── brand-hub/         # BrandHubService, fact-invalidation, consistency
│   ├── campaigns/         # CampaignService & queries
│   ├── content/           # ContentStudioService & queries
│   ├── inbox/             # InboundWebhookProcessor (WA & Email), InboxService & queries
│   ├── leads/             # LeadService, LocalSafeScraper, csv-parser, scoring & queries
│   ├── publisher/         # PublisherService, klien LinkedIn & X, penjadwal
│   ├── messaging/         # Pengiriman WhatsApp Cloud API & email Resend, opt-out
│   ├── follow-ups/        # Follow-up terjadwal Inbox
│   ├── claims/ & rules/   # Teks klaim per draf; pencatatan koreksi pengguna
│   ├── media/             # Video Gemini Omni & storyboard
│   ├── dashboard/         # Ringkasan Harian & data grafik Dashboard
│   ├── oauth/             # OAuthProviderRegistry & SignedOAuthStateManager
│   ├── webhooks/          # WebhookSignatureVerifier (HMAC-SHA256)
│   ├── crypto.ts          # TokenCipher (AES-256-GCM + key buffer caching)
│   ├── rate-limit.ts      # RateLimiter & UpstashKvStore (REST + bounded memory fallback)
│   ├── scraper-client.ts  # ScraperServiceClient ke Python /scraper (+ fallback lokal)
│   └── validations/       # Skema Zod bersama (form client, API server, structured output AI)
├── scraper/               # Service Python FastAPI OOP (SafeScraperService, UrlSecurityValidator, RobotsPolicy, HtmlPageExtractor)
├── scripts/               # Skrip benchmark metrik PRD (scripts/benchmark-prd.ts)
└── docs/                  # PRD, Arsitektur, Roadmap, dan Implementation Plans
```

### Pola Arsitektur OOP & Efisiensi Backend

Backend Next.js dan layanan `/scraper` menerapkan pemisahan tanggung jawab berlapis:
- **HTTP Controller (`lib/server/api-handler.ts` & `errors.ts`):** `ApiController` menangani autentikasi sesi, verifikasi kepemilikan brand di DB, parsing JSON, validasi Zod, *rate limit* / kuota tamu, serta serialisasi `AppHttpError` secara seragam di seluruh Route Handler.
- **Domain Services:** Logika bisnis, transaksi atomik Drizzle, dan pencatatan `ExecutionTracer` dienkapsulasi pada `BrandHubService`, `CampaignService`, `ContentStudioService`, `ApprovalService`, `PublisherService`, `LeadService`, `InboxService`, dan `InboundWebhookProcessor`.
- **AI Agents (`BaseAgent` Template Method):** Seluruh agen mewarisi `BaseAgent<TInput, TSchema, TResult>` untuk standarisasi *pre-guard*, pembungkusan `<untrusted_data>`, validasi `citedFactIds`, dan *fallback* deterministik.
- **Efisiensi Query:** Query daftar memfilter `actionType`/`status` langsung di SQL, mutasi mengembalikan *single-item lookup* tanpa memindai ulang seluruh tabel brand, dan operasi *batch* (onboarding & lead scraping) menghindari query N+1 serta menjalankan AI scoring secara konkuren.

---

## Menjalankan Secara Lokal

### Prasyarat
- Bun dan Node.js 20+
- Python 3.12+ (untuk service `/scraper`, opsional saat lokal karena tersedia fallback *safe scraper* lokal)
- Database **Neon Serverless PostgreSQL** (atau PostgreSQL lokal)
- **Upstash Redis Serverless** (opsional saat lokal, fallback otomatis in-memory)
- **Gemini API Key** (opsional saat lokal; tanpa key, agen memakai cadangan berbasis aturan)

### 1. Instalasi & Jalankan Next.js (Root)

```bash
bun install
```

Salin `.env.example` menjadi `.env` dan isi variabel yang diperlukan (`DATABASE_URL`, `DIRECT_URL`, `OAUTH_ENCRYPTION_KEY`, dan opsional `GEMINI_API_KEY`, `UPSTASH_REDIS_*`, `SCRAPER_SERVICE_URL`, `SCRAPER_INTERNAL_SECRET`). `.env.example` menjelaskan cara membuat `OAUTH_ENCRYPTION_KEY`.

Siapkan skema database. Untuk database kosong:

```bash
bun run db:migrate
```

Database yang sebelumnya dibuat dengan `db:push` diperbarui dengan `db:push` juga. Jalankan di terminal interaktif karena Drizzle meminta konfirmasi sebelum mengubah skema:

```bash
bun run db:push
```

Lalu isi data sintetis untuk juri:

```bash
bun run db:seed:reset
```

`db:seed:reset` menghapus sesi tamu, brand demo tamu, dan seluruh brand milik akun demo sebelum mengisinya lagi. Jangan jalankan pada data yang ingin disimpan.

Kredensial kirim tidak diisi di `.env`. Sambungkan WhatsApp Cloud API (Phone Number ID dan access token) atau email Resend (alamat pengirim dan API key) per brand di **Pengaturan > Kanal pesan**. Tanpa sambungan, dan selalu pada mode tamu, pesan dicatat sebagai simulasi.

Jadwal unggah dan follow-up dijalankan pewaktu internal saat `next dev` atau `next start`. Di Vercel, `vercel.json` memanggil `/api/cron/tick` sekali sehari (butuh env `CRON_SECRET`). Halaman Publisher memeriksa jadwal unggah selama dibuka, dan membuka Inbox mengirim follow-up yang sudah jatuh tempo.

Integrasi P1 berikut opsional dan berbayar di sisi penyedia. Tanpa env-nya, fitur tetap jalan dalam mode berlabel:
- `GEMINI_VIDEO_MODEL` (mis. `gemini-omni-1.2-flash`) dan `VIDEO_DAILY_LIMIT`: video 8 detik. Kosong berarti storyboard teks.
- `X_CLIENT_ID` dan `X_CLIENT_SECRET`: aplikasi X tipe *Web App* dengan Callback URL `<NEXT_PUBLIC_APP_URL>/api/publish/oauth/x/callback`. Kosong berarti kanal X disimulasikan.
- Pencarian perusahaan memakai `GEMINI_API_KEY` yang sama dengan grounding Google Search.

Jalankan server pengembangan:

```bash
bun run dev
```

Buka `http://localhost:3000` di browser (tersedia **Mode Tamu berdata sintetis** serta akun demo). Email akun demo adalah `DEMO_USER_EMAIL` (bawaan `demo@brandops.local`) dan kata sandinya `DEMO_USER_PASSWORD` (bawaan ada di `db/seed.ts`).

### 2. Jalankan Layanan Python Safe Scraper (`/scraper`)

```bash
cd scraper
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Isi `SCRAPER_INTERNAL_SECRET` di environment atau `scraper/.env`. Tanpa nilai itu endpoint scraping menjawab 503. `GET /health` tetap bisa dipakai untuk memeriksa service.

### 3. Pengujian & Benchmark Metrik PRD

```bash
# Unit tests Next.js (Vitest)
bun run test

# Unit tests Python /scraper (Pytest, tidak ikut di requirements.txt)
pip install pytest pytest-asyncio
python -m pytest scraper/tests -v

# Benchmark metrik PRD (36 pesan uji sintetis + latensi plan_campaign & grounding)
bun run benchmark:prd

# Reset data sintetis juri ke kondisi bersih sebelum demo
bun run db:seed:reset
```

---

## Panduan Deployment

1. **Next.js Fullstack + AI Agents (Vercel):**
   - Terapkan skema ke database produksi lebih dulu (lihat langkah database di atas). Migrasi `0003` menambah tabel `follow_ups`, `brand_rules`, dan kolom `content_drafts.video_job`.
   - Impor root repository ke Vercel (`vercel.json` sudah mengatur `maxDuration: 30` untuk endpoint AI).
   - Isi seluruh env dari `.env.example` pada Project Settings Vercel, termasuk `NEXT_PUBLIC_APP_URL`, `DATABASE_URL`, `OAUTH_ENCRYPTION_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SCRAPER_SERVICE_URL`, `SCRAPER_INTERNAL_SECRET`, dan `CRON_SECRET`, serta bila dipakai `GEMINI_VIDEO_MODEL`, `VIDEO_DAILY_LIMIT`, `X_CLIENT_ID`, dan `X_CLIENT_SECRET`.
   - Webhook WhatsApp: arahkan Meta ke `/api/webhooks/whatsapp` dan isi `META_APP_SECRET` serta `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
2. **Python Safe Scraper (Vercel atau Railway / Render):**
   - **Vercel (Disarankan, gratis tanpa sleep):** Buat project Vercel terpisah dari repo yang sama dengan **Root Directory** = `scraper` (sudah dilengkapi `scraper/api/index.py` dan `scraper/vercel.json`), lalu isi env `SCRAPER_INTERNAL_SECRET` dan nonaktifkan/filter Git deploy bila perlu.
   - **Railway / Render (Alternatif):** Deploy direktori `scraper/` menggunakan `scraper/Dockerfile` (atau blueprint `scraper/render.yaml`).
   - Pastikan nilai `SCRAPER_INTERNAL_SECRET` sama persis dengan yang diisi di project Next.js Vercel, dan verifikasi `GET /health` mengembalikan `{"status":"ok","service":"brandops-scraper"}`.

---

## Dokumentasi Proyek

- [PRD (Product Requirements Document)](./docs/PRD.md)
- [Arsitektur Sistem & Skema Database](./docs/ARCHITECTURE.md)
- [Engineering Roadmap](./docs/roadmap.md)
- `docs/plan/` (Rencana implementasi per fitur: `p0-*`, `p1-*`, `p2-*`)

---

## Tim Pengembang

| No | GitHub | Profil | Peran |
| --- | --- | --- | --- |
| 1 | `@addsarah` | [github.com/addsarah](https://github.com/addsarah) | Tim Pengembang |
| 2 | `@kevinalvarel` | [github.com/kevinalvarel](https://github.com/kevinalvarel) | Tim Pengembang |
| 3 | `@sayyidoliem` | [github.com/sayyidoliem](https://github.com/sayyidoliem) | Tim Pengembang |
| 4 | `@CubaFibonacci` | [github.com/CubaFibonacci](https://github.com/CubaFibonacci) | Tim Pengembang |
