# PRD BrandOps (Agen Pemasaran dan Penjualan B2B)

> **Konteks:** Tech League 2026, Software Development  
> **Versi:** 1.0, draf per 26 Desember 2026  
> **Platform:** Aplikasi web dengan mode tamu berdata sintetis

---

## 1. Ringkasan Produk

### Latar Belakang dan Masalah

Pengelola pemasaran di bisnis jasa B2B kecil sering merangkap pembuat konten, analis, admin pesan, dan pencari prospek. Akibatnya:

- Identitas perusahaan tidak seragam antarplatform.
- Produksi dan publikasi konten memakan waktu.
- Performa konten tidak terhubung dengan prospek yang masuk.
- Pesan di email dan WhatsApp terlambat dibalas atau tidak ditindaklanjuti.

**Bukti lapangan:** `[isi dengan hasil wawancara atau data bersumber sebelum dikirim]`.

### Solusi dan Value Proposition

BrandOps adalah agen AI yang menjalankan siklus dari konten, prospek, percakapan, sampai analisis, dengan persetujuan manusia pada aksi berisiko. Dua janji utamanya:

1. Setiap klaim yang keluar (konten, email, balasan) dapat dilacak ke fakta di Brand Hub.
2. Setiap prospek dapat dilacak ke konten atau sumber yang membawanya.

### Target Pengguna

- **Persona utama:** _social media specialist_ di agensi atau perusahaan jasa B2B kecil yang mengelola 1 sampai 5 brand.
- **Pengguna sekunder:** kreator konten dan analis media sosial dalam tim yang sama.

### Metrik Keberhasilan (target, diukur pada data uji)

| Metrik                                              | Target                                                    |
| --------------------------------------------------- | --------------------------------------------------------- |
| Instruksi sampai rencana kampanye tampil            | 15 detik atau kurang (di luar pembuatan gambar dan video) |
| Aksi berisiko yang melewati persetujuan             | 100%                                                      |
| Balasan dan klaim yang memiliki sumber di Brand Hub | 100%                                                      |
| Klasifikasi maksud pesan pada set uji               | 85% atau lebih                                            |
| Balasan otomatis untuk pertanyaan aman              | 30 detik atau kurang                                      |

---

## 2. Ruang Lingkup Produk

P0 wajib berjalan untuk video demo. P1 dikerjakan setelah P0 stabil.

| Area           | P0                                              | P1                                          | Setelah lomba            |
| -------------- | ----------------------------------------------- | ------------------------------------------- | ------------------------ |
| Brand Hub      | Profil brand, FAQ, gaya bahasa, cek konsistensi | Pembaruan profil lewat API yang mengizinkan | Seluruh platform         |
| Content Studio | Kalender, caption, gambar                       | Video pendek                                | Editor video             |
| Publisher      | 1 kanal nyata, pratinjau, jadwal                | Kanal tambahan                              | Semua sosmed             |
| Analyst        | Metrik kanal nyata atau data contoh berlabel    | Saran konten berikutnya                     | Analitik lintas platform |
| Lead Finder    | Situs perusahaan dan CSV, skor, draf            | Pencarian lebih luas                        | Integrasi CRM            |
| Inbox Agent    | Email dan WhatsApp, tiga tingkat balasan        | _Follow-up_ terjadwal                       | Kanal chat lain          |

---

## 3. Alur Pengguna

### Alur 1: Siapkan brand

1. Pengguna masuk mode tamu atau membuat akun.
2. Mengisi Brand Hub atau mengimpor dari situs perusahaan.
3. Menghubungkan akun lewat OAuth.
4. Menyetujui aturan balas otomatis.

### Alur 2: Kampanye

1. Pengguna memberi instruksi, misalnya “cari klien industri logistik dan siapkan kampanye dua minggu”.
2. Agen memecahnya menjadi sub-tugas dan menampilkan rencana.
3. Agen membuat konten dan daftar prospek.
4. Pengguna menyunting, menyetujui, atau menolak tiap item.
5. Agen mempublikasikan konten dan mengirim _outreach_ yang disetujui.

### Alur 3: Percakapan dan evaluasi

1. Pesan masuk dikenali maksudnya.
2. Pertanyaan aman dibalas otomatis, yang sensitif menjadi draf, yang berisiko diteruskan ke manusia.
3. Skor prospek diperbarui.
4. Agen merangkum performa dan mengusulkan revisi rencana.

---

## 4. Spesifikasi Fitur Utama

### Modul A: Brand Hub

- Menyimpan nama, logo, bio, warna, gaya bahasa, produk, harga, FAQ, dan kontak.
- Tiap fakta punya sumber dan tanggal pembaruan.
- Mendeteksi perbedaan antarprofil. Jika API tidak mengizinkan perubahan, sistem menyediakan teks untuk disalin.

### Modul B: Content Studio

- Membuat kalender konten, caption, gambar, dan video pendek dengan model generatif.
- Pekerjaan gambar dan video berjalan di _job queue_ dengan status yang terlihat.
- Klaim tanpa sumber ditandai dan tidak bisa dipublikasikan sebelum diperbaiki atau disahkan pengguna.

### Modul C: Publisher

- Pratinjau per platform, persetujuan, unggah langsung atau terjadwal.
- Status unggahan dan alasan gagal ditampilkan, tanpa unggahan ganda saat dicoba ulang.

### Modul D: Analyst

- Membaca metrik, membandingkan konten, dan menjelaskan dasar tiap saran.
- Menghubungkan prospek dengan konten lewat tautan berkode.

### Modul E: Lead Finder

- Mencari perusahaan sesuai profil klien ideal dan mengambil kontak bisnis publik.
- Mematuhi `robots.txt` dan ketentuan situs, serta menyimpan URL sumber.
- Memberi skor beserta alasan, lalu membuat draf email atau pesan.

### Modul F: Inbox Agent

| Tingkat                   | Contoh                                | Tindakan                 |
| ------------------------- | ------------------------------------- | ------------------------ |
| Aman                      | FAQ, jam operasional                  | Balas otomatis           |
| Sensitif                  | Penawaran, harga khusus, jadwal rapat | Draf, tunggu persetujuan |
| Berisiko atau tidak yakin | Komplain, hukum, di luar Brand Hub    | Teruskan ke manusia      |

- WhatsApp memakai Business Platform resmi: balasan bebas hanya dalam 24 jam sejak pesan terakhir pelanggan, di luar itu memakai template yang disetujui.
- Tersedia log, jalur eskalasi, _opt-out_, dan tombol untuk mematikan otomatisasi.

### Daftar Tool Agen

| Tool                  | Fungsi                           | Persetujuan              |
| --------------------- | -------------------------------- | ------------------------ |
| `get_brand_facts`     | Membaca fakta brand              | Tidak                    |
| `plan_campaign`       | Memecah tujuan menjadi sub-tugas | Ya, sebelum eksekusi     |
| `generate_asset`      | Membuat teks, gambar, video      | Tidak                    |
| `publish_post`        | Mengunggah konten                | Ya                       |
| `find_leads`          | Mencari dan mengekstrak kontak   | Tidak                    |
| `score_lead`          | Menilai prospek                  | Tidak                    |
| `send_message`        | Mengirim email atau WhatsApp     | Ya, kecuali tingkat Aman |
| `analyze_performance` | Membaca metrik                   | Tidak                    |

Semua pemanggilan tool dicatat dalam _execution trace_ yang bisa dilihat pengguna.

### Fitur Unggulan Tambahan

Enam fitur ini memperdalam siklus konten sampai penjualan. P0 masuk video demo, P1 dikerjakan bila P0 stabil.

| Fitur                     | Cara kerja                                                                                                                                                         | Persetujuan                                            | Prioritas |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | --------- |
| Cek Klaim                 | Setiap klaim di konten dan balasan ditandai bersumber, kedaluwarsa, atau tanpa sumber. Fakta yang berubah (misalnya harga) menandai semua draf dan jadwal terkait. | Pengguna mengesahkan atau memperbaiki klaim bermasalah | P0        |
| Jejak Konten ke Transaksi | Tautan berkode menghubungkan konten organik, percakapan, prospek, dan status transaksi. Laporan menunjukkan konten yang menghasilkan peluang, bukan hanya suka.    | Pengguna menandai transaksi berhasil atau gagal        | P0        |
| Uji Sebelum Terbit        | Agen memeriksa gaya bahasa, klaim berisiko, aturan format kanal, dan keberatan yang mungkin muncul dari persona pembeli. Hasilnya saran, bukan prediksi performa.  | Pengguna memilih saran yang dipakai                    | P1        |
| Agen Belajar dari Koreksi | Suntingan dan penolakan pengguna diringkas menjadi aturan per brand.                                                                                               | Aturan baru aktif setelah disetujui                    | P1        |
| Tombol Krisis             | Satu tombol menahan semua jadwal unggah, _outreach_, dan balasan otomatis.                                                                                         | Hanya pengguna yang mengaktifkan kembali               | P0        |
| Ringkasan Harian          | Daftar tindakan hari ini: draf menunggu, prospek hangat, pesan belum terjawab, dan sisa kuota model.                                                               | Tidak perlu                                            | P1        |

**Tool tambahan:** `check_claims`, `trace_attribution`, `review_draft`, `propose_brand_rule`, `pause_automation`, dan `daily_brief`.

**Skenario demo:** harga diubah di Brand Hub, lalu draf dan jadwal yang memakai harga lama langsung ditahan. Pengguna menyetujui perbaikannya, konten terbit, dan prospek yang masuk terlihat berasal dari konten tersebut.

---

## 5. Kebutuhan Non-Fungsional

- **Keamanan:** OAuth tanpa menyimpan password, token terenkripsi dan bisa dicabut, data terpisah per brand.
- **Prompt injection:** isi situs hasil _scraping_ dan pesan masuk diperlakukan sebagai data, bukan instruksi. Persetujuan diperiksa di server, bukan diputuskan model.
- **Scraping aman:** validasi URL untuk mencegah SSRF, serta pembatasan laju.
- **Privasi:** patuh UU PDP, data bisa dihapus pengguna. Demo dan video memakai data sintetis.
- **Keandalan:** _retry_, _idempotency key_, dan pesan kesalahan yang jelas.

---

## 6. Rekomendasi Arsitektur dan Tech Stack

Proyek disusun sebagai **monorepo** agar frontend, _core services_, dan **AI Agents (pemanggilan Gemini API langsung)** menyatu di **Next.js**, sementara layanan Python (`/scraper`) dipisahkan khusus untuk kebutuhan **_safe web scraping_** (ekstraksi kontak prospek Lead Finder dan impor profil/fakta awal dari situs perusahaan). Versi pustaka dicatat di berkas dependency saat proyek dibuat.

| Komponen                                         | Teknologi                                                                                 | Peran                                                                                                                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend, Core Services & AI Agents (Root)       | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui (Base UI), React Hook Form, Zod | Dasbor, panel persetujuan, inbox, validasi form/API, CRUD (Brand Hub, Auth/Mode Tamu, OAuth, Guardrail persetujuan, Webhook, Publisher, Atribusi), serta orkestrasi tool AI & pemanggilan Gemini API (`plan_campaign`, `check_claims`, klasifikasi Inbox, `score_lead`, `generate_asset`, `analyze_performance`, *execution trace*) |
| Layanan Scraping Khusus (`/scraper`)             | Python, FastAPI, Pydantic                                                                 | _Safe web scraper_ khusus (validasi DNS anti-SSRF, kepatuhan `robots.txt`, ekstraksi HTML/kontak publik terstruktur untuk Lead Finder dan impor URL Brand Hub)                                     |
| Database & ORM                                   | Neon Serverless PostgreSQL + Drizzle ORM                                                  | Brand, fakta, prospek, pesan, persetujuan, trace                                                                                                                                                  |
| Rate Limit, Cache & Antrean                      | Upstash Redis Serverless (REST API)                                                       | _Rate limiting_, kuota sesi tamu, status antrean media & jadwal unggah                                                                                                                            |
| AI                                               | Gemini API (dipanggil langsung dari server Next.js), plus model gambar dan video          | Perencanaan kampanye, cek klaim, klasifikasi pesan, skor prospek, konten                                                                                                                          |
| Integrasi                                        | API kanal sosial (OAuth 2.0), email, WhatsApp Business Platform                           | Publikasi dan pesan                                                                                                                                                                               |
| Deployment                                       | Vercel (Next.js fullstack + AI Agents) dan Railway atau Render (Python `/scraper`)        | Demo publik                                                                                                                                                                                       |

---

## 7. Rencana Pengerjaan

| Tanggal          | Hasil                                                           |
| ---------------- | --------------------------------------------------------------- |
| 27 Des           | Pendaftaran tim, pengajuan akses API, skema data, kerangka repo |
| 28 sampai 29 Des | Brand Hub, inti agen, panel persetujuan                         |
| 30 sampai 31 Des | Inbox Agent dan Lead Finder                                     |
| 1 sampai 2 Jan   | Content Studio dan Publisher                                    |
| 3 Jan            | Analyst, integrasi ujung ke ujung, deploy                       |
| 4 Jan            | Pengujian, pembekuan fitur                                      |
| 5 Jan            | Video, poster, README, proposal                                 |
| 6 Jan            | Pemeriksaan akhir dan unggah sebelum 23.59 WIB                  |

**Pembagian peran (sesuaikan dengan jumlah anggota):** agen dan backend; frontend dan UX; integrasi kanal dan deployment; proposal, poster, video, dan pengujian.

Pendaftaran ditutup 4 Januari 2027. Jika ada kode lama yang dipakai, deklarasikan di proposal. Penggunaan alat AI dideklarasikan di Surat Pernyataan Orisinalitas.

### Risiko dan Mitigasi

| Risiko                       | Dampak                          | Mitigasi                                                |
| ---------------------------- | ------------------------------- | ------------------------------------------------------- |
| Cakupan terlalu lebar        | Banyak fitur setengah jadi      | Dahulukan P0, potong P1 bila terlambat                  |
| Akses API belum disetujui    | Fitur tidak bisa diuji publik   | Pilih kanal yang aksesnya tersedia, beri label simulasi |
| Balasan AI salah             | Merugikan brand                 | Wajib bersumber, tingkat risiko, eskalasi               |
| Scraping melanggar ketentuan | Risiko hukum dan diskualifikasi | Sumber publik yang diizinkan, data demo sintetis        |
| Biaya atau kuota model habis | Demo gagal                      | Batas kuota, hasil contoh, video cadangan               |

---

## 8. Posisi Produk dan Pembeda

Produk serupa sudah ada. Temuan dari pencarian singkat pada 26 Desember 2026, berdasarkan keterangan yang dipublikasikan:

| Produk       | Yang sudah ditawarkan                                                                     |
| ------------ | ----------------------------------------------------------------------------------------- |
| HighLevel    | CRM, _social planner_, inbox termasuk WhatsApp, AI percakapan, skor prospek, alat prospek |
| Social Agent | Agen untuk konten, jadwal, balasan WhatsApp, persetujuan, dan jejak audit                 |
| respond.io   | Inbox lintas kanal dan agen AI untuk kualifikasi prospek                                  |

Karena itu “all-in-one”, balas otomatis, dan persetujuan manusia bukan pembeda. BrandOps tidak mengejar jumlah fitur terbanyak. Targetnya lebih dalam pada kebenaran klaim dan jejak konten organik sampai transaksi.

| Kemampuan                      | HighLevel       | Social Agent    | respond.io                  | BrandOps (rencana)      |
| ------------------------------ | --------------- | --------------- | --------------------------- | ----------------------- |
| Konten dan jadwal unggah       | Ada             | Ada             | Belum ditemukan             | P0                      |
| Inbox dan balasan AI           | Ada             | Ada             | Ada                         | P0                      |
| Skor atau kualifikasi prospek  | Ada             | Belum ditemukan | Ada                         | P0                      |
| Persetujuan dan jejak audit    | Belum ditemukan | Ada             | Belum ditemukan             | P0                      |
| Atribusi prospek               | Belum ditemukan | Belum ditemukan | Ada (iklan Meta dan TikTok) | P0, dari konten organik |
| Cek klaim terhadap fakta brand | Belum ditemukan | Belum ditemukan | Belum ditemukan             | P0                      |

“Belum ditemukan” berarti tidak muncul dalam pencarian singkat, bukan berarti produk tersebut tidak memilikinya. Pembeda yang diusulkan:

1. **Klaim berbukti:** perubahan satu fakta menahan semua materi yang memakainya.
2. **Konten organik ke transaksi:** rencana berikutnya disusun dari peluang yang dihasilkan.
3. **Fokus satu pengguna:** pengelola brand B2B kecil di Indonesia dengan penyiapan ringkas.
