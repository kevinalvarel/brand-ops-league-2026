# Plan P2: Redesign AppShell (Sidebar, Topbar, Layout) & Dashboard Utama Gaya Watermelon + Palet Cream Anthropic

> **Acuan Visual:** [demostack-dashboard](../../components/watermelon/demostack-dashboard/dashboard-layout.tsx) · **Acuan Produk:** [PRD.md](../PRD.md)  
> **Prioritas:** `P2` (Peningkatan UX & layouting Workspace Shell dan Dashboard Utama).  
> **Design Read:** B2B marketing operations workspace untuk tim pemasaran kecil Indonesia, mengadopsi arsitektur *framed canvas* lapang dari Watermelon (`rounded-2xl` outer frame, sidebar card terpisah, topbar sticky dengan `Cmd/Ctrl+K`, baris aksi `bg-secondary rounded-xl`, serta Light/Dark toggle) dengan palet **warm cream ala Anthropic** (`#FAF9F5` / `#FDFCF9` / `#F2EFE8` / `#141413` / `#E6E2D8`, mode gelap `#141413` / `#1C1B19` / `#262522` / `#F5F3EE`) dan aksen krisis `#B91C1C`, dial **ENERGY 2 / RHYTHM 2 / MOTION 1**.

---

## 1. Ruang Lingkup Perubahan

1. **Theme Provider & Scoped Shell Styles (`components/features/theme-provider.tsx`, `components/features/workspace-shell.css`):**
   - Mendukung mode Terang (Anthropic warm cream) dan Gelap (warm charcoal) tersimpan di `localStorage("brandops-theme")`.
   - Seluruh token warna di-scope ke `.brandops-shell` agar tidak memengaruhi halaman non-workspace, sekaligus memastikan kontras >= 4.5:1 di kedua mode.
2. **Workspace Sidebar & Topbar (`components/features/workspace-sidebar.tsx`, `components/features/workspace-topbar.tsx`):**
   - Sidebar berbasis `@/components/ui/sidebar` dengan kartu header `rounded-2xl`, logo BrandOps, `SidebarTrigger`, Brand Switcher dropdown (`PATCH /api/session/brand`), ringkasan kanal aktif (tanpa avatar fiktif), 4 grup navigasi dengan badge hitungan nyata, dan footer akun + Light/Dark toggle.
   - Topbar sticky `md:rounded-t-2xl` dengan ikon + judul halaman, **Quick Search (`Cmd/Ctrl+K`) nyata** dengan navigasi keyboard ke seluruh modul/aksi BrandOps, lonceng **Tindakan Menunggu** berbasis data nyata DB, `ExecutionTraceDrawer`, dan `CrisisControl`.
3. **AppShell & Layout (`components/features/app-shell.tsx`, `app/(app)/layout.tsx`):**
   - `app/(app)/layout.tsx` memuat hitungan ringan (`pendingApprovals`, `heldDrafts`, `unanswered`) untuk active brand dan mengirimkannya ke `AppShell`.
   - `AppShell` menyusun *framed canvas* (`md:p-1.5 md:pl-0`, header sticky, banner Krisis bila aktif, area scroll `border-x border-b md:rounded-b-2xl`).
4. **Dashboard Utama (`app/(app)/dashboard/page.tsx`, `components/features/daily-brief-card.tsx`, `components/features/dashboard-overview.tsx`):**
   - Header brand ringkas + 2 CTA utama (`Buat Kampanye`, `Buka Brand Hub`).
   - Strip 3 kartu aksi prioritas (`rounded-2xl border`) dengan data nyata DB.
   - Grid operasional asimetris 12 kolom (7 + 5): `DailyBriefCard` (baris `bg-secondary rounded-xl` interaktif) + `FunnelCard` di kiri, `ActivityCard` + `PipelineCard` di kanan.
   - Split bawah 2 kolom: Fakta Brand Hub (sumber kebenaran berversi) + Draf Terkini, Prospek Teratas & Jejak Eksekusi.

---

## 2. Dampak Database & Validasi Zod

- Tidak ada perubahan skema database maupun validasi Zod; seluruh data bersumber dari tabel Drizzle yang sudah ada.

---

## 3. Langkah Verifikasi

1. `bun run test` (seluruh suite Vitest lulus).
2. `npx eslint` pada seluruh file baru/diubah (0 error, 0 warning).
3. `bun run build` (kompilasi & type-check Next.js 16 lulus).
4. Pemeriksaan visual & interaktif di browser lokal (Desktop, Tablet, Mobile; Light & Dark mode; `Cmd/Ctrl+K`, Brand Switcher, Collapse Sidebar, Lonceng Tindakan Menunggu).

