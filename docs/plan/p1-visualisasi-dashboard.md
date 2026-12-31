# Plan P1: Visualisasi Dashboard

> **Acuan:** [PRD.md](../PRD.md) · [p1-fitur-lanjutan-prd.md](./p1-fitur-lanjutan-prd.md)  
> **Prioritas:** `P1` (setelah P0 stabil)  
> **Status:** selesai diimplementasikan dan diuji lokal.  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/(app)/dashboard`, `components/features`, `lib/dashboard`). `/scraper` tidak berubah.  
> **Di luar lingkup:** filter rentang tanggal, ekspor, grafik interaktif, pustaka grafik baru.

## 1. Tugas layar

Dashboard menjawab dua hal saat pengguna masuk: apa yang perlu dikerjakan hari ini, dan apakah konten mulai menghasilkan prospek dan transaksi. Dari sana pengguna pindah ke modul yang tepat.

## 2. Isi

| Bagian | Pertanyaan yang dijawab | Data |
| --- | --- | --- |
| Tanggal hari ini | Hari apa data ini dilihat | jam server, zona Asia/Jakarta |
| Pintasan modul | Ke mana pindah, dan berapa isi tiap modul | jumlah fakta, kampanye aktif, draf, persetujuan menunggu, konten terjadwal, prospek, percakapan, klik |
| Ringkasan hari ini | Apa yang menunggu tindakan | `getDailyBrief` |
| Klik sampai transaksi | Apakah konten menghasilkan prospek dan transaksi | `getAnalyticsData().summary`, angka sama dengan Analytics |
| Aktivitas harian 14 hari | Apakah pesan masuk, prospek baru, dan konten terbit bergerak | `messages`, `leads`, `publish_jobs`, dikelompokkan per hari WIB |
| Posisi draf dan prospek | Di tahap mana draf berada, berapa prospek hangat | status `content_drafts`, skor `leads` dengan ambang Lead Finder (75 dan 50) |

Visualisasi memakai HTML dan CSS di Server Component. Tidak ada pustaka grafik baru atau JavaScript untuk menggambar grafik di browser. Setiap grafik menampilkan angka; deret aktivitas juga memiliki tabel tersembunyi untuk pembaca layar.

Pintasan modul dibuat sebagai tautan ringkas agar tidak mendorong ringkasan tindakan ke bawah layar. Kartu Ringkasan Hari Ini dan Posisi Draf memakai ruang vertikal secara sadar: daftar tindakan berada di atas, catatan kuota dan bagian kedua pipeline menempel di bawah kartu.

## 3. File

- Baru: `lib/dashboard/overview.ts` (kueri aktivitas), `lib/dashboard/series.ts` (deret tanggal dan pengisian nilai), `components/features/dashboard-overview.tsx`.
- Diubah: `app/(app)/dashboard/page.tsx`, `components/features/daily-brief-card.tsx`, `lib/__tests__/p1-features.test.ts`.
- Plan: dokumen ini.

## 4. Database dan validasi

Tidak ada perubahan skema atau migrasi, hanya kueri baca. Tidak ada input pengguna baru, jadi tidak ada skema Zod baru.

Kueri aktivitas memakai `now()` untuk batas 15 hari dan mengelompokkan timestamp PostgreSQL ke tanggal WIB. Tanggal hari ini dibaca setelah `io()` agar sesuai dengan Cache Components Next.js.

## 5. Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `vitest run` | 102 lulus, termasuk tes deret tanggal yang melewati pergantian tahun |
| `tsc --noEmit` | lolos |
| `eslint` pada semua file TypeScript yang berubah sejak P0 | 0 temuan |
| `next build` | lolos |
| Pindaian baris tambahan sejak commit P0 | 4.597 baris diperiksa, 0 em dash atau mojibake |
| Dashboard browser pada 1280, 1024, 768, 375 px | overflow 0 px, kontras di bawah AA 0, tidak ada console error |
| Kontrol sentuh dashboard | 9 pintasan, tinggi minimum 44 px pada semua lebar |
| Keyboard | Tab mencapai pintasan Persetujuan dengan focus ring; Enter membuka `/approvals` |
| Pintasan funnel | Tombol membuka `/analytics` |
| Keadaan kosong | Setelah `leads` dan `content_drafts` dikosongkan di PGlite, pesan kosong aktivitas, draf, prospek, dan funnel tampil; seed kemudian dipulihkan |

Database Neon tidak disentuh. Server Next.js dan database PGlite sementara sudah dihentikan setelah verifikasi.

## 6. Delivery Gate antislop

Mode: selama pengerjaan. Tidak ada `DESIGN.md`, jadi ini diperlakukan sebagai **draf tanpa arahan desain**, dengan dial ENERGY 1 / RHYTHM 1 / MOTION 1. Design Read: aplikasi kerja B2B untuk pemilik dan tim pemasaran, mengikuti komponen yang sudah ada.

| Aturan | Hasil | Bukti |
| --- | --- | --- |
| R-02 | PASS | Pindaian 4.597 baris tambahan: 0 em dash atau karakter pengganti. |
| R-03 | PASS | Empat lebar diuji tanpa overflow; pintasan minimal 44 px; grid turun menjadi satu kolom di ponsel. |
| R-17, R-18, R-36, R-38 | PASS | Semua angka berasal dari PostgreSQL dan pembatas kuota. Tidak ada delta, testimoni, atau statistik buatan. |
| R-24, R-26 | PASS | Semua pintasan adalah tautan nyata; tombol funnel membuka Analytics; keyboard Enter membuka Persetujuan. |
| R-25 | PASS | Pemeriksaan kontras dashboard pada empat lebar menghasilkan 0 temuan di bawah AA. |
| R-27 | PASS | Ringkasan, aktivitas, funnel, draf, dan prospek memiliki keadaan kosong yang menjelaskan penyebab atau langkah berikutnya. |
| R-32 | PASS | Pintasan dapat dicapai dengan Tab, focus ring terlihat, dan Enter melakukan navigasi. |
| R-35 | PASS | Build, unit test, lint, screenshots, checks keyboard, overflow, kontras, dan keadaan kosong dijalankan. |
| R-37 | PASS | Draf tanpa arahan desain, dial 1 / 1 / 1 dinyatakan dan dipertahankan. |
| R-39 | PASS | Tautan memiliki nama, target native, state hover/focus, dan target sentuh minimum. Tabel aktivitas tersedia untuk pembaca layar. |
| R-40 | PASS | Tidak ada media baru. Grafik CSS tidak memakai aset atau script pihak ketiga. |
| R-01, R-04, R-06, R-07, R-08, R-09, R-10, R-12, R-13, R-14, R-19, R-22 | PASS | Tidak ada gradien, ilustrasi, animasi, ikon baru, glow, pola latar, atau badge dekoratif. Grafik dipakai untuk menjawab pertanyaan funnel dan aktivitas, bukan sebagai hiasan. |
| C-1 sampai C-5 | PASS | Komposisi mengutamakan tindakan dan pipeline nyata; tidak ada data sintetis baru; ruang kosong kartu dipakai untuk memisahkan hierarki informasi. |
| Checklist UI dan layoutmobile | PASS | Palet memakai token yang ada, chip turun dengan wrap, panel menumpuk di ponsel, dan keadaan kosong diuji. |

Risiko yang belum diuji: performa dashboard pada tabel data besar dan render data produksi Neon. Kueri memakai agregasi harian dan tiga tabel aktivitas; indeks produksi perlu dipantau bila volume meningkat.
