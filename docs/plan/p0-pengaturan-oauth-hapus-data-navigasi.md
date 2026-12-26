# Plan P0: Pengaturan Terpusat (OAuth & Hapus Data UU PDP) & Navigasi Sidebar

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo - Keamanan Token, Kepatuhan UU PDP & UX Navigasi)  
> **Status Saat Ini:** UI dan core API Next.js selesai; alur redirect OAuth produksi (Client ID/Secret callback) menunggu konfigurasi kredensial provider.  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `proxy.ts`)

---

## 1. Tujuan & Ruang Lingkup

### A. Sentralisasi Pengaturan (`/settings`)
Menyatukan seluruh aksi sensitif tingkat brand/akun ke satu halaman khusus agar tidak tersebar di Dashboard, Publisher, maupun Brand Hub:

- **Ringkasan Sesi & Brand Aktif:** status akun terdaftar atau mode tamu sintetis beserta tautan **Ubah Profil Perusahaan** (`/onboarding?edit=1`).
- **Koneksi & Token OAuth (AES-256-GCM):**
  - Menampilkan langsung 4 integrasi OAuth utama meski belum memiliki token aktif di DB:
    1. **LinkedIn OAuth** (`linkedin`): `w_member_social, r_liteprofile`
    2. **Instagram Graph** (`instagram`): `instagram_basic, instagram_content_publish`
    3. **Google OAuth** (`google`): `openid, email, profile`
    4. **Meta OAuth (WhatsApp Business Platform resmi)** (`whatsapp`): `whatsapp_business_messaging, whatsapp_business_management`
  - Status nyata per provider: `Tersambung`, `Tersambung (Simulasi)`, `Dicabut`, atau `Belum Tersambung`.
  - Form **Sambungkan Token OAuth** (token kosong otomatis menjadi token simulasi berlabel `_demo` yang tetap dienkripsi AES-256-GCM di server) dan tombol **Cabut Token** langsung pada baris provider aktif.
  - Bagian **Riwayat & Token Lainnya** untuk token lama yang dicabut atau provider tambahan (`x`, `email`).
- **Menghapus Data (UU PDP):** dialog konfirmasi dengan pengetikan ulang nama brand sebelum memanggil `DELETE /api/brands/[id]` (menghapus kaskade seluruh data brand termasuk token OAuth dan trace).
- **Pembersihan Halaman Lain:** tombol **Cabut Token** / `OAuthVaultCard` dihapus dari Dashboard dan tab Kanal Terhubung Publisher; tombol **Hapus Data Brand** dihapus dari Brand Hub. Ketiganya hanya menyisakan tautan menuju `/settings`.

### B. Navigasi Sidebar Terkelompok & Switcher Akun
- Mengelompokkan 10 tautan datar ke dalam 4 bagian berlabel uppercase lembut (tanpa dropdown sub-menu bersarang) agar sesuai dengan alur kerja pengguna:
  - **Utama:** `Dashboard`, `Brand Hub`
  - **Konten & Publikasi:** `Kampanye`, `Content Studio`, `Persetujuan`, `Publisher`
  - **Prospek & Pesan:** `Lead Finder`, `Inbox`
  - **Observasi & Sistem:** `Analytics`, `Pengaturan`
- Account & Brand Switcher diletakkan di footer sidebar, digabung dengan pintasan **Pengaturan** dan tombol **Keluar**.
- Pemisah tipis (`SidebarSeparator`) muncul otomatis saat sidebar diciutkan ke mode ikon (`collapsible="icon"`), dengan penanda aktif tegas berbasis `[data-slot=sidebar-menu-button][data-active]` di mode terang/gelap serta target sentuh minimal `44px` di mobile.

### Di Luar Ruang Lingkup Saat Ini
- Redirect OAuth authorization code flow produksi (memerlukan Client ID, Client Secret, dan callback URL resmi dari LinkedIn, Meta, dan Google).

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| Route UI | `app/(app)/settings/page.tsx` | Halaman Pengaturan (Server Component dalam `<Suspense>`). |
| Komponen UI | `components/features/settings-workspace.tsx` | Ringkasan brand/sesi, `OAuthVaultCard`, dan kartu **Menghapus Data (UU PDP)** beserta `AlertDialog` konfirmasi. |
| Komponen UI | `components/features/oauth-vault-card.tsx` | Daftar 4 integrasi OAuth utama, form sambungkan token AES-256-GCM, aksi cabut token, dan bagian riwayat token lainnya. |
| Navigasi & Shell | `components/notra-ui/navigations/app-sidebar/constants/brandops-nav.tsx` | Definisi `BRANDOPS_NAV_SECTIONS` (4 kelompok) dan turunan `BRANDOPS_NAV_GROUPS`. |
| Navigasi & Shell | `components/features/app-shell.tsx` | Render sidebar terkelompok (`<nav aria-label="Navigasi utama">`), pemisah rail ikon, penanda aktif, serta switcher akun/brand + pintasan Pengaturan + Logout di footer. |
| Pembersihan UI | `app/(app)/dashboard/page.tsx` | Hapus `OAuthVaultCard`, ganti dengan tombol ke `/settings`. |
| Pembersihan UI | `components/features/publisher-workspace.tsx` | Hapus `OAuthVaultCard` dari tab `channels`, ganti dengan kartu informasi dan tautan ke `/settings`. |
| Pembersihan UI | `components/features/brand-hub-profile-view.tsx` | Hapus kartu & dialog **Penghapusan Data (UU PDP)**, ganti dengan kartu tautan ke `/settings`. |
| API Route | `app/api/oauth/tokens/route.ts` | `GET` metadata token (tanpa ciphertext), `POST` sambungkan & enkripsi token (`google` & scope WhatsApp resmi ditambahkan). |
| API Route | `app/api/oauth/tokens/[id]/revoke/route.ts` | `POST` cabut token dan hapus ciphertext di DB. |
| Validasi Zod | `lib/validations/brand.ts` | `OAUTH_PROVIDERS`, `OAUTH_PROVIDER_VALUES` (termasuk `google`), `connectOAuthTokenSchema`, `revokeOAuthTokenSchema`. |
| Proxy | `proxy.ts` | Menambahkan `"/settings/:path*"` ke `config.matcher`. |
| Unit Test | `lib/__tests__/validations.test.ts` | Pengujian validasi `connectOAuthTokenSchema` (termasuk provider `google` dan penolakan input tidak valid). |

### `/agent`
- Tidak memerlukan perubahan; `/agent` hanya membaca token yang telah terenkripsi/status `revoked_at` dari tabel `oauth_tokens`.

---

## 3. Dampak Skema Database & Validasi Zod

### Tabel Database Terkait (Sudah Tersedia di `db/schema/`)
- `oauth_tokens`: `brand_id`, `provider`, `account_label`, `encrypted_access_token`, `encrypted_refresh_token`, `scopes`, `expires_at`, `revoked_at`.
- `brands` & seluruh tabel anak dengan `ON DELETE CASCADE` untuk penghapusan UU PDP.
- `execution_traces`: mencatat `connect_oauth_token`, `revoke_oauth_token`, dan penghapusan brand.
- Tidak memerlukan migrasi tabel baru.

### Skema Zod (`lib/validations/brand.ts`)
- `connectOAuthTokenSchema`: `provider` (`linkedin | instagram | google | whatsapp | x | email`), `accountLabel` (2-100 karakter), `accessToken` (opsional, maks 500), `refreshToken` (opsional, maks 500).

---

## 4. Langkah Verifikasi

1. **Audit Referensi UI:**
   Pastikan `OAuthVaultCard`, `/oauth/tokens`, **Cabut Token**, dan `DELETE /api/brands/` hanya ada di `settings-workspace.tsx`, `oauth-vault-card.tsx`, dan route backend API.
2. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/validations.test.ts` lulus (42/42 tes keseluruhan).
3. **Lint & Build:**
   ```powershell
   bun run build
   ```
4. **Manual End-to-End (Browser):**
   - Periksa sidebar terkelompok di mode terbuka, mode ciut ikon, dan drawer mobile.
   - Buka `/settings`, pastikan 4 baris OAuth utama tampil (`LinkedIn OAuth`, `Instagram Graph`, `Google OAuth`, `Meta OAuth (WhatsApp Business Platform resmi)`).
   - Klik **Sambungkan** pada salah satu provider, simpan token simulasi, pastikan status berubah `Tersambung (Simulasi)`, lalu uji **Cabut Token**.
   - Uji dialog **Hapus Data** (UU PDP) pada brand uji untuk memastikan konfirmasi nama brand wajib cocok sebelum tombol aktif.

