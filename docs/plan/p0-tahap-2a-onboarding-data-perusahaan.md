# Plan P0: Tahap 2A Onboarding Data Perusahaan & Brand Hub

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Tahap 2A: Onboarding Data Perusahaan + Brand Hub UI & CRUD + Trigger Invalidasi Fakta, sebelum integrasi `/agent` & Panel Persetujuan pada Tahap 2B)  
> **Ruang Lingkup Monorepo:** Root Next.js + Drizzle ORM / PostgreSQL (belum menyentuh `/agent`)

---

## 1. Tujuan & Latar Belakang

Sebelum masuk ke orkestrasi agen AI, Content Studio, Lead Finder, dan Inbox Agent, sistem perlu menyimpan **data perusahaan dan fakta inti** milik pengguna lalu menampilkannya secara terstruktur di **Brand Hub**:

1. **Setelah Register, Login (jika belum onboarding), atau Mode Tamu:** pengguna diarahkan ke `/onboarding` (wizard 4 langkah berbasis **Notra UI `Stepper`**) untuk mengisi dan menyimpan profil perusahaan serta fakta awal ke PostgreSQL.
2. **Segera setelah onboarding selesai:** pengguna langsung diarahkan ke **`/brand-hub/profile`** sehingga seluruh data perusahaan dan fakta yang baru diisi langsung terlihat, bisa ditinjau, diperbarui, dan dicek konsistensinya melalui 3 halaman nyata Brand Hub:
   - `/brand-hub/profile` (**Profil brand**): ringkasan & editor profil perusahaan, warna identitas, gaya bahasa, target klien (ICP), kanal utama, kontak bisnis, tautan ulangi onboarding, serta hapus brand (UU PDP).
   - `/brand-hub/facts` (**FAQ & fakta**): pengelolaan penuh `brand_facts` berversi (`version + 1`, `source_url`, `updated_at`), pencarian & filter kategori nyata, serta **Trigger Invalidasi Fakta Otomatis** (perubahan fakta menandai `draft_fact_links` lama sebagai `kedaluwarsa`, menahan draf terkait ke `on_hold`, dan membuat item di `approval_requests`).
   - `/brand-hub/consistency` (**Cek konsistensi**): pemeriksaan kelengkapan & keselarasan data antara profil brand dan `brand_facts`, plus generator teks profil siap salin per kanal utama (`LinkedIn`, `Instagram`, `WhatsApp`, `Email`, `X`) dengan tombol salin nyata.

---

## 2. Hal yang Perlu Review & Keputusan Desain

> [!IMPORTANT]
> **Alur Redirect Setelah Onboarding:**
> Setelah pengguna menekan **"Simpan Data Perusahaan & Buka Brand Hub"** di Langkah 4 `/onboarding`, pengguna diarahkan langsung ke **`/brand-hub/profile?onboarded=1`** (dengan notifikasi status penyimpanan sukses) agar mereka langsung melihat data perusahaannya yang baru tersimpan.

> [!IMPORTANT]
> **Perilaku Mode Tamu (`Guest`) di `/onboarding`:**
> - Sesi tamu menanamkan data sintetis `NusaLogistik B2B` dengan `onboardingCompletedAt: null` dan langsung masuk `/onboarding`.
> - Form otomatis memuat data contoh `NusaLogistik B2B` disertai banner jujur `Mode Tamu: Data Sintetis` serta tombol **"Kosongkan untuk Isi Data Sendiri"** dan **"Isi Ulang Data Contoh"**.
> - Tamu bisa langsung menyimpan data contoh untuk melihat Brand Hub terisi penuh, atau menggantinya dengan data perusahaan mereka sendiri.

> [!IMPORTANT]
> **Kompatibilitas Mode Development Tanpa Sesi (Commit `6a2155f`):**
> - Guard redirect ke `/onboarding` di `app/(app)/layout.tsx` **hanya aktif ketika sesi nyata ada** (`session !== null`) dan `onboardingCompletedAt === null`.
> - Bila `session === null` (preview development langsung ke `/dashboard` atau `/brand-hub/*`), fallback tetap berjalan aman dengan empty state jujur (tombol **Masuk**, **Daftar**, atau **Mode Tamu**).

---

## 3. Alur Pengguna & Arsitektur Sistem

```mermaid
flowchart TD
    Entry["Beranda / Login / Register"] --> AuthAction{"Aksi Masuk"}
    AuthAction -->|"POST /api/auth/register"| Reg["Buat User + Brand awal (onboardingCompletedAt = null)"]
    AuthAction -->|"POST /api/auth/guest"| Guest["Buat Sesi Tamu + Seed NusaLogistik (onboardingCompletedAt = null)"]
    AuthAction -->|"POST /api/auth/login"| Login{"Active Brand sudah onboarding?"}

    Reg --> Onb["Redirect ke /onboarding"]
    Guest --> Onb
    Login -->|"Belum (null)"| Onb
    Login -->|"Sudah terisi"| Dash["Redirect ke /dashboard (atau nextPath)"]

    Onb --> Wizard["Onboarding Wizard 4 Langkah (Notra UI Stepper + RHF + Zod)"]
    Wizard --> Submit["POST /api/onboarding"]
    Submit --> Tx["Transaksi Drizzle: Update brands + Upsert brand_facts v1 + Insert execution_traces"]
    Tx --> BrandHub["Redirect ke /brand-hub/profile?onboarded=1"]

    BrandHub --> Profile["/brand-hub/profile: Lihat & Edit Profil + Hapus UU PDP"]
    BrandHub --> Facts["/brand-hub/facts: CRUD brand_facts v+1 + Trigger Invalidasi on_hold"]
    BrandHub --> Consistency["/brand-hub/consistency: Audit Keselarasan + Paket Teks Siap Salin"]

    Dash -->|"Guard app/(app)/layout.tsx"| GuardCheck{"Session ada & onboardingCompletedAt == null?"}
    GuardCheck -->|"Ya"| Onb
    GuardCheck -->|"Tidak"| Workspace["Workspace BrandOps"]
```

---

## 4. Arah Desain UI (Antislop `DURING` & Modern Web Guidance)

- **Design Read:** *Reading this as: B2B company onboarding flow and Brand Hub source-of-truth workspace for small Indonesian B2B teams, in a calm utilitarian visual language continuing the BrandOps neutral `oklch` shell, dial `ENERGY 1 / RHYTHM 2 / MOTION 1`.*
- **Keputusan Visual (Antislop R-31):**
  - **Kanvas Onboarding Fokus vs Workspace Brand Hub (C-3, R-05):** `/onboarding` bebas sidebar agar pengguna fokus menyelesaikan 4 langkah; `/brand-hub/*` berjalan di `AppShell` dengan sub-tab konsisten (`Profil brand`, `FAQ & fakta`, `Cek konsistensi`).
  - **Tanpa Nested Boxes & Tanpa Metrik Fiktif (R-12, R-14, R-17, R-38):** Struktur memakai tipografi, whitespace, dan satu lapis kontainer fungsional; semua hitungan berasal langsung dari PostgreSQL.
  - **Warna, Tipografi & Ikon (R-01, R-04, R-06, R-29):** Palet netral `oklch` dari `app/globals.css`, aksen merah `--destructive` khusus error/krisis/hapus UU PDP, `Geist` + `Geist Mono`, ikon `@hugeicons/react`.
  - **Reflow Responsif (R-03):** Stepper `rail` (`sm+`) dan `segments` (`< 640px`), Brand Hub 2 kolom di desktop (`lg+`) melipat 1 kolom di mobile/tablet, tap target `>= 44px`, bebas horizontal overflow.
  - **Modern Web Guidance (`forms`, `validate-input-after-interaction`, `accessible-error-announcement`):** RHF `mode: "onTouched"` + `reValidateMode: "onChange"`, `<fieldset>` + `<legend>` untuk radio/checkbox, `<select>` untuk daftar panjang, manajemen fokus saat pindah langkah & gagal validasi, `aria-invalid` + `aria-describedby` sinkron, `aria-live="polite"`, `autocomplete` & `enterkeyhint`, serta font input `>= 16px` di mobile.
  - **Copywriting & UI States (R-02, R-15, R-16, R-26, R-27):** Bebas em dash, bebas buzzword AI generik, semua kontrol filter/pencarian/salin fungsional, serta loading/empty/error state lengkap.

---

## 5. Rencana Perubahan File

### Pemetaan Monorepo
- **Root Next.js + Drizzle ORM:** Seluruh perubahan Tahap 2A berada di root Next.js (`db/`, `lib/`, `app/`, `components/`).
- **Folder `/agent`:** Belum diubah pada Tahap 2A. Skema `brands`, `brand_facts`, `draft_fact_links`, `content_drafts`, `approval_requests`, dan `execution_traces` langsung kompatibel untuk dibaca `/agent` pada Tahap 2B.

---

### A. Skema Database & Migrasi (`db/`)

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[MODIFY]` | `db/schema/brands.ts` | Tambah kolom `industry`, `company_size`, `website_url`, `business_email`, `business_phone`, `location`, `target_audience`, `primary_channels` (jsonb), dan `onboarding_completed_at` (timestamp nullable) pada tabel `brands`. |
| `[NEW]` | `db/migrations/0001_*.sql` | Migrasi Drizzle SQL untuk kolom baru tabel `brands` (`bun run db:generate`). |
| `[MODIFY]` | `db/synthetic-seed.ts` | Lengkapi `NusaLogistik B2B` dengan seluruh field perusahaan baru + opsi `onboardingCompleted` (default `false` untuk tamu). |
| `[MODIFY]` | `db/seed.ts` | Set `onboardingCompleted: true` untuk akun demo lokal `demo@brandops.local`. |

---

### B. Validasi Zod, Helper Konsistensi & Session DAL (`lib/`)

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `lib/validations/onboarding.ts` | Skema Zod v4 tunggal (`onboardingStep1Schema`, `onboardingStep2Schema`, `onboardingStep3Schema`, `onboardingSchema`), konstanta industri/skala/kanal/kategori fakta/preset gaya bahasa, helper `slugifyFactKey`, dan `SYNTHETIC_ONBOARDING_PRESET`. |
| `[MODIFY]` | `lib/validations/brand.ts` | Tambah `brandProfileUpdateSchema`, `createBrandFactSchema`, dan `updateBrandFactSchema`. |
| `[NEW]` | `lib/brand-hub/consistency.ts` | Helper murni `evaluateBrandConsistency(brand, facts)` dan `buildChannelCopyTemplates(brand, facts)` untuk halaman Cek Konsistensi. |
| `[MODIFY]` | `lib/auth/types.ts` | Perluas `AccessibleBrand` dengan kolom perusahaan baru, `colors`, dan `onboardingCompletedAt`. |
| `[MODIFY]` | `lib/auth/session.ts` | Sertakan kolom baru pada `getAccessibleBrandsForSession` + helper `needsOnboarding(session)`. |

---

### C. API Route Handlers (`app/api/*`)

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `app/api/onboarding/route.ts` | `GET` (ambil brand aktif + fakta awal) dan `POST` (transaksi atomik update `brands` + `onboardingCompletedAt = NOW()` + upsert `brand_facts` + trace `complete_onboarding`). |
| `[NEW]` | `app/api/brands/[id]/route.ts` | `GET` (detail brand), `PATCH` (edit profil brand), `DELETE` (hapus penuh cascade UU PDP + perbarui `sessions.activeBrandId`). |
| `[NEW]` | `app/api/brands/[id]/facts/route.ts` | `GET` (daftar `brand_facts` + jumlah draf yang merujuk) dan `POST` (tambah fakta `v1`). |
| `[NEW]` | `app/api/brands/[id]/facts/[factId]/route.ts` | `PATCH` (transaksi atomik: `version + 1` + **Trigger Invalidasi Fakta** → `draft_fact_links` lama jadi `kedaluwarsa`, `content_drafts` terkait jadi `on_hold`, buat `approval_requests` + trace) dan `DELETE` (hapus fakta). |
| `[MODIFY]` | `app/api/auth/register/route.ts` | Kembalikan `requiresOnboarding: true` dengan `onboardingCompletedAt: null`. |
| `[MODIFY]` | `app/api/auth/login/route.ts` | Kembalikan `requiresOnboarding: !firstBrand?.onboardingCompletedAt`. |
| `[MODIFY]` | `app/api/auth/guest/route.ts` | Kembalikan `requiresOnboarding: true`. |

---

### D. Frontend UI: Onboarding & Brand Hub (`app/` & `components/`)

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `components/ui/textarea.tsx` | Komponen `Textarea` serasi dengan `components/ui/input.tsx`. |
| `[MODIFY]` | `components/notra-ui/stepper/constants/stepper.ts` | Lokalisasi `STEPPER_STATE_LABELS` ke Bahasa Indonesia. |
| `[NEW]` | `app/onboarding/page.tsx` | Halaman onboarding Server Component (`<Suspense>`). |
| `[NEW]` | `components/features/onboarding-wizard.tsx` | Wizard 4 langkah memakai Notra UI `Stepper` (`rail` desktop / `segments` mobile) + RHF + Zod, redirect ke `/brand-hub/profile?onboarded=1` setelah simpan. |
| `[NEW]` | `components/features/brand-hub-nav.tsx` | Header & sub-tab Brand Hub (`Profil brand`, `FAQ & fakta`, `Cek konsistensi`) + tombol ulangi onboarding. |
| `[NEW]` | `components/features/brand-hub-profile-view.tsx` | Tampilan & editor profil perusahaan (`/brand-hub/profile`) + hapus brand UU PDP (`AlertDialog`). |
| `[NEW]` | `components/features/brand-hub-facts-view.tsx` | Tampilan & CRUD fakta berversi (`/brand-hub/facts`), filter/pencarian nyata, serta feedback draf yang ditahan saat fakta diubah. |
| `[NEW]` | `components/features/brand-hub-consistency-view.tsx` | Audit keselarasan profil vs fakta + paket teks profil siap salin per kanal (`/brand-hub/consistency`). |
| `[MODIFY]` | `app/(app)/brand-hub/[section]/page.tsx` | Loader Server Component (`<Suspense>`) yang memuat data PostgreSQL nyata untuk `profile`, `facts`, dan `consistency`. |
| `[MODIFY]` | `app/(auth)/login/page.tsx`, `app/(auth)/register/page.tsx`, `components/features/guest-entry-button.tsx` | Redirect ke `/onboarding` saat `requiresOnboarding === true`. |
| `[MODIFY]` | `app/(app)/layout.tsx` | Guard redirect ke `/onboarding` bila `session !== null` dan `onboardingCompletedAt === null` (tetap pertahankan fallback saat `session === null`). |
| `[MODIFY]` | `app/(app)/dashboard/page.tsx` | Tampilkan metadata perusahaan hasil onboarding + tautan cepat ke Brand Hub (`/brand-hub/profile`). |

---

## 6. Rencana Verifikasi

### Automated Tests
1. Unit test baru `lib/__tests__/onboarding.test.ts` & `lib/__tests__/brand-hub.test.ts`:
   ```powershell
   bun run test
   ```
2. Lint & Production Build:
   ```powershell
   bun run lint
   bun run build
   ```
3. Migrasi Database:
   ```powershell
   bun run db:generate
   bun run db:push
   ```

### Manual Verification
1. **Register → Onboarding → Brand Hub:** Daftar akun baru → `/onboarding` → isi 4 langkah → simpan → langsung mendarat di `/brand-hub/profile?onboarded=1` menampilkan seluruh data perusahaan; cek `/brand-hub/facts` & `/brand-hub/consistency`.
2. **Mode Tamu → Trigger Invalidasi Fakta:** Masuk Mode Tamu → `/onboarding` → simpan → buka `/brand-hub/facts` → edit fakta harga `paket_kargo_reguler` → verifikasi versi naik ke `v2`, draf terkait menjadi `on_hold`, dan item masuk `approval_requests`.
3. **Edit Profil & Login Ulang:** Edit profil di `/brand-hub/profile`, cek sinkronisasi Brand Switcher sidebar; logout & login ulang → langsung ke `/dashboard`.
4. **Responsif, Keyboard & Console:** Verifikasi desktop (~1280px), tablet (~768px), mobile (~375px), navigasi keyboard penuh, dan console bebas error.
