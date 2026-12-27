# Plan P2: Fase 2 (AI Agents Next.js + Python Safe Scraper) & Penataan Data Sintetis Juri

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md#L144-L169)  
> **Prioritas:** `P2` (Fase 2: AI Agents native di Next.js dengan Gemini API, layanan Python FastAPI `/scraper`, benchmark metrik PRD, kesiapan deploy, serta penataan dan reset data sintetis juri).  
> **Ruang Lingkup Monorepo:** Root Next.js (`lib/agents/*`, `lib/scraper-client.ts`, `app/api/*`, `components/features/*`, `db/synthetic-seed.ts`, `db/seed.ts`, `scripts/benchmark-prd.ts`, `lib/__tests__/*`, `vercel.json`) dan service Python `/scraper` (`scraper/app/*`, `scraper/tests/*`, `scraper/Dockerfile`, `scraper/render.yaml`).

---

## 1. Tujuan & Ruang Lingkup

1. **AI Agents Native di Next.js (`lib/agents/*` + Gemini API):**
   - `lib/agents/gemini.ts`: client Gemini REST v1beta berketik Zod, `wrapUntrustedInput` anti prompt-injection, timeout terukur, serta helper KV Upstash Redis REST untuk status media job.
   - `lib/agents/campaign-planner.ts` (`plan_campaign`, target <= 15 detik, `plannerMode = "agent_gemini"`).
   - `lib/agents/claim-checker.ts` (`check_claims`, validasi klaim angka & naratif terhadap `brand_facts`, menolak `factId` fiktif).
   - `lib/agents/asset-generator.ts` (`generate_asset`, 3 variasi caption sinkron + pembuatan gambar generatif Gemini & state di Upstash Redis).
   - `lib/agents/inbox-classifier.ts` (klasifikasi 3 tingkat `Aman` / `Sensitif` / `Berisiko`, isolasi *untrusted input*, penegakan guardrail server-side, 100% rujukan `brand_fact_id`, target auto-reply Aman <= 30 detik).
   - `lib/agents/lead-scorer.ts` (`score_lead` + draf outreach berbasis `brand_facts` & `/r/[code]`).
   - `lib/agents/analyst.ts` (`analyze_performance` berbasis metrik atribusi `/r/[code]` & transaksi `deals`).
   - `lib/agents/brand-extractor.ts` (ekstraksi kandidat profil & `brand_facts` dari konten situs hasil `/scraper`).
2. **Layanan Python Khusus Safe Scraping (`/scraper` + `lib/scraper-client.ts`):**
   - FastAPI + Pydantic v2 stateless, tanpa koneksi PostgreSQL langsung, dilindungi `X-Internal-Secret` (`hmac.compare_digest`).
   - Validasi DNS anti-SSRF, kepatuhan `robots.txt`, ekstraksi HTML kontak & profil perusahaan (`POST /internal/scrape/leads`, `POST /internal/scrape/brand-url`, `GET /health`).
   - `lib/scraper-client.ts` memanggil `/scraper` dengan fallback otomatis ke `lib/leads/safe-scraper.ts` bila `SCRAPER_SERVICE_URL` belum diisi.
3. **Pembaruan UI Minimal (antislop Mode 1: DURING):**
   - Pratinjau gambar & tombol 3 variasi caption di Content Studio, badge `plannerMode` di Campaigns, tombol analisis ulang Gemini di Analytics, serta tombol impor fakta awal dari URL di Onboarding & Brand Hub.
4. **Penataan & Reset Data Sintetis untuk Juri:**
   - Menyelaraskan tarif `Rp 4.200/kg` di seluruh fakta/draf/persetujuan `db/synthetic-seed.ts`, melengkapi 3 draf terjadwal (1 `published` + `publish_jobs` + `attribution_links` 12 klik, 1 `ready` untuk skenario demo ubah harga, 1 `draft` Instagram), 3 percakapan Inbox 3 tingkat dalam jendela 24 jam WA, 2 transaksi (`open` & `won`), token OAuth aktif, serta perintah `bun run db:seed:reset`.
5. **Pengujian, Benchmark PRD & Kesiapan Deploy:**
   - Automated tests `vitest` + `pytest`, skrip `bun run benchmark:prd` (36 pesan uji sintetis), serta konfigurasi deploy `vercel.json`, `scraper/Dockerfile`, dan `scraper/render.yaml`.

---

## 2. Pemetaan File yang Dibuat / Diubah

### Root Next.js

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[MODIFY]` | `lib/env.ts`, `.env.example`, `lib/rate-limit.ts` | Env Gemini & Scraper, kuota AI tamu, serta Upstash Redis KV JSON store untuk media job. |
| `[NEW]` | `lib/agents/{gemini,campaign-planner,claim-checker,asset-generator,inbox-classifier,lead-scorer,analyst,brand-extractor}.ts` | Modul AI Agents native Next.js dengan validasi Zod & fallback deterministik berlabel. |
| `[NEW]` | `lib/scraper-client.ts` | Typed HTTP client Next.js ke Python `/scraper` + fallback otomatis lokal. |
| `[MODIFY]` | `lib/leads/safe-scraper.ts` | Tambah `safeScrapeBrandUrl` sebagai fallback lokal untuk ekstraksi profil & fakta URL. |
| `[MODIFY]` | `app/api/campaigns/route.ts`, `app/api/content/[id]/check-claims/route.ts`, `app/api/content/[id]/media-job/route.ts`, `app/api/inbox/simulate/route.ts`, `app/api/webhooks/{whatsapp,email}/route.ts`, `app/api/leads/{scrape,import}/route.ts`, `app/api/leads/[id]/outreach/route.ts` | Sambungkan Route Handlers ke `lib/agents/*` & `lib/scraper-client.ts` dengan pencatatan `execution_traces`. |
| `[NEW]` | `app/api/content/[id]/variations/route.ts`, `app/api/analytics/analyze/route.ts`, `app/api/brands/extract-url/route.ts` | Endpoint baru untuk 3 variasi caption, analisis performa Gemini, dan ekstraksi fakta URL. |
| `[MODIFY]` | `components/features/{studio-workspace,campaigns-workspace,analytics-workspace,onboarding-wizard,brand-hub-profile-view}.tsx` | Hubungkan kontrol nyata Fase 2 & hapus placeholder lama Fase 1. |
| `[MODIFY]` | `db/synthetic-seed.ts`, `db/seed.ts`, `lib/validations/onboarding.ts`, `package.json` | Penataan data sintetis juri yang konsisten + perintah `db:seed:reset` & `benchmark:prd`. |
| `[NEW]` | `lib/__tests__/{agents,scraper-client}.test.ts`, `scripts/benchmark-prd.ts`, `vercel.json` | Pengujian AI/guardrail/scraper client, benchmark metrik PRD, dan konfigurasi Vercel. |

### `/scraper` (Python FastAPI)

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[NEW]` | `scraper/app/{__init__,config,ssrf,robots,extractor,main}.py` | Service FastAPI stateless khusus Safe Web Scraping. |
| `[NEW]` | `scraper/tests/test_scraper.py` | Suite `pytest` anti-SSRF, `robots.txt`, auth secret, dan ekstraksi HTML. |
| `[NEW]` | `scraper/{pyproject.toml,requirements.txt,Dockerfile,render.yaml}` | Dependency & konfigurasi deploy Railway/Render. |

---

## 3. Dampak Skema Database & Validasi Zod

- **Database:** Tidak memerlukan migrasi tabel baru; seluruh kolom (`content_drafts.media_url`, `content_drafts.media_job_id`, `draft_fact_links`, `publish_jobs`, `execution_traces`, `deals`, `attribution_links`) sudah tersedia di `db/schema/`.
- **Validasi Zod:** Menambahkan skema *structured output* AI di `lib/agents/*` (rencana kampanye, verifikasi klaim, variasi caption, klasifikasi Inbox, skor prospek, analisis performa, ekstraksi profil/fakta URL) serta skema kontrak HTTP `/scraper` di `lib/scraper-client.ts`.

---

## 4. Langkah Verifikasi

1. `bun run test` (seluruh suite Vitest lulus termasuk pengujian AI Agents & *prompt injection*).
2. `python -m pytest scraper/tests -v` (seluruh suite Pytest `/scraper` lulus).
3. `bun run benchmark:prd` (akurasi klasifikasi Inbox >= 85%, latensi `plan_campaign` <= 15 detik, auto-reply Aman <= 30 detik, 100% grounding `brand_fact_id`).
4. `bun run lint` dan `bun run build`.
5. `bun run db:seed:reset` dan verifikasi langsung isi database Neon untuk kesiapan demo juri.

