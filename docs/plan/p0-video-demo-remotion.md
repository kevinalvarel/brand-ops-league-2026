# Plan: Video Launch BrandOps Color-Blocking 3D (`demo-hackathon/`)

## Konteks & Tujuan

Merombak visual `demo-hackathon/` mengikuti energi warna latar solid (*color-blocking*) dan kedalaman objek 3D *pop-out* gaya **Anarlog** (tanpa template `BrowserFrame` datar), sambil mempertahankan identitas **BrandOps** (`Plus Jakarta Sans` 700–800 + `Inter`), screenshot asli **NusaLogistik B2B**, kedua rasio (`BrandOpsDemo` `1920x1080` & `BrandOpsDemoVertical` `1080x1920`), serta sinkronisasi penuh ke dubbing `public/narration.mp3` (`48,27 dtk` -> **`1503 frame` / `50,10 dtk` @ `127 BPM`** dengan jeda aman `1,83 dtk` di `OutroScene`).

## Warna Latar Per Scene & Elemen Hero 3D

- `IntroScene` (`0..114f`): `#141413` (`"Klaim B2B berantakan?"`) -> kilat `#FFFFFF` (4 kartu 3D solid) -> `#F3EFE6` (logo BrandOps).
- `LandingPageScene` (`114..242f`): `#F3EFE6`, tombol 3D raksasa `"Coba Mode Tamu"` + klik kursor.
- `DashboardScene` (`242..355f`): `#2F4530` sage gelap, `TiltedScreenCard` miring 3D + pop-out metrik PostgreSQL.
- `BrandHubScene` (`355..469f`): `#EDE8DC`, hero badge 3D **`brand_facts · v1`** (tanpa browser frame).
- `ContentStudioScene` (`469..738f`): `#141413` + `#FFFFFF`, kartu bersih `4 gudang` & `0,2%` + pop-out checklist + guardrail `on_hold`.
- `ApprovalPublisherScene` (`738..908f`): `#C26A3A` terakota, tombol 3D `"Setujui & Tayangkan"` -> morph *spring* menjadi kotak centang 3D sage `#4D6B4A` + pill `Tombol Krisis`.
- `LeadsInboxScene` (`908..1050f`): `#D2DDD0` sage lembut, screenshot miring 3D + 3 baris risiko pop-out.
- `AnalyticsGovernanceScene` (`1050..1206f`): `#141413`, zoom-in 3D **`Rp 43.500.000`**.
- `HeroStatementScene` (`1206..1291f`): `#2F4530`, `[ Kendali Penuh Manusia ]`.
- `OutroScene` (`1291..1503f`): `#F3EFE6`, 4 sudut layar aplikasi BrandOps mengintip di pojok, logo di tengah, **`Bikin Nama Tim Dulu · Tech League 2026`**.

## Audio Mix (Ducked)

- `narration.mp3`: `1.0` (aktif langsung di `Root.tsx`)
- `bg-music.mp3`: `0.18` (fade-in `5 f`, fade-out 1 bar terakhir)
- `sfx/click.wav`: `0.65` (`SFX_CLICK_VOLUME`)
- `sfx/whoosh.wav`: `0.25` (`SFX_WHOOSH_VOLUME`)

## Verifikasi

1. `npm run typecheck` di `demo-hackathon/` (exit code `0`).
2. Audit `0` `FONT_SERIF`, `0` `#B91C1C`, `0` em dash (`—`), dan total `1503 frame` (`50,10 dtk`).
3. Render & inspeksi visual still `16:9` dan `9:16` pada `DashboardScene`, `BrandHubScene`, `ApprovalPublisherScene`, `AnalyticsGovernanceScene`, dan `OutroScene`.
