# BrandOps

**Agen Pemasaran dan Penjualan B2B** — Tech League 2026 (Software Development).

BrandOps adalah aplikasi web berbasis agen AI untuk pengelola pemasaran bisnis jasa B2B kecil yang menjalankan siklus konten, prospek, percakapan, hingga analisis dengan **persetujuan manusia pada setiap aksi berisiko**.

Dua janji utama BrandOps:
1. **Klaim Berbukti:** Setiap klaim pada konten, email, dan balasan dapat dilacak ke fakta di **Brand Hub**. Saat satu fakta berubah (misalnya harga), seluruh draf dan jadwal yang memakai fakta lama otomatis ditahan.
2. **Jejak Konten Organik ke Transaksi:** Setiap prospek dan status transaksinya dapat dilacak kembali ke konten organik atau sumber yang membawanya lewat tautan berkode.

---

## Fitur Utama (P0)

| Modul / Fitur | Ringkasan Kemampuan |
| --- | --- |
| **Brand Hub** | Menyimpan profil brand, produk, harga, FAQ, gaya bahasa, sumber fakta, versi pembaruan, dan deteksi perbedaan antarprofil. |
| **Cek Klaim** | Menandai setiap klaim sebagai `bersumber`, `kedaluwarsa`, atau `tanpa_sumber`. Mengunci publikasi jika masih ada klaim bermasalah. |
| **Content Studio** | Membuat kalender konten, caption, dan gambar generatif (via *job queue* dengan status terlihat). |
| **Publisher** | Pratinjau per platform, koneksi OAuth terenkripsi, unggah langsung/terjadwal ke 1 kanal nyata dengan *idempotency key* (anti unggahan ganda). |
| **Lead Finder** | Impor CSV & ekstraksi kontak bisnis publik (*safe scraper* patuh `robots.txt` + anti-SSRF), skor prospek beserta alasan, dan draf *outreach*. |
| **Inbox Agent** | Klasifikasi pesan masuk Email & WhatsApp dalam 3 tingkat (`Aman` balas otomatis ≤ 30 dtk, `Sensitif` jadi draf persetujuan, `Berisiko` eskalasi ke manusia) + kepatuhan jendela 24 jam WhatsApp. |
| **Analyst & Atribusi** | Tautan berkode (`/r/[code]`) menghubungkan konten organik → percakapan → prospek → status transaksi, disertai dasar saran revisi rencana. |
| **Panel Persetujuan & Tombol Krisis** | Guardrail *server-side* untuk semua aksi berisiko, *execution trace* seluruh pemanggilan tool, dan satu tombol untuk menahan semua otomatisasi. |

---

## Arsitektur & Tech Stack

Proyek ini disusun sebagai **monorepo hybrid**:

- **Root (`Next.js Fullstack`):** Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, **shadcn/ui (Base UI)**, **React Hook Form + Zod**, dan **Drizzle ORM** — menangani UI, Auth & Mode Tamu (data sintetis), CRUD Brand Hub, OAuth Token Vault, Guardrail Persetujuan, Webhook, Publisher, dan Redirect Atribusi.
- **`/agent` (`AI Agent Service`):** Python, **FastAPI**, **Pydantic v2**, dan **Redis Worker** — menangani orkestrasi tool AI (Gemini API), Cek Klaim, klasifikasi Inbox, *safe scraper*, serta *job queue* media dan jadwal unggah.
- **Database:** **Neon Serverless PostgreSQL** (berbagi database dengan isolasi per `brand_id`).

```text
brand-ops/
├── app/              # Next.js App Router (UI + Core API Route Handlers + /r/[code])
├── components/       # Komponen shadcn/ui (Base UI), form RHF+Zod, dan komponen fitur
├── db/               # Skema Drizzle ORM, migrasi, dan seeder data sintetis
├── lib/              # Skema Zod bersama, guardrail server-side, enkripsi OAuth, agent client
├── agent/            # Service Python FastAPI + Pydantic + Redis Worker (khusus AI Agent)
└── docs/             # PRD, Arsitektur, Roadmap, dan Implementation Plans
```

---

## Menjalankan Secara Lokal

### Prasyarat
- Node.js 20+
- Python 3.12+ (untuk service `/agent`)
- Akun/database **Neon Serverless PostgreSQL** (atau PostgreSQL lokal) & **Redis**
- API Key **Gemini**

### 1. Instalasi & Jalankan Next.js (Root)

```bash
npm install
```

Salin dan lengkapi variabel lingkungan pada `.env.local` (lihat daftar lengkap di [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md#10-konfigurasi-lingkungan--deployment)):

```env
DATABASE_URL=postgresql://...          # Neon pooled URL (sslmode=require)
DIRECT_URL=postgresql://...            # Neon direct URL untuk migrasi Drizzle
REDIS_URL=redis://localhost:6379
AGENT_SERVICE_URL=http://localhost:8000
AGENT_INTERNAL_SECRET=your-secret
OAUTH_ENCRYPTION_KEY=your-32-byte-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Jalankan server pengembangan:

```bash
npm run dev
```

Buka `http://localhost:3000` di browser (tersedia **mode tamu berdata sintetis**).

### 2. Jalankan Service Agen (`/agent`)

```bash
cd agent
# aktifkan virtualenv & install dependencies
uvicorn app.main:app --reload --port 8000
```

---

## Dokumentasi Proyek

- [PRD (Product Requirements Document)](./docs/PRD.md)
- [Arsitektur Sistem & Skema Database](./docs/ARCHITECTURE.md)
- [Engineering Roadmap](./docs/roadmap.md)
- `docs/plan/` — Rencana implementasi per fitur (`p0-*` / `p1-*`)

---

## Tim Pengembang

| No | GitHub | Profil | Peran |
| --- | --- | --- | --- |
| 1 | `@addsarah` | [github.com/addsarah](https://github.com/addsarah) | Tim Pengembang |
| 2 | `@kevinalvarel` | [github.com/kevinalvarel](https://github.com/kevinalvarel) | Tim Pengembang |
| 3 | `@sayyidoliem` | [github.com/sayyidoliem](https://github.com/sayyidoliem) | Tim Pengembang |
| 4 | `@CubaFibonacci` | [github.com/CubaFibonacci](https://github.com/CubaFibonacci) | Tim Pengembang |
