# Plan P1: Fitur Lanjutan PRD

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [p0-lengkapi-celah-fitur-prd.md](./p0-lengkapi-celah-fitur-prd.md)  
> **Prioritas:** `P1` (setelah P0 stabil)  
> **Status:** selesai diimplementasikan dan diuji lokal dengan penyedia eksternal tiruan.  
> **Ruang Lingkup Monorepo:** Root Next.js. `/scraper` tidak berubah.  
> **Di luar lingkup:** kolom "Setelah lomba", deploy, video demo, poster, proposal.

## 1. Fitur

| Fitur PRD | Rancangan | Letak |
| --- | --- | --- |
| Ringkasan Harian (`daily_brief`) | Persetujuan dan draf yang menunggu, pesan belum dijawab, prospek hangat yang belum dihubungi, follow-up dalam 24 jam, sisa kuota. Hanya membaca data, tanpa panggilan model. | Dashboard |
| Uji Sebelum Terbit (`review_draft`) | Gaya bahasa, klaim berisiko, format kanal, dan keberatan pembeli. Pemeriksaan aturan tetap jalan tanpa model. Pengguna memilih saran yang diterapkan ke editor. | Content Studio |
| Agen Belajar dari Koreksi (`propose_brand_rule`) | Suntingan dan penolakan beralasan dicatat. Agen mengusulkan aturan; aturan aktif setelah disetujui, lalu masuk ke prompt perencana kampanye, variasi caption, Inbox, outreach, uji draf, dan ide konten. | Brand Hub > Aturan tulisan |
| Visualisasi Dashboard | Deret pintasan modul, funnel klik sampai transaksi, grafik aktivitas 14 hari, dan posisi draf dan prospek. Tanpa pustaka grafik baru. | Dashboard |
| Follow-up terjadwal | Ditulis dan dijadwalkan pengguna, dan itu persetujuannya. Dikirim pewaktu lokal, `/api/cron/tick`, atau saat Inbox dibuka. Batal saat pelanggan membalas atau opt-out, ditahan Tombol Krisis, lewat cek klaim dan aturan jendela 24 jam WhatsApp. | Inbox |
| Saran konten berikutnya | Tiga ide dari performa tautan atribusi dan fakta Brand Hub, bisa langsung jadi draf. | Analytics > Saran Revisi |
| Pencarian lead lebih luas | Gemini dengan Google Search, keluaran teks `URL \| Nama \| alasan` karena mode JSON mematikan grounding. Direktori, media sosial, alamat IP, dan prospek lama dibuang. Saran pencarian Google dan sumber ditampilkan. Hasil terpilih tetap lewat Safe Scraper. | Lead Finder > Ekstrak Situs |
| Video pendek | Gemini Omni lewat Interactions API, 8 detik 720p, bila `GEMINI_VIDEO_MODEL` diisi, khusus akun terdaftar, `VIDEO_DAILY_LIMIT` per brand per hari. Berkas diproksi server agar API key tidak sampai ke browser. Selain itu storyboard tiga adegan. | Content Studio |
| Kanal tambahan | X lewat OAuth 2.0 PKCE (S256), teks dan tautan atribusi, batas 280 karakter, token diperbarui sebelum kedaluwarsa. | Pengaturan, Publisher |
| Pembaruan profil lewat API | Profil bisnis WhatsApp Cloud API disusun dari Brand Hub, dibandingkan dengan isi saat ini, dan dikirim setelah konfirmasi. Ditahan Tombol Krisis. | Brand Hub > Cek konsistensi |

## 2. Skema database dan validasi

Migrasi `0003` bersifat aditif: tidak ada kolom lama yang diubah atau dihapus.

| Tabel | Perubahan |
| --- | --- |
| `follow_ups` | baru: isi, waktu kirim, template, status, catatan, pesan terkirim |
| `brand_rules` | baru: teks aturan, kutipan dasar, status `proposed`, `active`, atau `dismissed` |
| `content_drafts` | `video_job` (jsonb) |

Koreksi pengguna disimpan di `execution_traces` dengan `tool_name = user_correction`, tanpa tabel baru.

Zod: `draftReviewSchema` dan `videoRequestSchema` (konten), `discoverLeadsSchema` (lead), aksi Inbox `schedule_follow_up` dan `cancel_follow_up` dengan `sendAt` dan `followUpId`, keputusan aturan (`ruleId`, `status`). Keluaran model untuk saran uji draf, usulan aturan, dan ide konten divalidasi Zod sebelum dipakai.

## 3. Env baru (semua opsional)

`GEMINI_VIDEO_MODEL`, `VIDEO_DAILY_LIMIT`, `X_CLIENT_ID`, `X_CLIENT_SECRET`. Tanpa env ini fitur tetap jalan dalam mode berlabel: storyboard untuk video, simulasi untuk kanal X.

## 4. File

Baru:
- `db/schema/assist.ts`, `db/migrations/0003_outgoing_amphibian.sql`
- `lib/agents/{draft-reviewer,rule-learner,content-ideas}.ts`, `lib/rules/corrections.ts`, `lib/follow-ups/follow-up-service.ts`, `lib/leads/discovery.ts`, `lib/media/{video,video-service}.ts`, `lib/publisher/x-client.ts`, `lib/dashboard/daily-brief.ts`
- `app/api/{content/review,content/[id]/video,content/[id]/video/file,analytics/ideas,brand-rules,leads/discover,channels/whatsapp-profile}`
- `components/features/{daily-brief-card,draft-review-panel,video-panel,brand-rules-view,follow-up-panel,content-ideas-panel,company-search-panel,whatsapp-profile-card}.tsx`
- `lib/__tests__/p1-features.test.ts`

Diubah: agen yang ada (aturan brand di prompt), layanan persetujuan, Inbox, outreach, dan Studio (mencatat koreksi), OAuth (PKCE dan X), Publisher (X nyata), `lib/rate-limit.ts` (membaca sisa kuota tanpa menghitung), penjadwal dan cron (follow-up), halaman Dashboard, Inbox, dan Brand Hub, `vercel.json`, `.env.example`, README.

## 5. Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `vitest run` | 102 lulus (14 baru di `p1-features.test.ts`) |
| `tsc --noEmit`, `next build` | lolos |
| `eslint` pada file yang berubah | 0 temuan |
| `drizzle-kit generate` | tidak ada perubahan skema yang belum dimigrasi |
| Migrasi `0003` pada database lama (PGlite berisi `0000` sampai `0002`) | 3 menjadi 4 migrasi, tabel dan kolom baru ada, seed berjalan |
| Skenario browser P1 | 16 langkah lulus |
| Keyboard, klik sisa, lebar 768 dan 1024 px | 10 langkah lulus |
| Regresi P0 | mode tamu 16 langkah, akun terdaftar 15 langkah lulus |
| `next dev`, 37 route | semua 200, rute yang tidak ada 404. Satu insight dev di `/brand-hub`, halaman yang hanya mengalihkan dan tidak diubah di P1 |

Skenario browser memakai penyedia tiruan di proses lokal untuk Gemini (Search dan video; panggilan lain sengaja gagal agar cadangan berbasis aturan dipakai), X, WhatsApp, Resend, dan LinkedIn.

Belum diuji: panggilan Gemini sungguhan untuk uji draf, usulan aturan, ide konten, Google Search, dan video Gemini Omni; layar izin x.com dan posting X sungguhan; pembaruan profil WhatsApp sungguhan; migrasi pada database Neon; `after()` dan cron di Vercel.

Biaya penyedia (angka pihak ketiga, belum dicek di halaman harga resmi): Gemini Omni tanpa tier gratis, sekitar US$0,07 per detik video 720p; API X bayar per pemakaian, sekitar US$0,015 per posting dan lebih mahal bila posting berisi tautan.

## 6. Delivery Gate antislop (mode: selama pengerjaan)

Tidak ada `DESIGN.md`. Design Read P0 dipakai ulang: aplikasi kerja B2B untuk pemilik dan tim pemasaran, mengikuti komponen yang sudah ada, **draf tanpa arahan desain**, dial ENERGY 1 / RHYTHM 1 / MOTION 1.

### Hard Gate

| Aturan | Hasil | Bukti |
| --- | --- | --- |
| R-02 | PASS | Pindaian semua baris tambahan sejak P0: 0 em dash. |
| R-03 | PASS | Tanpa overflow pada 375 px (7 layar) serta 768 dan 1024 px dengan panel terbuka; 12 kontrol baru diukur minimal 44 px di ponsel. |
| R-17, R-18, R-36, R-38 | PASS | Angka Ringkasan Harian dan sisa kuota dihitung dari database dan pembatas. Tanpa statistik, testimoni, atau klaim karangan. UI hanya menyebut "berbayar", tanpa angka harga. |
| R-23 | PASS | Tidak ada logo, avatar, atau ilustrasi dibuat. |
| R-24 | PASS | Tab "Aturan tulisan" menuju `/brand-hub/rules` (200). Baris Ringkasan Harian menuju route yang ada; satu diklik sampai `/approvals`. |
| R-25 | PASS | Pemeriksaan kontras di Dashboard, Aturan tulisan, Cek konsistensi, Studio dengan saran terbuka, Analytics dengan ide, Lead Finder dengan hasil, dan Inbox dengan follow-up: 0 di bawah batas. Isi widget saran Google di dalam iframe tidak diukur. |
| R-26 | PASS | Diklik di browser: Uji Sebelum Terbit, pilih dan terapkan saran, Buat Video, Buat Storyboard, rasio video, jadwalkan dan batalkan follow-up, Usulkan aturan, Setujui, Abaikan, Nonaktifkan, Sarankan 3 konten, Jadikan draf, buka Studio, Cari perusahaan, pilih hasil, masukkan URL ke Safe Scraper, Perbarui profil WhatsApp, Batal, Ya perbarui, Sambungkan di Pengaturan, tautan OAuth X (endpoint start dipanggil, layar x.com dilewati). Tidak diklik: input arahan video, tautan sumber dan chip saran Google (eksternal, atributnya diperiksa). |
| R-27 | PASS | Tiap panel punya keadaan memuat, kosong, dan gagal yang menyebut sebab dan langkah berikutnya. Terlihat di browser: aturan aktif kosong, WhatsApp belum tersambung, video diproses lalu selesai, follow-up dibatalkan dan tersimulasi. |
| R-28, R-34 | N/A | Tidak ada FAQ atau pengalih tema. |
| R-32 | PASS | Dengan keyboard: uji draf (Enter, Tab, Space, Enter), follow-up (Tab ke ringkasan, Enter membuka, Tab ke isian), dialog profil WhatsApp (Enter membuka, fokus masuk, Escape menutup, fokus kembali), pencarian (Enter). Cincin fokus pada `<summary>` sempat tidak ada dan sudah ditambahkan. |
| R-33 | PASS | Semua fitur ada di source. Seperti P0, sebagian edit diterapkan dengan skrip ganti-teks sekali pakai di folder temp; tidak ada yang tersisa di repo atau berjalan saat runtime. |
| R-35 | PASS | Build, skenario P1 16 langkah, uji keyboard 10 langkah, regresi P0 31 langkah, crawl `next dev`. |
| R-37 | PASS | Diberi label draf tanpa arahan desain, dial 1 / 1 / 1. |
| R-39 | PASS | Label pada semua field baru, kotak centang di dalam `label`, `cursor-pointer` pada label, `select`, dan `summary`, iframe punya `title`, video punya `aria-label`, elemen native (`details`, `select`, `checkbox`). |
| R-40 | PASS | `<video>` punya `width` dan `height` sesuai rasio, iframe bertinggi tetap. Performa tidak diukur. |

### Purpose-Gate

| Aturan | Hasil | Bukti |
| --- | --- | --- |
| R-01, R-07, R-10, R-12, R-13, R-22 | PASS | Tidak ada gradien, pola latar, blur, bayangan, glow, atau ilustrasi baru. |
| R-04 | PASS | Tidak ada ikon baru. |
| R-06 | PASS | Huruf mono hanya untuk angka dan URL, mengikuti motif kode dan skor yang sudah ada. |
| R-08, R-19 | PASS | Tanpa panah hias atau animasi baru. |
| R-09 | PASS | Badge hanya menandai status nyata: status video dan follow-up, sumber saran (Gemini atau pemeriksaan aturan). |
| R-14 | PASS | Kartu ide berukuran sama karena ketiganya setara; kartu lain mengikuti pola Pengaturan dan Brand Hub. |

### Liveliness

| Butir | Hasil | Bukti |
| --- | --- | --- |
| Dial dinyatakan dan diikuti | PASS | 1 / 1 / 1; panel baru mengikuti ritme halaman induk. |
| Fokus tiap layar, ruang kosong, satu aksen | PASS | Satu tombol primer per panel (misalnya Jadwalkan follow-up, Usulkan aturan); aksi lain outline. |
| Motif identitas | PASS | Angka dan kode dengan huruf mono, sama dengan P0. |
| Design Read sebelum membangun | PASS | Design Read P0 untuk aplikasi yang sama dipakai ulang, tidak dinyatakan ulang. |

### Craftsmanship

| Butir | Hasil | Bukti |
| --- | --- | --- |
| C-1 sampai C-5 | PASS | Tiap elemen baru menutup satu butir P1 PRD; keadaan kosong, memuat, dan gagal ditangani; tidak ada data karangan. |
| R-05, R-11, R-20, R-21, R-29, R-30, R-31 | PASS | Tata letak, radius, dan palet memakai sistem yang sudah ada. Kotak berbingkai di dalam kartu hanya untuk baris yang bisa dipilih, mengikuti blok variasi caption yang sudah ada. |
| R-15, R-16 | PASS | Tombol menyebut aksinya; tanpa kata promosi. |
| Checklist UI, layoutmobile, komentar kode | PASS | Tanpa interaksi khusus hover; navigasi tidak diubah; komentar satu baris yang menjelaskan alasan atau batasan. |
