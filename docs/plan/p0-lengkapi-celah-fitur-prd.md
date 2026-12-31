# Plan P0: Menutup Celah Fitur P0 terhadap PRD

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P0` (Wajib Demo)  
> **Status:** selesai diimplementasikan dan diuji lokal.  
> **Ruang Lingkup Monorepo:** Root Next.js (`app/`, `components/`, `lib/`, `db/`). `/scraper` tidak berubah.  
> **Di luar lingkup:** fitur P1, deploy, video, poster, proposal.

## 1. Celah yang ditutup

| Area | Perubahan |
| --- | --- |
| Cek Klaim | Cek ulang saat caption diubah atau disunting di panel persetujuan; perbaikan harga lama diusulkan otomatis dan diverifikasi; hapus fakta menahan draf; klaim balasan dan outreach diperiksa sebelum kirim. |
| Persetujuan | `publish_post` wajib `approval_status = approved`; draf kampanye hanya dari rencana yang disetujui. |
| Publisher | Penjadwal (cron, pewaktu lokal, pemicu dari halaman), klaim job sebelum kirim agar tidak ganda, unggah gambar ke LinkedIn, pratinjau per kanal, label nyata atau simulasi. |
| Content Studio | Pembuatan gambar berjalan di latar belakang (`after()`) dengan status. |
| Pesan | Email (Resend) dan WhatsApp (Cloud API) memakai kredensial per brand; tanpa kredensial atau pada mode tamu berstatus `simulated`; webhook format resmi Meta; opt-out lewat kata kunci; persetujuan aturan balas otomatis; template di luar jendela 24 jam. |
| Atribusi | `/r/[code]` membuka `/kontak/[code]`; formulir dan pesan berisi `ref:` menautkan prospek ke konten. |
| Brand Hub | Logo, profil tiap kanal beserta perbedaannya, tambah brand (maks. 5). |
| Kampanye & Analytics | Tautan ke Lead Finder dengan kriteria prospek terisi; data contoh diberi label. |

Perbaikan bug yang ditemukan saat uji browser:

- Langkah "Tinjau & Simpan" onboarding terlewat: klik "Lanjut" terakhir langsung mengirim formulir (3 dari 3 percobaan).
- Onboarding menyalin fakta yang sama dengan kunci baru, sehingga salinan lama tidak ikut berubah.

## 2. Skema database (migrasi `0002`)

| Tabel | Kolom |
| --- | --- |
| `brands` | `auto_reply_approved_at`, `channel_profiles` (jsonb) |
| `draft_fact_links` | `fact_id` boleh `NULL` (klaim tanpa sumber atau disahkan), FK `ON DELETE SET NULL` |
| `messages` | `subject`, `template_name`, `delivery_status`, `delivery_error`, `external_id` |
| `oauth_tokens` | `external_id` (Phone Number ID WhatsApp atau alamat pengirim email) |

Zod: keputusan persetujuan, inbox, dan outreach menerima `endorseClaims` dan `templateName`; profil brand menerima `logoUrl`; onboarding menerima `approveAutoReply`.

## 3. Modul baru

- `lib/claims/`, `lib/messaging/`, `lib/attribution.ts`, `lib/publisher/scheduler.ts`, `instrumentation.ts`.
- `app/kontak/[code]`, `app/api/{public/inquiry,cron/tick,publish/run-due,channels/messaging,messages/[id]/retry,brands}`, `app/api/brands/[id]/{auto-reply,channel-profiles}`.

## 4. Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `vitest run` | 88 lulus |
| `tsc --noEmit`, `next build` | lolos |
| `eslint` pada file yang berubah | 0 temuan (3 error lama tetap ada di `use-scroll-more`, `use-sidebar-settled`, `use-mobile`) |
| Migrasi `0000`-`0001` lalu `0002`, dan `drizzle-kit push` pada database lama | data lama utuh (PostgreSQL lokal PGlite) |
| Skenario browser mode tamu | 16 langkah lulus |
| Skenario browser akun terdaftar | 15 langkah lulus |
| Cek klaim dengan Gemini sungguhan | 5 contoh sesuai harapan |

Belum diuji: pengiriman ke WhatsApp, Resend, dan LinkedIn sungguhan (diganti tiruan di proses lokal), gambar dari model Gemini (diuji dengan cadangan), alur OAuth produksi, deploy Vercel, dan `scripts/benchmark-prd.ts`.

## 5. Delivery Gate antislop (mode: selama pengerjaan)

Tidak ada `DESIGN.md`. UI mengikuti komponen yang sudah ada dan diperlakukan sebagai **draf tanpa arahan desain**, dial ENERGY 1 / RHYTHM 1 / MOTION 1.

### Hard Gate

| Aturan | Hasil | Bukti |
| --- | --- | --- |
| R-02 | PASS | Pindaian baris tambahan dan file baru: 0 em dash. |
| R-03 | PASS | Tanpa overflow pada 375, 768, 1024 px; kontrol `/kontak` minimal 44 px; kontrol baru lain memakai `min-h-11`. |
| R-17, R-18, R-36, R-38 | PASS | Tidak ada statistik, testimoni, atau klaim karangan; data contoh diberi label. |
| R-23 | PASS | Tidak ada logo atau avatar dibuat; placeholder tidak menyerupai data asli. |
| R-24 | PASS | Menu "Tambah brand" diklik dan sampai di `/settings#tambah-brand`. |
| R-25 | PASS | Pemeriksaan kontras 10 halaman dan `/kontak`: tidak ada di bawah batas; warna `destructive` dan badge jumlah fakta digelapkan. |
| R-26 | PASS | Kontrol baru diklik di skenario browser. Tidak diklik: input nama template, tombol "Tutup" profil kanal, tautan `wa.me` dan `mailto`. |
| R-27 | PASS | Kanal pesan (memuat, gagal), formulir kontak (mengirim, terkirim, gagal), pratinjau tanpa gambar, pesan gagal dengan kirim ulang. |
| R-28, R-34 | N/A | Tidak ada FAQ atau pengalih tema. |
| R-32 | PASS | `/kontak` diisi dan dikirim dengan keyboard, cincin fokus terlihat. Halaman lain memakai elemen native dan tidak diuji satu per satu. |
| R-33 | PASS | Semua fitur ada di source. Catatan: sebagian edit diterapkan dengan skrip ganti-teks sekali pakai di folder temp; tidak ada yang tersisa di repo atau berjalan saat runtime. |
| R-35 | PASS | Build dan dua skenario browser (31 langkah). |
| R-37 | PASS | Diberi label draf tanpa arahan desain (lihat di atas). |
| R-39 | PASS | Label pada semua field, `alt` pada gambar, `cursor: pointer` di base layer; `/kontak` punya `lang`, judul, `main`, satu `h1`. |
| R-40 | PASS | `<img>` baru punya `width` dan `height`. Performa tidak diukur. |

### Purpose-Gate

| Aturan | Hasil | Bukti |
| --- | --- | --- |
| R-01, R-07, R-10, R-12, R-13, R-22 | PASS | Tidak ada gradien, pola latar, blur, bayangan, glow, atau ilustrasi baru. |
| R-04 | PASS | Satu ikon baru, tanda tambah untuk "Tambah brand". |
| R-06, R-08, R-19 | PASS | Tidak ada font, panah hias, atau animasi baru. |
| R-09 | PASS | Badge hanya menandai status nyata (Simulasi, Disetujui, Tersambung). |
| R-14 | PASS | Kartu baru mengikuti pola kartu Pengaturan dan Brand Hub. |

### Liveliness

| Butir | Hasil | Bukti |
| --- | --- | --- |
| Dial dinyatakan dan diikuti | PASS | 1 / 1 / 1. |
| Fokus tiap layar, ruang kosong, satu aksen | PASS | Tombol primer yang sudah ada; `/kontak` berfokus pada "Kirim pesan". |
| Motif identitas | PASS | Tautan berkode ditulis dengan huruf mono. |
| Design Read sebelum membangun | PASS | Dinyatakan sebelum edit workspace; `/kontak` ditulis sesaat sebelumnya. |

### Craftsmanship

| Butir | Hasil | Bukti |
| --- | --- | --- |
| C-1 sampai C-5 | PASS | Tiap elemen baru menutup satu butir PRD; keadaan kosong, memuat, dan gagal ditangani. |
| R-05, R-11, R-20, R-21, R-29, R-30, R-31 | PASS | Tata letak, radius, dan palet memakai sistem yang sudah ada. |
| R-15, R-16 | PASS | Tombol menyebut aksinya; tanpa kata promosi. |
| Komentar kode | PASS | Komentar menjelaskan alasan atau batasan, ringkas. |
