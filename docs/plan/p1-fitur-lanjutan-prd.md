# Plan P1: Fitur Lanjutan PRD

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [p0-lengkapi-celah-fitur-prd.md](./p0-lengkapi-celah-fitur-prd.md)  
> **Prioritas:** `P1` (setelah P0 stabil)  
> **Ruang Lingkup Monorepo:** Root Next.js. `/scraper` tidak berubah.  
> **Di luar lingkup:** kolom "Setelah lomba", deploy, video demo, poster, proposal.

## 1. Fitur

| Fitur PRD | Rancangan |
| --- | --- |
| Ringkasan Harian (`daily_brief`) | Kartu di Dashboard: persetujuan dan draf menunggu, prospek hangat, pesan belum terjawab, follow-up, sisa kuota model. |
| Uji Sebelum Terbit (`review_draft`) | Pemeriksaan gaya bahasa, klaim berisiko, format kanal, dan keberatan pembeli. Pengguna memilih saran yang diterapkan. |
| Agen Belajar dari Koreksi (`propose_brand_rule`) | Suntingan dan penolakan dicatat, agen mengusulkan aturan, aturan aktif setelah disetujui lalu masuk ke prompt agen. |
| Follow-up terjadwal | Ditulis pengguna di Inbox, dikirim penjadwal, batal otomatis bila pelanggan membalas atau opt-out. |
| Saran konten berikutnya | Tiga ide dari performa dan fakta, bisa dijadikan draf. |
| Pencarian lead lebih luas | Gemini dengan Google Search mencari situs perusahaan; hasil terpilih diekstrak lewat safe scraper yang ada. |
| Video pendek | Gemini Omni (Interactions API). Aktif hanya bila `GEMINI_VIDEO_MODEL` diisi, khusus akun terdaftar, dengan batas harian. Selain itu: storyboard berlabel. |
| Kanal tambahan | X lewat OAuth 2.0 PKCE, teks dan tautan atribusi. |
| Pembaruan profil lewat API | Profil bisnis WhatsApp Cloud API, dengan pratinjau dan konfirmasi. |

## 2. Skema database (migrasi `0003`)

| Tabel | Perubahan |
| --- | --- |
| `follow_ups` | baru |
| `brand_rules` | baru |
| `content_drafts` | `video_job` (jsonb) |

## 3. Env baru (semua opsional)

`GEMINI_VIDEO_MODEL`, `VIDEO_DAILY_LIMIT`, `X_CLIENT_ID`, `X_CLIENT_SECRET`.

## 4. Verifikasi

`vitest`, `tsc`, `next build`, migrasi pada PostgreSQL lokal sementara, dan klik fitur di browser dengan penyedia eksternal tiruan. Database Neon tidak diubah.
