# Rencana Implementasi: Autentikasi (Login & Register), Bcrypt, dan Middleware (`proxy.ts`)

## Ringkasan Kondisi Saat Ini

Hasil audit kode autentikasi BrandOps menunjukkan bahwa alur dasar Login, Register, Logout, Sesi PostgreSQL (`HttpOnly` cookie), dan Middleware Next.js 16 (`proxy.ts`) sudah tersedia, namun terdapat beberapa celah penting terhadap kebutuhan yang diminta:

1. **Enkripsi Password Masih Memakai `scrypt`, Bukan `bcrypt`**:
   - `lib/auth/password.ts` sebelumnya menggunakan `node:crypto` `scrypt` (`scrypt:<salt>:<hex>`).
   - Akun demo (`demo@brandops.local`) di Neon PostgreSQL juga tersimpan dengan hash `scrypt:`.
2. **Middleware Next.js 16 (`proxy.ts`) dan Redirect User Terautentikasi**:
   - Di Next.js 16.5.3, konvensi resmi pengganti `middleware.ts` adalah **`proxy.ts`** dengan `export function proxy(request: NextRequest)`.
   - `proxy.ts` memproteksi halaman workspace dan onboarding jika cookie `brandops_session` kosong, namun perlu helper sanitasi `next` redirect yang aman serta guard Server Component di `app/(auth)/layout.tsx` untuk user yang sudah login tanpa risiko *infinite redirect loop* ketika cookie sudah kedaluwarsa.
3. **Batas 72 Byte pada Bcrypt & Konfirmasi Password Register**:
   - `lib/validations/auth.ts` sebelumnya mengizinkan password hingga 128 karakter, padahal algoritma bcrypt memotong input pada 72 byte.
   - Form register di `app/(auth)/register/page.tsx` belum memiliki field konfirmasi password untuk mencegah salah ketik saat registrasi.

---

## Ruang Lingkup Perubahan

Semua perubahan berada di root **Next.js** (tidak ada perubahan di `/scraper`). Tidak ada perubahan skema tabel database karena kolom `users.password_hash` bertipe `text` yang sudah kompatibel menyimpan hash bcrypt (60 karakter).

### 1. Enkripsi Password dengan Bcrypt (`bcryptjs`)
- **`package.json`**: Menambahkan `bcryptjs` dan `@types/bcryptjs` via Bun.
- **`lib/auth/password.ts`**:
  - `hashPassword(password)`: menggunakan `bcrypt.hash(password, 12)` (cost factor 12).
  - `verifyPassword(password, storedHash)`: memverifikasi hash bcrypt (`$2a$`, `$2b$`, `$2y$`) sekaligus fallback verifikasi untuk hash lama `scrypt:` agar akun existing tidak terkunci saat transisi.
  - `needsPasswordRehash(storedHash)`: mengembalikan `true` jika hash bukan bcrypt atau cost factor lebih rendah dari `12`.
- **`app/api/auth/login/route.ts`**:
  - Setelah `verifyPassword()` sukses, mengecek `needsPasswordRehash(user.passwordHash)`. Jika `true`, otomatis rehash password ke bcrypt dan update `users.passwordHash` secara transparan.

### 2. Penguatan Middleware (`proxy.ts`) & Anti-Redirect-Loop Guard
- **`lib/auth/redirect.ts`** *(baru)*:
  - Helper `resolveSafeNextPath(rawNext, fallback)` untuk memvalidasi target redirect internal (hanya single leading slash, menolak `//`, protokol eksternal, maupun loop ke `/login` / `/register`).
- **`proxy.ts`**:
  - Memproteksi semua route privat (`/onboarding`, `/dashboard`, `/brand-hub`, `/campaigns`, `/studio`, `/approvals`, `/publisher`, `/leads`, `/inbox`, `/analytics`, `/settings`) dengan pengecekan cookie sesi optimistik (`SESSION_COOKIE_NAME`) dan meneruskan path tujuan ke `?next=...`.
  - Mengekspor konstanta `PROTECTED_MATCHERS` untuk verifikasi unit test.
- **`app/(auth)/layout.tsx`**:
  - Menambahkan Server Component guard (`<Suspense>`) menggunakan `getCurrentSession()`. Jika sesi DB valid ditemukan, langsung redirect ke `/onboarding` (bila `needsOnboarding(session)`) atau `/dashboard`. Pendekatan ini mencegah *redirect loop* saat cookie di browser kedaluwarsa di DB.

### 3. Validasi Zod & Form Login / Register
- **`lib/validations/auth.ts`**:
  - Menyesuaikan batas maksimal password ke `72` karakter sesuai batas algoritma bcrypt pada `registerSchema` dan `loginSchema`.
  - Menambahkan `registerFormSchema` (client-side) dengan validasi `confirmPassword` cocok dengan `password`.
- **`app/(auth)/register/page.tsx`**:
  - Menambahkan input Konfirmasi Password memakai `PasswordInput` serta `registerFormSchema`.
- **`app/(auth)/login/page.tsx`** & **`components/features/auth-form-parts.tsx`**:
  - Menggunakan `resolveSafeNextPath()` secara terpusat untuk sanitasi query `?next=...`.

### 4. Pengujian & Verifikasi
- **`lib/__tests__/password.test.ts`**: Uji format hash bcrypt (`^\$2[aby]\$12\$`), kecocokan password, penolakan password salah/malformed, kompatibilitas legacy `scrypt:`, dan `needsPasswordRehash()`.
- **`lib/__tests__/proxy.test.ts`** *(baru)*: Uji `proxy()` redirect saat cookie kosong, pass-through saat cookie tersedia, serta uji `resolveSafeNextPath()` terhadap open redirect.
- Verifikasi akhir: `bun run test`, `npx eslint` pada file tersentuh, `bun run build`, dan `bun run db:seed:reset` untuk memperbarui hash akun demo ke bcrypt.

