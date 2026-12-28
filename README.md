# BrandOps

**Agen Pemasaran dan Penjualan B2B** (Tech League 2026 — Software Development).

BrandOps adalah aplikasi web berbasis agen AI untuk pengelola pemasaran bisnis jasa B2B kecil yang menjalankan siklus konten, prospek, percakapan, hingga analisis dengan **persetujuan manusia pada setiap aksi berisiko**.

Dua janji utama BrandOps:
1. **Klaim Berbukti:** Setiap klaim pada konten, email, dan balasan dapat dilacak ke fakta di **Brand Hub**. Saat satu fakta berubah (misalnya harga), seluruh draf dan jadwal yang memakai fakta lama otomatis ditahan.
2. **Jejak Konten Organik ke Transaksi:** Setiap prospek dan status transaksinya dapat dilacak kembali ke konten organik atau sumber yang membawanya lewat tautan berkode `/r/[code]`.

---

## Fitur Utama (P0)

| Modul / Fitur | Ringkasan Kemampuan |
| --- | --- |
| **Brand Hub** | Menyimpan profil brand, produk, harga, FAQ, gaya bahasa, sumber fakta berversi, ekstraksi kandidat fakta dari URL, dan deteksi perbedaan antarprofil. |
| **Cek Klaim** | Menandai setiap klaim sebagai `bersumber`, `kedaluwarsa`, atau `tanpa_sumber` via Gemini AI + verifikasi *server-side*. Mengunci publikasi jika masih ada klaim bermasalah. |
| **Content Studio** | Kalender konten, editor caption, 3 variasi caption berbasis Brand Hub, dan pembuatan aset gambar generatif (Gemini Image + pelacakan status di Upstash Redis). |
| **Publisher** | Pratinjau per platform, koneksi OAuth terenkripsi AES-256-GCM, unggah langsung/terjadwal dengan `idempotency_key` dan *exponential backoff*. |
| **Lead Finder** | Impor CSV, ekstraksi kontak bisnis publik lewat layanan Python `/scraper` (patuh `robots.txt` + anti-SSRF), skor prospek ICP oleh AI, dan draf *outreach*. |
| **Inbox Agent** | Klasifikasi pesan masuk Email & WhatsApp dalam 3 tingkat (`Aman` balas otomatis <= 30 dtk, `Sensitif` jadi draf persetujuan, `Berisiko` eskalasi ke manusia) dengan isolasi *prompt injection* dan kepatuhan jendela 24 jam WhatsApp. |
| **Analyst & Atribusi** | Tautan berkode (`/r/[code]`) menghubungkan konten organik -> percakapan -> prospek -> status transaksi (`open`/`won`/`lost`), disertai rekomendasi revisi kampanye berbasis data oleh Gemini AI. |
| **Panel Persetujuan & Tombol Krisis** | Guardrail *server-side* untuk semua aksi berisiko, *execution trace* seluruh pemanggilan tool, dan satu tombol krisis untuk menahan semua otomatisasi. |

---

## Arsitektur & Tech Stack

Proyek ini disusun sebagai **monorepo hybrid**:

- **Root (`Next.js Fullstack + AI Agents`):** Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, **shadcn/ui (Base UI)**, **React Hook Form + Zod**, **Drizzle ORM**, dan **AI Agents native (`lib/agents/*` memanggil Gemini API langsung)** untuk UI, Auth & Mode Tamu, CRUD Brand Hub, OAuth Vault, Guardrail Persetujuan, Webhook, Publisher, Atribusi `/r/[code]`, serta seluruh orkestrasi AI.
- **`/scraper` (`Python Safe Scraper Service`):** Python 3.12+, **FastAPI**, **Pydantic v2**, `httpx`, dan BeautifulSoup khusus untuk *safe web scraping* (`X-Internal-Secret`, DNS anti-SSRF, `robots.txt`, ekstraksi HTML kontak & profil perusahaan). Bersifat *stateless* tanpa koneksi database langsung.
- **Data & Infra:** **PostgreSQL embedded lokal (`@electric-sql/pglite`)** sebagai fallback otomatis tanpa setup saat dijalankan lokal, serta **Neon Serverless PostgreSQL** (atau Docker PostgreSQL) dan **Upstash Redis Serverless (REST API)** untuk produksi.

```text
brand-ops-league-2026/
├── app/                   # Next.js App Router (UI, Core API Route Handlers, /r/[code])
├── components/            # Komponen shadcn/ui (Base UI), form RHF+Zod, workspace modul
├── db/                    # Skema Drizzle ORM, migrasi, & seeder data sintetis juri
├── lib/
│   ├── agents/            # AI Agents Next.js (Gemini, planner, claim-checker, asset, inbox, scorer, analyst)
│   ├── guardrails/        # Engine guardrail server-side (Crisis, Claim, Opt-out, WA 24h, Publish backoff)
│   ├── scraper-client.ts  # Typed HTTP client ke Python /scraper (+ fallback lokal)
│   └── validations/       # Skema Zod bersama (form client, API server, structured output AI)
├── scraper/               # Service Python FastAPI khusus Safe Web Scraping (Vercel/Dockerfile/Render)
├── scripts/               # Skrip benchmark metrik PRD (scripts/benchmark-prd.ts)
├── docs/                  # PRD, Arsitektur, Roadmap, dan Implementation Plans
├── docker-compose.yml     # PostgreSQL 16 lokal untuk pengembangan
├── drizzle.config.ts      # Konfigurasi migrasi Drizzle Kit
├── proxy.ts               # Proteksi rute sesi Next.js 16
└── vercel.json            # Konfigurasi timeout fungsi AI di Vercel
```

---

## Cara Menjalankan Secara Lokal

### Opsi Tercepat: Jalan Langsung Tanpa Setup Database

Saat dijalankan secara lokal tanpa mengisi `DATABASE_URL` (atau jika masih memakai nilai placeholder `ep-xxx` dari `.env.example`), BrandOps otomatis:
- Memakai **PostgreSQL embedded (`@electric-sql/pglite`)** di folder `.brandops/pglite`
- Menjalankan migrasi skema Drizzle secara otomatis pada akses pertama
- Membuat akun & data sintetis demo (`NusaLogistik B2B`) secara otomatis
- Memakai fallback lokal untuk `OAUTH_ENCRYPTION_KEY`, *rate limiter* (in-memory), dan *safe scraper*

Cukup jalankan 2 perintah dari root repo:

```bash
bun install
bun run dev
```

Lalu buka **`http://localhost:3000`** di browser:
1. **Mode Tamu:** klik tombol Mode Tamu di halaman beranda untuk langsung mencoba dengan sesi terisolasi berdata sintetis.
2. **Akun Demo:** login di `/login` menggunakan:
   - Email: `demo@brandops.local`
   - Password: `BrandOpsDemo123!`

> **Catatan:** Untuk mereset database embedded ke kondisi bersih, jalankan `bun run db:seed:reset` (atau hapus folder `.brandops/` lalu jalankan `bun run dev`).

---

### Opsi Lengkap (Dengan Gemini API, Neon / Docker PostgreSQL, atau `/scraper`)

#### Prasyarat

- **Bun** (disarankan) atau Node.js 20+
- **Gemini API Key** *(opsional — bila kosong, agen AI otomatis memakai fallback deterministik berlabel)*
- **PostgreSQL 16** *(opsional saat lokal — gunakan embedded PGlite di atas, **Docker Desktop** via `docker-compose.yml`, atau **Neon Serverless PostgreSQL**)*
- **Python 3.12+** *(opsional saat lokal — tersedia fallback safe scraper lokal di Next.js)*
- **Upstash Redis Serverless** *(opsional saat lokal — otomatis fallback ke in-memory)*

#### 1. Konfigurasi Environment (`.env`)

Salin `.env.example` menjadi `.env` bila ingin memakai Gemini API atau layanan eksternal:

```bash
cp .env.example .env
```

> **Catatan:** Gunakan file `.env` (bukan hanya `.env.local`) karena skrip `db:seed` dan `benchmark:prd` memuat variabel lingkungan dari `.env` melalui `dotenv/config`.

Jika memakai database eksternal atau deploy produksi, buat kunci enkripsi 32-byte (`64` karakter hex) untuk `OAUTH_ENCRYPTION_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variabel | Status (Lokal / Produksi) | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Opsional / **Wajib** | Jika kosong (atau placeholder `ep-xxx`), lokal otomatis memakai embedded PGlite (`.brandops/pglite`). |
| `DIRECT_URL` | Opsional / **Wajib** | Connection string direct untuk `drizzle-kit` (samakan dengan `DATABASE_URL` jika memakai PostgreSQL lokal). |
| `OAUTH_ENCRYPTION_KEY` | Opsional / **Wajib** | 64 karakter hex untuk enkripsi token OAuth. Wajib di Vercel/produksi dengan DB eksternal. |
| `NEXT_PUBLIC_APP_URL` | Opsional / **Wajib** | Default `http://localhost:3000`. |
| `GEMINI_API_KEY` | **Disarankan** | API key Gemini untuk AI Agents. Jika kosong, sistem memakai fallback deterministik berlabel. |
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | Opsional | Kosongkan saat lokal untuk memakai fallback in-memory. |
| `SCRAPER_SERVICE_URL` & `SCRAPER_INTERNAL_SECRET` | Opsional | Kosongkan `SCRAPER_SERVICE_URL` jika ingin memakai fallback *safe scraper* lokal Next.js. |
| `LINKEDIN_*`, `META_*`, `GOOGLE_*`, `WHATSAPP_*`, `EMAIL_*` | Opsional | Kredensial OAuth/Webhook produksi. Jika kosong, memakai mode simulasi `_demo`. |

#### 2. *(Opsional)* Gunakan PostgreSQL Eksternal (Docker / Neon)

- **Opsi A — PostgreSQL Lokal via Docker**
  ```bash
  docker compose up -d
  ```
  Isi di `.env`:
  ```env
  DATABASE_URL="postgresql://brandops:brandops_local_dev@localhost:5432/brandops"
  DIRECT_URL="postgresql://brandops:brandops_local_dev@localhost:5432/brandops"
  ```

- **Opsi B — Neon Serverless PostgreSQL**
  Isi `DATABASE_URL` dengan URL *pooled* (`-pooler`) dan `DIRECT_URL` dengan URL *direct/unpooled* dari dashboard Neon.

Lalu push skema dan seed data demo:

```bash
bun run db:push
bun run db:seed:reset
```

#### 3. *(Opsional)* Jalankan Layanan Python Safe Scraper (`/scraper`)

```bash
cd scraper
python -m venv .venv
```

Aktifkan virtual environment:
- **Windows (PowerShell):** `.venv\Scripts\Activate.ps1`
- **macOS / Linux:** `source .venv/bin/activate`

Install dependency lalu jalankan server:

```bash
pip install -r requirements.txt
```

Set `SCRAPER_INTERNAL_SECRET` di `scraper/.env` (atau environment variable shell) dengan nilai yang sama persis dengan `SCRAPER_INTERNAL_SECRET` di `.env` root, dan isi `SCRAPER_SERVICE_URL="http://127.0.0.1:8000"` di `.env` root.

```bash
uvicorn app.main:app --reload --port 8000
```

Verifikasi layanan aktif di `http://127.0.0.1:8000/health` (`{"status":"ok","service":"brandops-scraper"}`).

---

## Pengujian, Lint, Build & Benchmark

```bash
# Unit tests Next.js (Vitest)
bun run test

# Lint & Build produksi Next.js
bun run lint
bun run build

# Unit tests Python /scraper (Pytest) - jalankan dari folder scraper/
cd scraper
pip install -e ".[dev]"
python -m pytest -v

# Benchmark metrik PRD (36 pesan uji sintetis + latensi plan_campaign & grounding)
# Pastikan GEMINI_API_KEY terisi di .env untuk benchmark live Gemini
bun run benchmark:prd

# Reset data sintetis demo/juri ke kondisi bersih
bun run db:seed:reset
```

---

## Panduan Deployment

1. **Next.js Fullstack + AI Agents (Vercel):**
   - Impor root repository ke Vercel (`vercel.json` sudah mengatur `maxDuration: 30` untuk seluruh endpoint AI).
   - Isi seluruh environment variable dari `.env.example` pada Project Settings Vercel (`NEXT_PUBLIC_APP_URL`, `DATABASE_URL`, `DIRECT_URL`, `OAUTH_ENCRYPTION_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SCRAPER_SERVICE_URL`, dan `SCRAPER_INTERNAL_SECRET`).
2. **Python Safe Scraper (Vercel, Railway, atau Render):**
   - **Vercel (Disarankan, serverless tanpa cold-sleep panjang):** Buat project Vercel terpisah dari repo yang sama dengan **Root Directory** = `scraper` (sudah dilengkapi `scraper/api/index.py` dan `scraper/vercel.json`), lalu isi env `SCRAPER_INTERNAL_SECRET`.
   - **Railway / Render (Alternatif):** Deploy direktori `scraper/` menggunakan `scraper/Dockerfile` (atau blueprint `scraper/render.yaml`).
   - Pastikan nilai `SCRAPER_INTERNAL_SECRET` sama persis dengan project Next.js di Vercel, lalu verifikasi `GET /health` mengembalikan `{"status":"ok","service":"brandops-scraper"}`.

---

## Dokumentasi Proyek

- [PRD (Product Requirements Document)](./docs/PRD.md)
- [Arsitektur Sistem & Skema Database](./docs/ARCHITECTURE.md)
- [Engineering Roadmap](./docs/roadmap.md)
- [`docs/plan/`](./docs/plan) — Rencana implementasi per fitur (`p0-*`, `p1-*`, `p2-*`)

---

## Tim Pengembang

| No | GitHub | Profil | Peran |
| --- | --- | --- | --- |
| 1 | `@addsarah` | [github.com/addsarah](https://github.com/addsarah) | Tim Pengembang |
| 2 | `@kevinalvarel` | [github.com/kevinalvarel](https://github.com/kevinalvarel) | Tim Pengembang |
| 3 | `@sayyidoliem` | [github.com/sayyidoliem](https://github.com/sayyidoliem) | Tim Pengembang |
| 4 | `@CubaFibonacci` | [github.com/CubaFibonacci](https://github.com/CubaFibonacci) | Tim Pengembang |
