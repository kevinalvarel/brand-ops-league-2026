# Plan P2: Bahasa Awam & Design System Onboarding + Migrasi Total ke shadcn Select

> **Acuan Visual:** [p2-redesign-dashboard-watermelon.md](./p2-redesign-dashboard-watermelon.md) · **Acuan Produk:** [PRD.md](../PRD.md)  
> **Prioritas:** `P2` (Peningkatan UX, konsistensi design system, dan penyeragaman komponen Select).  
> **Design Read:** Multi-step B2B onboarding wizard untuk pemilik dan pengelola pemasaran bisnis kecil Indonesia, mengadopsi arsitektur *framed canvas* Watermelon dan palet **Anthropic Warm Cream / Warm Charcoal** (`.brandops-shell`), dial **ENERGY 2 / RHYTHM 2 / MOTION 1**.

---

## 1. Ruang Lingkup Perubahan

1. **Komponen `Select` shadcn (Base UI) & Token Portal Shell**
   - [components/ui/select.tsx](../../components/ui/select.tsx) (`[NEW]`): Implementasi shadcn `Select` berbasis `@base-ui/react/select` sesuai preset `base-nova` di `components.json`.
   - [components/features/workspace-shell.css](../../components/features/workspace-shell.css): Menambahkan selector portal `[data-slot="select-content"]` di blok mode Terang dan Gelap agar dropdown mewarisi palet Warm Cream / Warm Charcoal.
2. **Penyederhanaan Bahasa Awam & Redesign Halaman Onboarding**
   - [app/onboarding/page.tsx](../../app/onboarding/page.tsx): Penyelarasan skeleton fallback dan teks empty state (`Belum Ada Profil Bisnis`).
   - [components/features/onboarding-wizard.tsx](../../components/features/onboarding-wizard.tsx): Membungkus halaman dengan `ThemeProvider` dan `.brandops-shell`, *framed canvas* `md:rounded-2xl`, toggle Terang/Gelap di header, pemilih warna interaktif `<input type="color">`, penggantian seluruh jargon teknis (*anti-SSRF*, *robots.txt*, `/scraper`, *ICP*, *SLA*, *data sintetis*, *Brand Hub*, *Lead Finder*, *Inbox Agent*, `snake_case`) ke bahasa awam, serta migrasi 2 `<select>` ke shadcn `Select`.
   - [lib/validations/onboarding.ts](../../lib/validations/onboarding.ts): Penyederhanaan pesan validasi dan deskripsi kanal (`outreach B2B` menjadi `pesan perkenalan`) tanpa mengubah skema API/DB.
3. **Migrasi Seluruh `<select>` Native di Modul Dashboard (19 elemen di 10 file)**
   - `components/features/analytics-workspace.tsx` (3 select)
   - `components/features/approvals-workspace.tsx` (1 select)
   - `components/features/brand-hub-facts-view.tsx` (3 select)
   - `components/features/brand-hub-profile-view.tsx` (1 select)
   - `components/features/campaigns-workspace.tsx` (1 select)
   - `components/features/inbox-workspace.tsx` (2 select)
   - `components/features/leads-workspace.tsx` (2 select)
   - `components/features/oauth-vault-card.tsx` (1 select)
   - `components/features/studio-workspace.tsx` (4 select)
   - `components/features/video-panel.tsx` (1 select)

---

## 2. Dampak Database & Validasi Zod

- **Database:** Tidak ada perubahan skema tabel maupun migrasi Drizzle.
- **Validasi Zod:** Kontrak payload `OnboardingInput` dan skema modul lain tetap 100% kompatibel; hanya memperhalus teks pesan validasi untuk pengguna awam.

---

## 3. Langkah Verifikasi

1. Pemeriksaan grep memastikan tidak ada lagi `<select` atau `<option` native di `app/` maupun `components/`.
2. `npm run test` (Vitest).
3. `npx eslint` pada file yang dibuat/diubah.
4. `npm run build` (TypeScript + Next.js 16 production build).
5. Verifikasi interaktif & visual `/onboarding` serta dropdown `Select` di Dashboard pada mode Terang/Gelap dan Desktop/Mobile.

