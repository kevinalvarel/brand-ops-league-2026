# Plan P2: AI Agent Thinking (`ThinkingSteps`) & Generative Image UX (`ImageGeneration`)

> **Komponen Referensi:** [thinking-step.tsx](../../components/features/thinking-step.tsx) · [thinking-steps-step.tsx](../../components/features/thinking-steps-step.tsx) · [use-thinking.ts](../../hooks/use-thinking.ts) · [generating-image.tsx](../../components/features/generating-image.tsx)  
> **Prioritas:** `P2` (Peningkatan UX loading/thinking seluruh aksi AI Agent dan visual generatif Content Studio).

---

## 1. Tujuan & Ruang Lingkup

1. **Utilitas & Komponen `ImageGeneration` di Content Studio:**
   - Menambahkan `components/ui/image-generation-utils/ease.ts` dan `components/ui/image-generation-utils/use-hover-capable.ts`.
   - Melokalisasi status dan tombol retry pada `components/features/generating-image.tsx`, lalu menghubungkannya ke bagian Aset Visual Generatif di `components/features/studio-workspace.tsx`.
2. **Penyesuaian `useThinking` & `ThinkingSteps` untuk Real Async AI Calls:**
   - Mendukung prop `active?: boolean` agar progres tahapan berjalan sinkron dengan request API nyata (menahan langkah terakhir hingga respons tiba) dan menghitung durasi nyata.
   - Menggunakan aksen terracotta `#C45D3E` selaras dengan palet *warm cream* BrandOps serta label bahasa Indonesia.
3. **Pemasangan Selektif pada Halaman AI Multi-Langkah:**
   - Memasang `<ThinkingSteps />` di Kampanye (`plan_campaign`), Content Studio (`check_claims`, `variations`, `review_draft`, `video`), Lead Finder (`discover`, `scrape`), Analytics (`analyze_performance`, `content_ideas`), Onboarding & Brand Hub (`extract-url`, `brand-rules`), dan Inbox (`simulate`).
   - Aksi singkat non-multi-langkah (Impor CSV, persetujuan, kirim balasan, outreach) tetap memakai indikator tombol ringkas agar tidak dipaksakan.

---

## 2. Verifikasi

- `bun run test`
- `npx eslint` pada seluruh file utilitas, komponen thinking/image, dan komponen workspace yang dimodifikasi
- `bun run build`

