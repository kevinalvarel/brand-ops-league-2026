# Plan P0A — Tahap 1A: Pondasi Web App, Database & Mode Tamu

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md#L123)  
> **Prioritas:** `P0A` (Pondasi Web App Wajib Demo — fokus root Next.js, sebelum `/agent` di `P0B`)  
> **Target Selesai:** Web App Next.js 16 berjalan mulus dengan seluruh tabel inti PostgreSQL termigrasi via Drizzle ORM, autentikasi akun + mode tamu terisolasi memuat data sintetis dari PostgreSQL, modul enkripsi OAuth AES-256-GCM + endpoint revoke berfungsi, serta layout dasar (sidebar modul, *brand switcher*, indikator & **Tombol Krisis**, tombol mode tamu) siap pakai.

---

## 1. Tujuan & Ruang Lingkup

Tahap **P0A** memfokuskan pekerjaan Tahap 1 khusus pada **Web App (root monorepo Next.js + PostgreSQL)** agar pondasi data, keamanan, autentikasi, mode tamu, dan shell UI stabil lebih dulu sebelum menyambungkan service Python `/agent` & Redis Worker pada tahap **P0B**.

### Cakupan Pekerjaan (`P0A` — Web App)
1. **Database Lokal (`docker-compose.yml`):** Container `postgres` (`postgres:16-alpine`) dengan healthcheck & volume persisten untuk pengembangan lokal (serta dukungan penuh **Neon Serverless PostgreSQL**).
2. **Database & Drizzle ORM (`db/`):** Skema Drizzle lengkap untuk seluruh 14 tabel inti di `docs/roadmap.md` Bagian 2 + 2 tabel autentikasi (`users`, `sessions`), migrasi `drizzle-kit`, dan seeder **data sintetis B2B** (`NusaLogistik B2B`) yang dipakai ulang oleh mode tamu.
3. **Autentikasi Akun & Mode Tamu Terisolasi:** Registrasi, login (`crypto.scrypt` + `HttpOnly` session cookie), dan `POST /api/auth/guest` yang membuat sesi tamu terisolasi beserta salinan brand sintetisnya sendiri (sehingga aksi satu tamu tidak memengaruhi tamu lain).
4. **OAuth Token Vault (`lib/crypto.ts`) & Revoke:** Enkripsi simetris terautentikasi **AES-256-GCM** untuk token OAuth + endpoint daftar metadata token dan pencabutan (`revoke`) terisolasi per `brand_id`.
5. **Layout Dasar Next.js (Upgrade Shell yang Sudah Ada):** Meningkatkan `app/(app)/layout.tsx` (Notra UI inset sidebar + logo BrandOps di `public/brand/`) dengan **Brand Switcher** nyata, **Indikator & Tombol Krisis** nyata (`automation_paused`), halaman masuk/auth (`app/page.tsx`, `app/(auth)/*`), halaman Dashboard yang menampilkan data sintetis nyata dari PostgreSQL + kartu OAuth Vault, serta rute nyata untuk setiap modul sidebar.

### Di Luar Ruang Lingkup `P0A` (Ditunda ke `P0B` / Tahap Berikutnya)
- Folder `/agent` (Python FastAPI, Pydantic v2, `asyncpg`, ARQ Redis Worker, `pytest`) → **`P0B`**.
- Service `redis`, `agent`, `agent-worker` di `docker-compose.yml` → **`P0B`**.
- `lib/agent-client.ts`, `app/api/agent/*`, dan panel uji worker `/agent` → **`P0B`**.
- Fitur bisnis penuh Brand Hub, Cek Klaim, Lead Finder, Inbox Agent, Content Studio, Publisher, Analyst → **Tahap 2–5**.

---

## 2. Catatan Arsitektur & Hal yang Perlu Review

> [!IMPORTANT]
> **Kompatibilitas Next.js 16 (`cacheComponents: true` & `proxy.ts`):**  
> `next.config.ts` mengaktifkan `cacheComponents: true` dan `partialPrefetching: true`. Sesuai panduan Next.js 16 (`node_modules/next/dist/docs/`):
> 1. Semua pembacaan `cookies()` / sesi pada Server Component **wajib berada di dalam `<Suspense>` boundary** agar `next build` berhasil.
> 2. Proteksi rute optimistik menggunakan konvensi **`proxy.ts`** di root proyek (pengganti `middleware.ts`), sementara otorisasi penuh tetap ditegakkan di server DAL (`lib/auth/session.ts`) dan setiap Route Handler.

> [!IMPORTANT]
> **Dual-Driver Database (Neon Serverless + Docker PostgreSQL Lokal):**  
> `drizzle-orm/neon-http` & `drizzle-orm/neon-serverless` hanya terhubung ke endpoint Neon dan tidak bisa langsung terhubung ke container `postgres:16` lokal.  
> Di `db/index.ts`:
> - Host Neon (`*.neon.tech` atau `DB_DRIVER=neon`) → **`drizzle-orm/neon-http`** (query ringan) + **`drizzle-orm/neon-serverless`** (WebSocket Pool untuk transaksi atomik), sesuai `docs/ARCHITECTURE.md` Bagian 5.1.
> - PostgreSQL lokal (`localhost` / container Docker) → **`drizzle-orm/node-postgres`** (`pg.Pool`) secara otomatis.

> [!NOTE]
> **Konfirmasi Sebelum Eksekusi (opsional jika ingin mengubah default):**
> 1. **Package Manager:** Default **`bun`** (tersedia `bun 1.4.4` dan `bun.lock`). Beri tahu jika lebih memilih `npm`.
> 2. **Target Database Lokal:** Default **PostgreSQL via `docker-compose.yml`** (siap pindah ke Neon dev branch cukup lewat `.env.local`).
> 3. **Arah Visual UI (Antislop R-37):** Melanjutkan shell netral `oklch` + logo BrandOps + sidebar Notra UI yang sudah ada (`ENERGY 1 / RHYTHM 1 / MOTION 1`), dengan aksen merah semantik khusus untuk **Tombol Krisis**.

---

## 3. Arsitektur Alur Web App (`P0A`)

```mermaid
flowchart LR
    Browser["Browser (Next.js UI + RHF + Zod)"] --> Proxy["Next.js 16 proxy.ts (Optimistic Auth Check)"]
    Proxy --> Pages["App Router Server Components (<Suspense> + DAL)"]
    Browser --> API["Route Handlers (/api/auth/*, /api/brands/*, /api/oauth/*, /api/session/*)"]
    API --> Crypto["lib/crypto.ts (AES-256-GCM Vault)"]
    API --> Drizzle["Drizzle ORM (Neon Serverless / pg.Pool)"]
    Pages --> Drizzle
    Drizzle --> PG[("PostgreSQL (Shared Schema siap P0B)")]
```

---

## 4. Arah Desain UI (Antislop — Mode `DURING`)

- **Design Read:** *Reading this as: B2B marketing & sales operations workspace for small Indonesian B2B teams, in a calm utilitarian visual language building on the existing BrandOps neutral shell, dial `ENERGY 1 / RHYTHM 1 / MOTION 1`.*
- **Keputusan Visual (R-31):**
  - **Warna (R-01, R-29):** Mempertahankan sistem warna netral `oklch` dari `app/globals.css` dengan **satu aksen semantik merah (`destructive`)** khusus untuk **Tombol Krisis** dan pencabutan token — tanpa gradien generik, glow, atau status dot berkedip.
  - **Tipografi (R-06):** `Geist` untuk UI/bacaan utama, `Geist Mono` hanya untuk identifier teknis & status kode.
  - **Ikon (R-04):** Konsisten memakai `@hugeicons/react` mengikuti sidebar Notra UI yang sudah ada.
  - **Copywriting (R-02, R-15, R-16):** Tanpa em dash (`—`) pada teks UI, tanpa buzzword AI generik, CTA spesifik aksi nyata (`Masuk Mode Tamu (Data Sintetis)`, `Hentikan Semua Otomatisasi`, `Cabut Token`).
  - **Integritas Navigasi & Interaksi (R-24, R-26, R-27, R-38):**
    - Seluruh tautan sidebar menuju rute App Router nyata (tidak ada `#hash` mati). Modul Tahap 2–5 menampilkan halaman status jujur (nama modul, konteks brand aktif, keterangan tahap pengerjaan, dan tombol kembali ke Dashboard).
    - Data Mode Tamu ditandai dengan badge fungsional **Mode Tamu: Data Sintetis**.
    - Semua tampilan data memiliki state **loading**, **empty** (dengan sebab & aksi berikutnya), dan **error** (dengan aksi coba lagi).
  - **Responsif & Aksesibilitas (R-03, R-32, R-39):** Layout reflow bersih di desktop, tablet (~768px), dan mobile (~375px), tanpa horizontal overflow, tap target ≥ `44px`, navigasi keyboard penuh (`Tab`, `Enter`, `Escape`) dengan focus ring jelas.

---

## 5. Rencana Perubahan File (Root Next.js — Tanpa `/agent`)

### A. Infrastruktur Lokal & Dependency

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `docker-compose.yml` | Service `postgres` (`postgres:16-alpine`, port 5432, healthcheck `pg_isready`, volume persisten). Redis & `/agent` akan ditambahkan pada `P0B`. |
| `[NEW]` | `.env.example` | Template env vars Web App (`DATABASE_URL`, `DIRECT_URL`, `OAUTH_ENCRYPTION_KEY`, `NEXT_PUBLIC_APP_URL`, plus placeholder komentar untuk env `P0B`). |
| `[MODIFY]` | `.gitignore` | Menambahkan pengecualian `!.env.example` agar template env aman di-commit. |
| `[MODIFY]` | `package.json` | Tambah dependencies (`drizzle-orm`, `@neondatabase/serverless`, `pg`, `ws`, `zod`, `react-hook-form`, `@hookform/resolvers`, `server-only`), devDependencies (`drizzle-kit`, `tsx`, `@types/pg`, `@types/ws`, `vitest`), dan script `db:generate`, `db:migrate`, `db:push`, `db:seed`, `test`. |

---

### B. Skema Database, Migrasi & Seeder (`db/`)

#### Dampak Skema Database
Seluruh tabel memakai `uuid` primary key (`defaultRandom()`), `timestamp(..., { withTimezone: true })`, dan isolasi `brand_id` dengan `ON DELETE CASCADE` (mendukung penghapusan penuh UU PDP). Seluruh 16 tabel dibuat sejak `P0A` agar `P0B` (`/agent`) dan Tahap 2–5 langsung berbagi skema final tanpa perombakan besar.

| Aksi | File | Tabel / Fungsi |
| --- | --- | --- |
| `[NEW]` | `drizzle.config.ts` | Konfigurasi `drizzle-kit` ke `./db/schema/index.ts`, output `./db/migrations`, memakai `DIRECT_URL ?? DATABASE_URL`. |
| `[NEW]` | `db/index.ts` | Dual-driver adapter: Neon (`neon-http` + `neon-serverless`) atau PostgreSQL lokal (`node-postgres` `pg.Pool`), mengekspor `db` & `dbTx`. |
| `[NEW]` | `db/schema/enums.ts` | Enum PostgreSQL: `claim_status` (`bersumber`, `kedaluwarsa`, `tanpa_sumber`), `approval_status` (`pending`, `approved`, `rejected`), `draft_status` (`draft`, `on_hold`, `ready`, `scheduled`, `published`), `publish_job_status` (`queued`, `processing`, `published`, `failed`), `channel_type` (`email`, `whatsapp`, `linkedin`, `instagram`, `x`), `message_direction` (`inbound`, `outbound`), `risk_level` (`aman`, `sensitif`, `berisiko`), `deal_status` (`open`, `won`, `lost`). |
| `[NEW]` | `db/schema/auth.ts` | `users` (`id`, `email` UNIQUE, `password_hash`, `name`, timestamps), `sessions` (`id`, `token_hash` UNIQUE, `user_id` nullable FK `users` cascade, `is_guest`, `active_brand_id` uuid nullable, `expires_at`, `created_at`). |
| `[NEW]` | `db/schema/brands.ts` | `brands` (`id`, `owner_user_id` nullable FK `users` cascade, `guest_session_id` nullable FK `sessions` cascade, `name`, `logo_url`, `bio`, `colors` jsonb, `tone_of_voice`, `automation_paused`, `is_guest_demo`, timestamps), `brand_facts` (index `(brand_id, category, key)`), `oauth_tokens`. |
| `[NEW]` | `db/schema/content.ts` | `campaigns`, `content_drafts`, `draft_fact_links` (index `(fact_id, fact_version_used)`), `publish_jobs` (UNIQUE `idempotency_key`). |
| `[NEW]` | `db/schema/leads-inbox.ts` | `attribution_links` (UNIQUE `code`), `leads`, `deals`, `conversations`, `messages` (UNIQUE `idempotency_key` nullable). |
| `[NEW]` | `db/schema/audit.ts` | `approval_requests` (index `(brand_id, status, created_at)`), `execution_traces` (index `(brand_id, run_id, created_at)`). |
| `[NEW]` | `db/schema/index.ts` | Barrel export seluruh tabel & relasi Drizzle. |
| `[NEW]` | `db/synthetic-seed.ts` | Fungsi transaksional `seedSyntheticBrand()` yang menanamkan data sintetis B2B lengkap: **1 brand contoh ("NusaLogistik B2B")**, **6 fakta Brand Hub** (harga paket, SLA pengiriman, jam operasional, FAQ, kontak bisnis, jangkauan gudang), **1 kampanye**, **2 draf konten + `draft_fact_links`**, **1 `attribution_link`**, **2 prospek B2B + 1 deal `open`**, **1 percakapan + 2 pesan**, **1 `approval_request` pending**, **1 `execution_trace` awal**, dan **1 koneksi OAuth contoh terenkripsi** (untuk verifikasi fitur revoke). |
| `[NEW]` | `db/seed.ts` | CLI seeder idempoten (`bun run db:seed`) yang membuat 1 akun demo lokal (`demo@brandops.local`) beserta brand sintetisnya. |

---

### C. Validasi Zod, Keamanan, Enkripsi OAuth & Auth DAL (`lib/`)

#### Dampak Validasi Zod (`lib/validations/`)
Skema tunggal di `lib/validations/*` dipakai bersama oleh React Hook Form (`zodResolver`) di client dan Route Handler (`safeParse`) di server.

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `lib/env.ts` | Validasi & akses terketik env vars sisi server (`DATABASE_URL`, `DIRECT_URL`, `OAUTH_ENCRYPTION_KEY`, `NEXT_PUBLIC_APP_URL`). |
| `[NEW]` | `lib/crypto.ts` | Enkripsi/dekripsi **AES-256-GCM** (`encryptToken`, `decryptToken`, `parseEncryptionKey`) dengan IV acak 12-byte, format terversi `v1:<iv>:<tag>:<ciphertext>`, menolak ciphertext yang dimodifikasi. |
| `[NEW]` | `lib/validations/auth.ts` | `registerSchema` (`name`, `email`, `password` min 8), `loginSchema` (`email`, `password`), `switchBrandSchema` (`brandId` UUID). |
| `[NEW]` | `lib/validations/brand.ts` | `crisisToggleSchema` (`automationPaused: boolean`, `reason?: string`), `revokeOAuthTokenSchema` (`tokenId` UUID). |
| `[NEW]` | `lib/auth/password.ts` | Hashing password berbasis Node `crypto.scrypt` + salt 16-byte + perbandingan `timingSafeEqual`. |
| `[NEW]` | `lib/auth/session.ts` | DAL sesi (`createUserSession`, `createGuestSession`, `getCurrentSession`, `requireSession`, `clearSession`, `getAccessibleBrands`, `assertBrandAccess`) dengan cookie `brandops_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` di production). |

---

### D. Next.js Proxy & API Route Handlers (`proxy.ts` & `app/api/*`)

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `proxy.ts` | Next.js 16 Proxy: cek optimistik cookie `brandops_session` untuk melindungi rute workspace (`/dashboard`, `/brand-hub`, `/campaigns`, `/studio`, `/approvals`, `/publisher`, `/leads`, `/inbox`, `/analytics`). |
| `[NEW]` | `app/api/auth/register/route.ts` | `POST`: validasi `registerSchema`, buat user + brand awal + session cookie. |
| `[NEW]` | `app/api/auth/login/route.ts` | `POST`: validasi `loginSchema`, verifikasi password, buat session cookie. |
| `[NEW]` | `app/api/auth/guest/route.ts` | `POST`: buat `sessions` (`is_guest = true`, TTL 24 jam) + jalankan `seedSyntheticBrand()` terisolasi dalam 1 transaksi DB + set cookie. |
| `[NEW]` | `app/api/auth/logout/route.ts` | `POST`: hapus session di DB + hapus cookie. |
| `[NEW]` | `app/api/auth/me/route.ts` | `GET`: info sesi, daftar brand milik user/guest, dan brand aktif. |
| `[NEW]` | `app/api/session/brand/route.ts` | `PATCH`: ubah `active_brand_id` sesi setelah verifikasi akses brand. |
| `[NEW]` | `app/api/brands/[id]/crisis/route.ts` | `PATCH`: toggle `brands.automation_paused` di PostgreSQL + catat jejak pada `execution_traces` (`tool_name = "pause_automation"`). |
| `[NEW]` | `app/api/oauth/tokens/route.ts` | `GET`: daftar metadata `oauth_tokens` milik brand aktif (tanpa pernah mengirim token mentah/ciphertext). |
| `[NEW]` | `app/api/oauth/tokens/[id]/revoke/route.ts` | `POST`: cabut token OAuth (`revoked_at = NOW()`, hapus ciphertext access/refresh token) khusus milik brand yang terverifikasi. |

---

### E. Frontend UI & Layout Dasar (`app/` & `components/`)

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `components/ui/alert-dialog.tsx`, `badge.tsx`, `card.tsx`, `label.tsx` | Komponen shadcn Base UI (preset `base-nova`) untuk form, status badge, dan dialog konfirmasi Tombol Krisis. |
| `[MODIFY]` | `app/layout.tsx` | Set `<html lang="id">` & metadata BrandOps. |
| `[MODIFY]` | `app/page.tsx` | Halaman entry BrandOps: logo BrandOps, ringkasan 2 janji utama, tombol utama **Masuk Mode Tamu (Data Sintetis)** (`POST /api/auth/guest`), serta tautan **Masuk** (`/login`) dan **Daftar** (`/register`). |
| `[NEW]` | `app/(auth)/layout.tsx`, `app/(auth)/login/page.tsx`, `app/(auth)/register/page.tsx` | Halaman autentikasi menggunakan React Hook Form + Zod (`zodResolver`), label eksplisit, pesan error validasi jelas, dan tombol langsung masuk Mode Tamu. |
| `[MODIFY]` | `components/notra-ui/app-sidebar/constants/brandops-nav.tsx` | Ubah link `#hash` menjadi rute App Router nyata (`/dashboard`, `/brand-hub`, `/campaigns`, `/studio`, `/approvals`, `/publisher`, `/leads`, `/inbox`, `/analytics`) + peta judul halaman. |
| `[NEW]` | `components/features/app-shell.tsx` | Client shell untuk `app/(app)/layout.tsx`: mengintegrasikan **`SidebarSwitcher`** (Brand Switcher nyata), `usePathname()` active state, badge fungsional **Mode Tamu: Data Sintetis**, **`CrisisControl`** + banner krisis persisten, dan `SidebarUserMenu` dengan tombol keluar nyata. |
| `[NEW]` | `components/features/crisis-control.tsx` | Indikator status otomatisasi + `AlertDialog` konfirmasi toggle `automation_paused` via `PATCH /api/brands/[id]/crisis`. |
| `[NEW]` | `components/features/oauth-vault-card.tsx` | Daftar koneksi token OAuth terenkripsi (metadata saja) + tombol nyata **Cabut Token** (`POST /api/oauth/tokens/[id]/revoke`). |
| `[NEW]` | `components/features/module-placeholder.tsx` | Komponen halaman tujuan jujur untuk modul Tahap 2–5 (menampilkan konteks brand aktif, ruang lingkup tahap, dan tautan kembali ke Dashboard). |
| `[MODIFY]` | `app/(app)/layout.tsx` | Server Component shell dengan `<Suspense>` (kompatibel `cacheComponents: true`) yang memuat sesi & daftar brand dari PostgreSQL lalu meneruskannya ke `AppShell`. |
| `[MODIFY]` | `app/(app)/dashboard/page.tsx` | Ringkasan nyata data brand aktif dari PostgreSQL (profil brand, fakta Brand Hub, draf konten, prospek, percakapan, antrean persetujuan) + `OAuthVaultCard` dengan state loading/empty/error lengkap. |
| `[NEW]` | `app/(app)/{brand-hub,campaigns,studio,approvals,publisher,leads,inbox,analytics}/page.tsx` | Rute App Router nyata untuk setiap modul sidebar (memenuhi antislop R-24, bebas tautan mati). |

---

## 6. Rencana Verifikasi (`P0A`)

### Automated Tests
1. **Unit Tests (Vitest):**
   ```powershell
   bun run test
   ```
   - `lib/__tests__/crypto.test.ts`: round-trip AES-256-GCM, IV unik per enkripsi, tamper detection (gagal saat tag/ciphertext diubah), validasi panjang kunci.
   - `lib/__tests__/password.test.ts`: hashing `scrypt` & verifikasi password benar/salah.
   - `lib/__tests__/validations.test.ts`: validasi skema Zod (`registerSchema`, `loginSchema`, `switchBrandSchema`, `crisisToggleSchema`).
2. **Lint & Production Build (Next.js 16 `cacheComponents: true`):**
   ```powershell
   bun run lint
   bun run build
   ```

### Verifikasi Integrasi & Manual End-to-End
1. **Database Lokal, Migrasi & Seeder:**
   ```powershell
   docker compose up -d
   bun run db:push
   bun run db:seed
   bun run dev
   ```
   Verifikasi seluruh 16 tabel & indeks terbentuk di PostgreSQL dan seeder idempoten.
2. **Alur Mode Tamu & Isolasi Sesi:**
   - Buka `http://localhost:3000`, klik **Masuk Mode Tamu (Data Sintetis)** → masuk ke `/dashboard` dengan data sintetis **NusaLogistik B2B** dari PostgreSQL.
   - Buka jendela Incognito kedua dan klik **Masuk Mode Tamu** → aktifkan **Tombol Krisis** di jendela 1, muat ulang jendela 2 → pastikan jendela 2 tetap `Otomatisasi Aktif` (isolasi penuh antar sesi tamu).
3. **Alur Autentikasi Akun & Brand Switcher:**
   - Uji registrasi di `/register`, keluar lewat menu user, lalu login kembali di `/login`.
   - Uji perpindahan brand di **Brand Switcher** & persistensi `active_brand_id` setelah refresh.
4. **Alur Enkripsi OAuth & Revoke:**
   - Verifikasi kolom `encrypted_access_token` di PostgreSQL tersimpan berformat `v1:...` (bukan plaintext).
   - Klik **Cabut Token** di Dashboard → status berubah `Dicabut`, `revoked_at` terisi, dan ciphertext token dibersihkan di DB.
5. **Audit Responsif & Aksesibilitas (Antislop R-35):**
   - Uji desktop, tablet (~768px), dan mobile (~375px): zero horizontal overflow, sidebar mobile sheet buka/tutup dengan tombol & `Escape`, navigasi keyboard penuh (`Tab`/`Shift+Tab`/`Enter`/`Escape`), console browser bersih dari error.

