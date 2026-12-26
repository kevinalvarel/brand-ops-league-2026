# Plan P0: Drawer Execution Trace Global

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo - Penutup Item Terakhir Fase 0 UI)  
> **Status Saat Ini:** Selesai (endpoint `GET /api/traces` + komponen drawer global di header `AppShell` memakai komponen shadcn Base UI).  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`)

---

## 1. Tujuan & Ruang Lingkup

Menyediakan **Drawer Execution Trace** global yang dapat dibuka dari header di seluruh halaman workspace untuk memeriksa kronologi pemanggilan tool dan aksi sistem (`execution_traces`) pada brand aktif:

- **Komponen shadcn Base UI:** menggunakan `Sheet` (`side="right"`), `Collapsible` (untuk payload JSON input/output per baris), `ScrollArea`, `Badge`, `Button`, `Input`, `Separator`, dan `Skeleton`.
- **Informasi Per Baris Trace:** `tool_name`, `run_id`, waktu eksekusi (`id-ID`), `latency_ms`, status persetujuan terkait (`approval_requests.status`: `Menunggu Persetujuan`, `Disetujui`, `Ditolak`) beserta tautan **Tinjau** ke `/approvals`.
- **Pencarian & Penyegaran Nyata:** filter pencarian berdasarkan `tool_name`, `run_id`, atau `approvalActionType`, serta tombol **Muat Ulang** (`GET /api/traces?limit=50`).
- **State Lengkap:** loading (`Skeleton`), error (beserta tombol **Coba Lagi**), empty (belum ada trace), dan filtered-empty (beserta tombol **Reset Pencarian**).

---

## 2. File yang Dibuat / Diubah

### Root Next.js (Selesai)

| Kategori | File | Peran |
| --- | --- | --- |
| API Route | `app/api/traces/route.ts` | `GET`: membaca hingga 100 baris terbaru `execution_traces` terisolasi per `brand_id`, di-join dengan `approval_requests` untuk `approvalStatus` dan `approvalActionType`. |
| Komponen UI | `components/ui/collapsible.tsx` | Wrapper shadcn Base UI (`@base-ui/react/collapsible`) untuk panel buka/tutup payload JSON. |
| Komponen Fitur | `components/features/execution-trace-drawer.tsx` | Drawer `Sheet` global dengan pencarian nyata, muat ulang, state loading/error/empty, dan payload JSON `Collapsible`. |
| Shell Header | `components/features/app-shell.tsx` | Memasang `ExecutionTraceDrawer` di header workspace di samping `CrisisControl`. |
| Helper & Tipe | `lib/validations/traces.ts` | `ExecutionTraceItem`, `parseTraceLimit`, `filterExecutionTraces`, `getTraceApprovalLabel`, `formatTraceJson`. |
| Unit Test | `lib/__tests__/traces.test.ts` | Pengujian clamping limit, filter trace, pemetaan label approval, dan format JSON. |

### `/agent`
- Tidak memerlukan perubahan; `/agent` pada Fase 2 langsung menulis baris ke tabel `execution_traces` yang sama agar otomatis tampil di drawer ini.

---

## 3. Dampak Skema Database & Validasi Zod

- Menggunakan tabel `execution_traces` dan `approval_requests` yang sudah ada di `db/schema/audit.ts` (tanpa migrasi baru).
- Isolasi data dijamin lewat filter `executionTraces.brandId === session.activeBrandId`.

---

## 4. Langkah Verifikasi

1. **Unit Test:**
   ```powershell
   bun run test
   ```
   Pastikan `lib/__tests__/traces.test.ts` lulus.
2. **ESLint & Build:**
   ```powershell
   bun run build
   ```
3. **Manual End-to-End (Browser):**
   - Buka halaman mana pun di workspace (`/dashboard`, `/studio`, `/inbox`, `/settings`) dan klik tombol **Execution Trace** di header.
   - Verifikasi drawer membuka dari kanan, menampilkan daftar trace brand aktif, dapat difilter lewat kolom pencarian, dan tombol **Lihat payload** membuka JSON `inputJson`/`outputJson`.
   - Uji tombol **Escape** untuk menutup drawer serta navigasi keyboard (`Tab`, `Enter`).

