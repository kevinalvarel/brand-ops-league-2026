# Plan P2: Perbaikan UX, Layout, dan Bahasa Awam Dashboard BrandOps

> **Acuan Produk:** [PRD.md](../PRD.md) · **Acuan Desain Sebelumnya:** [p2-redesign-dashboard-watermelon.md](./p2-redesign-dashboard-watermelon.md), [p2-penyederhanaan-bahasa-dashboard.md](./p2-penyederhanaan-bahasa-dashboard.md)  
> **Prioritas:** `P2` (Peningkatan kejelasan bahasa awam, pengurangan kalimat duplikat, dan penataan ulang tata letak Dashboard).

---

## 1. Ruang Lingkup Perubahan

Pembaruan berfokus pada penyederhanaan bahasa antarmuka untuk pengguna non-teknis, penghapusan kalimat bermakna ganda di dalam maupun antar-kartu, serta penataan ulang hierarki visual Dashboard menjadi tiga zona yang fokus dan responsif (semua berjalan di root Next.js, tanpa perubahan `/scraper`).

### File yang Diubah
1. **`app/(app)/dashboard/page.tsx`**:
   - Mengganti istilah teknis pada header (`Otomatis Jalan` / `Otomatis Dijeda`, tombol `Buat Promosi` dan `Atur Data Bisnis`).
   - Mengganti 3 kartu panjang `priorityActions` (yang isinya tumpang tindih dengan kartu `Tindakan hari ini`) menjadi 4 kartu ringkasan angka cepat (`Perlu Persetujuan`, `Draf Konten`, `Pesan Belum Dibalas`, `Calon Klien`) dengan 1 label dan 1 angka utama.
   - Menata Zona 3 menjadi grid 3 kolom seimbang (`Draf konten terbaru`, `Calon klien paling cocok` dengan label `X% cocok`, dan `Data resmi bisnis` maks. 4 item + tautan `Lihat semua` tanpa subjudul redundan dan tanpa badge versi teknis).
   - Menghapus daftar duplikat `Riwayat kerja terbaru` di bagian bawah karena sudah tersedia lengkap melalui tombol `Riwayat Kerja` di topbar.
2. **`components/features/daily-brief-card.tsx`**:
   - Mengubah judul menjadi `Perlu ditangani hari ini`, menghapus subjudul redundan saat ada tindakan menunggu, dan menambahkan tombol aksi lanjut saat seluruh antrean sudah beres.
   - Menyederhanakan teks baris (`Calon klien potensial belum dihubungi`, `Batas balas WhatsApp hari ini` / `Segera balas sebelum lewat 24 jam`).
3. **`components/features/dashboard-overview.tsx`**:
   - Menghapus ekspor `ModuleShortcuts` yang tidak dipakai.
   - `FunnelCard`: judul `Hasil promosi ke penjualan`, hapus subjudul redundan, perjelas 4 tahap (`Klik tautan`, `Calon klien masuk`, `Penawaran berjalan`, `Penjualan berhasil`), dan ubah footer ke `Total nilai penawaran & penjualan:`.
   - `ActivityCard`: hapus subjudul rentang tanggal yang duplikat dengan sumbu bawah grafik, ubah `Prospek baru` ke `Calon klien baru`, dan ringkas label jumlah (`12 (tertinggi 4/hari)`).
   - `PipelineCard`: judul `Status konten & calon klien`, hapus subjudul redundan, dan ganti kategori skor calon klien ke `Sangat cocok`, `Cukup cocok`, `Kurang cocok`.
4. **`components/features/app-shell.tsx`, `components/features/workspace-topbar.tsx`, `components/features/workspace-sidebar.tsx`**:
   - Menyelaraskan banner `Jeda Darurat` (mengganti istilah `Tombol Krisis` dan `outreach`).
   - Mengganti `Cari modul atau aksi...` menjadi `Cari menu atau fitur...`, `Kanal aktif` menjadi `Platform aktif`, `Otomatisasi aktif/ditahan` menjadi `Otomatis jalan/dijeda`, dan `Mode Terang (Cream)` menjadi `Mode Terang`.

---

## 2. Dampak Skema Database & Validasi Zod

- **Tidak ada perubahan** pada skema database Drizzle (`db/schema/*`) maupun skema validasi Zod (`lib/validations/*`).

---

## 3. Langkah Verifikasi

1. `bun run test` (seluruh suite Vitest lulus).
2. `npx eslint` pada seluruh file yang diubah (0 error).
3. `bun run build` (kompilasi produksi Next.js lulus).
4. Pemeriksaan visual dan interaktif langsung pada `/dashboard` di browser lokal (desktop dan mobile, mode terang dan mode gelap).

