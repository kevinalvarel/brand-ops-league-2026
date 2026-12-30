# Plan P1: Refactoring Arsitektur OOP, Keterbacaan, dan Efisiensi

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md)  
> **Prioritas:** `P1` (Peningkatan kualitas arsitektur, prinsip OOP, efisiensi query & runtime, serta keterbacaan kode tanpa menghapus atau mengubah kontrak fitur apa pun).  
> **Ruang Lingkup Monorepo:** Root Next.js (`lib/server/*`, `lib/agents/*`, `lib/guardrails/*`, `lib/crypto.ts`, `lib/rate-limit.ts`, `lib/oauth/*`, `lib/webhooks/*`, `lib/brand-hub/*`, `lib/campaigns/*`, `lib/content/*`, `lib/approvals/*`, `lib/publisher/*`, `lib/leads/*`, `lib/inbox/*`, `lib/scraper-client.ts`, `app/api/*`, `lib/__tests__/*`) dan service Python `/scraper` (`scraper/app/*`, `scraper/tests/*`).

---

## 1. Masalah Arsitektur yang Ditemukan

1. **Duplikasi Boilerplate pada Route Handlers (`app/api/*`):** Hampir setiap endpoint mengulang autentikasi sesi, resolusi brand aktif, `verifyBrandOwnershipInDb`, parsing JSON, validasi Zod, kuota tamu, dan pencatatan `execution_traces`.
2. **Duplikasi Lintas Endpoint Kompleks:**
   - `app/api/webhooks/whatsapp/route.ts` dan `email/route.ts` menduplikasi ~85% alur *lead upsert*, *conversation upsert*, pengecekan Crisis/Opt-out, klasifikasi 3 tingkat, dan *trace*.
   - `app/api/publish/route.ts` dan `retry/route.ts` menduplikasi pencarian token LinkedIn, dekripsi AES-256-GCM, pembuatan URL atribusi, publikasi, dan *trace*.
   - `app/api/approvals/[id]/decide/route.ts` (476 baris) dan `app/api/inbox/[id]/route.ts` (426 baris) menggunakan percabangan prosedural panjang.
3. **Modul AI Agents Prosedural (`lib/agents/*`):** Ketujuh modul agen mengulang pola *timing*, pembungkusan `<untrusted_data>`, pemanggilan `callGeminiJson`, validasi `citedFactIds`, dan *fallback* deterministik.
4. **Over-fetching & N+1 Query (`lib/*/queries.ts`, `app/api/onboarding/route.ts`):**
   - Query `approvalRequests` memuat seluruh baris persetujuan tanpa filter `actionType`/`status`.
   - Endpoint mutasi memuat ulang seluruh dataset brand (`getContentStudioData`, `getInboxThreadsForBrand`, `getLeadsForBrand`, `getApprovalsForBrand`) hanya untuk mengembalikan 1 item (`find(id)`).
   - `onboarding/route.ts` melakukan N query `SELECT` berurutan di dalam loop transaksi.
5. **Ketiadaan Enkapsulasi OOP pada Service, Policy, & Scraper:** Fungsi lepas pada `policy.ts`, `rate-limit.ts`, `crypto.ts`, `safe-scraper.ts`, `scraper-client.ts`, dan `scraper/app/*` lebih mudah diuji, dirawat, dan di-reuse bila dikemas dalam kelas berorientasi objek dengan *single responsibility* serta mempertahankan fungsi ekspor lama untuk kompatibilitas penuh.

---

## 2. Desain Arsitektur OOP & File yang Dibuat / Diubah

### Root Next.js

| Aksi | File | Peran OOP & Efisiensi |
| --- | --- | --- |
| `[NEW]` | `lib/server/errors.ts`, `lib/server/api-handler.ts`, `lib/server/execution-tracer.ts` | Hierarki `AppHttpError`, `ApiHandler` (guard sesi/brand/JSON/Zod/kuota terpusat), dan kelas `ExecutionTracer`. |
| `[MODIFY]` | `lib/crypto.ts`, `lib/rate-limit.ts`, `lib/guardrails/policy.ts`, `lib/oauth/providers.ts`, `lib/webhooks/signature.ts` | Kelas `TokenCipher` (cache parsed key), `RateLimiter` & `UpstashKvStore` (auto-prune memory store), `GuardrailEngine`, `OAuthProviderRegistry` + `SignedOAuthStateManager`, `WebhookSignatureVerifier`. |
| `[NEW]` | `lib/agents/base-agent.ts` | Kelas abstrak `BaseAgent<TInput, TOutput, TSchema>` (*Template Method Pattern*) untuk timing, prompt wrapping, Gemini call, validasi fact ID, dan fallback. |
| `[MODIFY]` | `lib/agents/{gemini,campaign-planner,claim-checker,asset-generator,inbox-classifier,lead-scorer,analyst,brand-extractor}.ts` | Kelas `GeminiClient` dan subclass agen per domain (mempertahankan signature fungsi ekspor lama). |
| `[MODIFY]` | `lib/leads/safe-scraper.ts`, `lib/scraper-client.ts` | Kelas `LocalSafeScraper` (pipeline `validateAndFetch` tunggal) dan `ScraperServiceClient`. |
| `[MODIFY]` | `lib/{approvals,campaigns,content,inbox,leads,publisher,analytics}/queries.ts` | Filter `actionType`/`status` di SQL, proyeksi kolom ketat, serta helper *single-item query* agar mutasi tidak memindai ulang seluruh tabel brand. |
| `[NEW]` | `lib/approvals/approval-service.ts`, `lib/inbox/{webhook-processor,inbox-service}.ts`, `lib/publisher/publisher-service.ts`, `lib/leads/lead-service.ts`, `lib/brand-hub/brand-service.ts`, `lib/campaigns/campaign-service.ts`, `lib/content/studio-service.ts` | Service layer OOP dengan *Dependency Injection* ringan (`db`, `tracer`, `guardrails`) dan *Strategy Pattern* per aksi. |
| `[MODIFY]` | `lib/publisher/linkedin-client.ts` | Kelas `LinkedInChannelPublisher`. |
| `[MODIFY]` | `app/api/**/*.ts` | Route Handlers menjadi adaptor HTTP tipis yang mendelegasikan seluruh logika ke Service layer via `ApiHandler`. |
| `[NEW]` | `lib/__tests__/architecture-oop.test.ts` | Unit test tambahan untuk `AppHttpError`, `BaseAgent`, `GuardrailEngine`, `TokenCipher`, dan `InboundWebhookProcessor`. |

### `/scraper` (Python FastAPI)

| Aksi | File | Peran OOP & Efisiensi |
| --- | --- | --- |
| `[MODIFY]` | `scraper/app/{ssrf,robots,extractor,main}.py` | Kelas `UrlSecurityValidator`, `RobotsPolicy`, `HtmlPageExtractor`, `InternalSecretVerifier`, dan `SafeScraperService` dengan shared `httpx.AsyncClient` untuk concurrency lebih efisien. |
| `[MODIFY]` | `scraper/tests/test_scraper.py` | Verifikasi tambahan untuk kelas OOP baru. |

---

## 3. Dampak Skema Database & Validasi Zod

- **Database:** Tidak ada perubahan skema tabel atau migrasi; 100% kompatibel dengan skema Drizzle saat ini.
- **Validasi Zod & Kontrak API:** Seluruh payload request, response JSON, status HTTP, dan pesan error dipertahankan agar UI dan seluruh 67 tes existing tetap lulus tanpa kehilangan fitur apa pun.

---

## 4. Langkah Verifikasi

1. `npx vitest run` (seluruh suite eksisting + suite baru lulus 100%).
2. `./node_modules/.bin/tsc --noEmit` (zero TypeScript errors).
3. `npm run lint` & `npm run build` (build Next.js produksi bersih).
4. Verifikasi Python `/scraper` (compile & pytest jika interpreter/venv tersedia).
