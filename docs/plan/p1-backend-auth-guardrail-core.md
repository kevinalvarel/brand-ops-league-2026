# Plan P1: Fase 1 — Backend, Autentikasi, Guardrail & Core Services (Next.js)

> **Acuan:** [PRD.md](../PRD.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [roadmap.md](../roadmap.md#L110-L130)  
> **Prioritas:** `P1` (Fase 1 — Penuntasan seluruh logic backend Next.js sebelum membangun service Python `/agent` pada Fase 2)  
> **Ruang Lingkup Monorepo:** Root Next.js (`proxy.ts`, `app/api/*`, `app/(app)/layout.tsx`, `lib/`, `.env.example`, `lib/__tests__/*`). Tanpa Docker; Redis memakai layanan serverless **Upstash Redis (REST API)**. Folder `/agent` belum disentuh pada fase ini.

---

## 1. Tujuan & Ruang Lingkup

Menuntaskan seluruh item Fase 1 pada `docs/roadmap.md` agar seluruh backend non-LLM, proteksi sesi penuh, rate limiting, guardrail server-side, media job polling/SSE, OAuth 2.0 + Publisher kanal P0, webhook eksternal, dan cakupan pengujian otomatis Vitest berjalan utuh dan siap disambungkan ke `/agent` pada Fase 2:

1. **Proteksi Sesi Penuh & Audit Otorisasi:** mengaktifkan redirect sesi di `proxy.ts`, menghapus `FALLBACK_GUEST_SESSION` di `app/(app)/layout.tsx`, mengamankan `/onboarding`, serta melengkapi `verifyBrandOwnershipInDb` pada seluruh Route Handler (`/api/oauth/tokens`, `/api/traces`, dll.).
2. **Rate Limiter & Kuota Sesi Tamu (Serverless Upstash Redis):** modul `lib/rate-limit.ts` terhubung ke **Upstash Redis REST API** (`UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`, tanpa Docker dan tanpa koneksi TCP) dengan fallback sliding-window in-memory otomatis bila variabel env Upstash belum diisi + `.env.example`.
3. **Guardrail Policy Engine Terpusat & Media Job Polling/SSE:** modul murni `lib/guardrails/policy.ts` (Crisis Lock, Claim Lock, Opt-out Lock, jendela 24 jam WhatsApp + template, *exponential backoff* publish) dan `GET /api/content/[id]/media-job` (JSON polling & SSE `text/event-stream`).
4. **OAuth 2.0 Authorization Code Flow & Publisher Kanal Nyata P0:** `/api/publish/oauth/[provider]/start` & `/callback` (state cookie anti-CSRF + enkripsi AES-256-GCM), adapter LinkedIn nyata (`lib/publisher/linkedin-client.ts` dengan fallback simulasi berlabel `_demo`), serta *exponential backoff* (`maxRetries = 3`) di `/api/publish/retry`.
5. **Webhook Eksternal (WhatsApp Business Platform & Email):** `/api/webhooks/whatsapp` (`GET` challenge Meta + `POST` HMAC `X-Hub-Signature-256`) dan `/api/webhooks/email` (`POST` HMAC `X-Webhook-Signature`), deduplikasi `idempotency_key`, klasifikasi 3 tingkat, serta penegakan jendela 24 jam `last_inbound_at` + template di server.
6. **Pengujian Backend (`vitest`):** unit test untuk guardrail, rate limiter, webhook HMAC, anti-SSRF + `robots.txt`, OAuth flow, dan kontrak invalidasi fakta otomatis.

---

## 2. Pemetaan File yang Dibuat / Diubah

### Root Next.js

| Aksi | File | Deskripsi |
| --- | --- | --- |
| `[MODIFY]` | `proxy.ts` | Cek optimistik cookie `brandops_session` untuk semua rute workspace + redirect ke `/login?next=...`. |
| `[MODIFY]` | `app/(app)/layout.tsx`, `app/onboarding/page.tsx` | Hapus `FALLBACK_GUEST_SESSION`; wajib sesi valid atau redirect ke `/login`. |
| `[MODIFY]` | `app/api/oauth/tokens/route.ts`, `app/api/traces/route.ts` | Lengkapi `verifyBrandOwnershipInDb` untuk pencegahan IDOR. |
| `[NEW]` | `lib/rate-limit.ts` | Rate limiter & kuota sesi tamu berbasis **Upstash Redis REST API** (`fetch` `/pipeline`, tanpa Docker/TCP) + fallback in-memory otomatis. |
| `[MODIFY]` | `lib/env.ts` | Akses terketik env Fase 1 (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, OAuth, Webhooks). |
| `[NEW]` | `.env.example` | Template seluruh env vars Fase 1 (Neon DB, Upstash Redis REST, OAuth, Webhooks). |
| `[NEW]` | `lib/guardrails/policy.ts` | Guardrail murni: Crisis Lock, Claim Lock, Opt-out Lock, WA 24h + template, Publish retry backoff. |
| `[MODIFY]` | `app/api/content/[id]/media-job/route.ts`, `components/features/studio-workspace.tsx` | Tambah `GET` polling & SSE status media job + pembaruan status di UI Studio. |
| `[NEW]` | `lib/oauth/providers.ts` | Konfigurasi OAuth 2.0 4 provider + state cookie anti-CSRF. |
| `[NEW]` | `app/api/publish/oauth/[provider]/start/route.ts`, `callback/route.ts` | Authorization Code Flow nyata + penyimpanan terenkripsi AES-256-GCM ke `oauth_tokens`. |
| `[NEW]` | `lib/publisher/linkedin-client.ts` | Adapter publikasi LinkedIn nyata (otomatis fallback simulasi berlabel bila token `_demo`). |
| `[MODIFY]` | `app/api/publish/route.ts`, `app/api/publish/retry/route.ts`, `components/features/oauth-vault-card.tsx` | Integrasi adapter LinkedIn, *exponential backoff* (`maxRetries = 3`), dan tombol OAuth redirect opsional di `/settings`. |
| `[NEW]` | `lib/webhooks/signature.ts` | Verifikasi HMAC-SHA256 `timingSafeEqual` untuk Meta & Email. |
| `[NEW]` | `app/api/webhooks/whatsapp/route.ts`, `app/api/webhooks/email/route.ts` | Receiver webhook masuk + deduplikasi `idempotency_key` + klasifikasi 3 tingkat. |
| `[MODIFY]` | `app/api/inbox/[id]/route.ts`, `app/api/approvals/[id]/decide/route.ts` | Tegakkan jendela 24 jam WA + pengecualian template pada balasan keluar. |
| `[MODIFY]` | `app/api/auth/{login,register,guest}/route.ts`, `app/api/leads/scrape/route.ts`, `app/api/campaigns/route.ts` | Pasang `checkRateLimit` & `checkGuestQuota`. |
| `[NEW]` | `lib/__tests__/{guardrails,rate-limit,webhooks,safe-scraper,oauth-flow,fact-invalidation}.test.ts` | Suite pengujian otomatis backend Fase 1. |

### `/agent`
- Belum diubah pada Fase 1; seluruh kontrak `execution_traces`, `approval_requests`, `oauth_tokens`, dan `publish_jobs` langsung kompatibel untuk Fase 2.

---

## 3. Dampak Skema Database & Validasi Zod

- **Database:** Tidak memerlukan perubahan/migrasi tabel PostgreSQL baru; seluruh kolom (`oauth_tokens`, `publish_jobs.idempotency_key`, `publish_jobs.retry_count`, `conversations.last_inbound_at`, `messages.idempotency_key`, `execution_traces`) sudah tersedia di `db/schema/`.
- **Validasi Zod:** Menambahkan skema validasi payload webhook WhatsApp & Email, parameter `provider` OAuth, serta opsi `templateName` pada balasan WhatsApp di luar jendela 24 jam.

---

## 4. Langkah Verifikasi

1. **Automated Tests & Build:**
   ```powershell
   bun run test
   bun run build
   ```
2. **Manual End-to-End:**
   - Uji proteksi sesi `proxy.ts` di jendela Incognito (`/dashboard` -> `/login?next=/dashboard`).
   - Uji `429` rate limiter pada percobaan login berulang.
   - Uji polling/SSE `GET /api/content/[id]/media-job` di Content Studio.
   - Uji `/api/publish/oauth/[provider]/start` & `callback` (verifikasi penolakan `state` tidak valid dan fallback jujur bila env belum terisi).
   - Uji `POST /api/webhooks/whatsapp` & `/email` (signature salah -> `401`, signature valid -> tersimpan terdeduplikasi; balasan WA di luar 24 jam tanpa template -> `409`).
   - Uji idempotency & *exponential backoff* di `/api/publish` dan `/api/publish/retry`.

