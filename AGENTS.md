<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

## BrandOps Project Rules

### 1. Wajib Membaca Dokumentasi (`docs/`)

Sebelum membuat rencana, mengubah arsitektur, atau menulis kode, agent **wajib membaca dokumen yang relevan di folder `docs/`**:

- `docs/PRD.md` — acuan kebutuhan produk, planning `P0`/`P1`, metrik keberhasilan, dan aturan guardrail.
- `docs/ARCHITECTURE.md` — acuan arsitektur monorepo hybrid (Next.js App Router + `/agent` Python FastAPI), tech stack (`shadcn/ui` Base UI, React Hook Form + Zod, Drizzle ORM, Neon Serverless PostgreSQL), skema database, dan kontrak keamanan.
- `docs/roadmap.md` — tahapan pengembangan serta pemetaan tanggung jawab antara Next.js (`app/api/*`) dan `/agent`.
- `docs/plan/` — periksa rencana yang sudah ada sebelum membuat rencana atau implementasi baru agar tetap konsisten.

### 2. Aturan Penyimpanan Plan (`docs/plan/`)

Setiap hasil _planning_ / _implementation plan_ **wajib disimpan di `docs/plan/`** dengan aturan penamaan berikut:

- **Format:** `<planning>-<nama-planning>.md` (huruf kecil, _kebab-case_).
- **Prefix prioritas:** gunakan `p0-` untuk pekerjaan P0 (wajib demo) dan `p1-` untuk pekerjaan P1 (setelah P0 stabil), mengacu pada `docs/PRD.md`.
- **Contoh:**
  - `docs/plan/p0-setup-monorepo-drizzle-neon.md`
  - `docs/plan/p1-brand-hub-cek-klaim.md`
  - `docs/plan/p2-uji-sebelum-terbit.md`
- Setiap plan harus mencantumkan ruang lingkup, file yang akan dibuat/diubah (membedakan root Next.js dan `/agent`), dampak skema database/validasi Zod, serta langkah verifikasi.

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, code comments, or a pixel clone from a reference, read these installed skill files directly (use these paths even if a same-named global skill exists):
- Core filter, UI, copy, or code comments: `antislop`: `.agents/skills/antislop/SKILL.md`
- UI / visual: `antislop-ui`: `.agents/skills/antislop-ui/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.agents/skills/antislop-layoutmobile/SKILL.md`
- Code comments: `antislop-code`: `.agents/skills/antislop-code/SKILL.md`
Before starting UI, web, copy, or code comment work, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice. For a task with no UI, copy, interface, or comment surface, do not load or apply antislop and do not ask the mode question.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->
