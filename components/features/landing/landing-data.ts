export interface LandingNavItem {
  label: string;
  href: `#${string}`;
}

export interface StoryPillar {
  id: "agents" | "claims" | "inbox" | "integrations";
  label: string;
  summary: string;
  heading: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  toolChips: string[];
}

export interface ClaimDraftItem {
  id: string;
  channel: string;
  title: string;
  excerpt: string;
  factKey: string;
  boundVersion: "v1";
  kind: "draf" | "terjadwal";
}

export interface WorkflowModule {
  id: string;
  name: string;
  href: string;
  job: string;
  outcome: string;
  tools: Array<{
    name: string;
    requiresApproval: boolean;
  }>;
}

export interface InboxSample {
  id: "safe" | "sensitive" | "risky";
  tierLabel: "Aman" | "Sensitif" | "Berisiko";
  channel: "WhatsApp" | "Email";
  sender: string;
  message: string;
  classification: string;
  serverAction: string;
  draftReply: string;
  windowNote: string;
}

export interface AttributionStep {
  id: string;
  title: string;
  detail: string;
  artifact: string;
}

export interface ComparisonRow {
  capability: string;
  brandOps: string;
  typicalSuite: string;
  note: string;
}

export interface ArchitectureLayer {
  id: string;
  layer: string;
  stack: string;
  role: string;
}

export const LANDING_NAV_ITEMS: LandingNavItem[] = [
  { label: "Cara Kerja", href: "#cerita" },
  { label: "Cek Klaim", href: "#cek-klaim" },
  { label: "Modul", href: "#modul" },
  { label: "Guardrail", href: "#guardrail" },
];

export const STORY_PILLARS: StoryPillar[] = [
  {
    id: "agents",
    label: "Agen AI & Trace",
    summary: "Gemini native & jejak audit",
    heading: "Agen AI & Trace",
    description:
      "Instruksi kampanye dipecah langsung oleh Gemini API di server Next.js menjadi sub-tugas terstruktur. Setiap pemanggilan tool tercatat di Execution Trace sehingga Anda tahu persis dasar keputusan agen.",
    ctaLabel: "Lihat Siklus Modul",
    ctaHref: "#modul",
    toolChips: ["plan_campaign", "generate_asset", "review_draft"],
  },
  {
    id: "claims",
    label: "Klaim Berbukti",
    summary: "Terikat versi Brand Hub",
    heading: "Klaim Berbukti",
    description:
      "Harga, SLA pengiriman, dan FAQ dikelola terpusat di Brand Hub. Setiap draf menyimpan nomor versi fakta yang dipakai, lalu otomatis ditahan bila fakta sumber berubah.",
    ctaLabel: "Coba Simulator Klaim",
    ctaHref: "#cek-klaim",
    toolChips: ["get_brand_facts", "check_claims", "propose_brand_rule"],
  },
  {
    id: "inbox",
    label: "Inbox 3 Tingkat",
    summary: "Email & WhatsApp terkendali",
    heading: "Inbox 3 Tingkat",
    description:
      "Pesan masuk diklasifikasikan ke tingkat Aman, Sensitif, atau Berisiko. Pertanyaan FAQ dapat dibalas sesuai aturan, penawaran menunggu persetujuan, dan komplain diteruskan ke manusia.",
    ctaLabel: "Uji Klasifikasi Pesan",
    ctaHref: "#guardrail",
    toolChips: ["send_message", "pause_automation", "jendela 24 jam WA"],
  },
  {
    id: "integrations",
    label: "Integrasi & Atribusi",
    summary: "OAuth, Scraper, /r/[code]",
    heading: "Integrasi & Atribusi",
    description:
      "Terhubung dengan OAuth 2.0 (LinkedIn, X, Instagram, Meta, Google), Resend, WhatsApp Cloud API, dan layanan Python Safe Scraper khusus. Tautan berkode mengikat konten ke transaksi.",
    ctaLabel: "Lihat Alur Atribusi",
    ctaHref: "#atribusi",
    toolChips: ["OAuth AES-256-GCM", "Safe Scraper", "trace_attribution"],
  },
];

export const STORY_INTEGRATIONS = [
  { name: "LinkedIn", detail: "OAuth 2.0 publikasi" },
  { name: "Instagram", detail: "Graph API pratinjau" },
  { name: "WhatsApp", detail: "Business Cloud 24 jam" },
  { name: "Email", detail: "Webhook & Resend" },
  { name: "X / Twitter", detail: "PKCE OAuth 2.0" },
  { name: "Safe Scraper", detail: "Anti-SSRF & robots.txt" },
];

export const CLAIM_SIMULATOR_FACT = {
  brand: "NusaLogistik B2B (Data Sintetis)",
  factKey: "brand_facts: paket_kargo_reguler",
  v1Price: "Rp 4.200/kg",
  v2Price: "Rp 4.550/kg",
  v1Text:
    "Biaya distribusi pallet rute Jawa mulai Rp 4.200/kg (minimal 250 kg) dengan estimasi tiba 24 sampai 48 jam kerja.",
  v2Text:
    "Biaya distribusi pallet rute Jawa mulai Rp 4.550/kg (minimal 250 kg) dengan estimasi tiba 24 sampai 48 jam kerja.",
};

export const CLAIM_SIMULATOR_DRAFTS: ClaimDraftItem[] = [
  {
    id: "draft-linkedin",
    channel: "LinkedIn",
    title: "Post edukasi tarif pallet koridor Jawa",
    excerpt:
      "Rencanakan pengiriman gudang Anda dengan tarif mulai Rp 4.200/kg (min. 250 kg) dan SLA tiba 24 sampai 48 jam kerja.",
    factKey: "paket_kargo_reguler",
    boundVersion: "v1",
    kind: "terjadwal",
  },
  {
    id: "draft-wa-followup",
    channel: "WhatsApp",
    title: "Draf tindak lanjut prospek distributor",
    excerpt:
      "Estimasi pengiriman pallet Surabaya ke Bekasi mulai Rp 4.200/kg. Mau kami buatkan hitungan volume bulanan?",
    factKey: "paket_kargo_reguler",
    boundVersion: "v1",
    kind: "draf",
  },
  {
    id: "draft-faq-email",
    channel: "Email",
    title: "Ringkasan layanan SLA gudang",
    excerpt:
      "Armada kami beroperasi Senin sampai Sabtu dengan SLA konfirmasi resi di bawah 2 jam kerja.",
    factKey: "sla_operasional",
    boundVersion: "v1",
    kind: "draf",
  },
];

export const WORKFLOW_MODULES: WorkflowModule[] = [
  {
    id: "brand-hub",
    name: "Brand Hub",
    href: "/brand-hub",
    job: "Menjadi sumber kebenaran tunggal untuk profil, warna, gaya bahasa, harga, SLA, dan FAQ.",
    outcome:
      "Setiap fakta menyimpan sumber, tanggal pembaruan, dan nomor versi yang menjadi acuan agen.",
    tools: [
      { name: "get_brand_facts", requiresApproval: false },
      { name: "propose_brand_rule", requiresApproval: true },
    ],
  },
  {
    id: "campaigns-studio",
    name: "Kampanye & Content Studio",
    href: "/studio",
    job: "Mengubah brief menjadi rencana sub-tugas, kalender konten, caption, visual, dan draf video.",
    outcome:
      "Klaim tanpa sumber langsung ditandai sebelum masuk antrean terbit. Tersedia juga Uji Sebelum Terbit.",
    tools: [
      { name: "plan_campaign", requiresApproval: true },
      { name: "generate_asset", requiresApproval: false },
      { name: "check_claims", requiresApproval: false },
      { name: "review_draft", requiresApproval: false },
    ],
  },
  {
    id: "approvals",
    name: "Panel Persetujuan",
    href: "/approvals",
    job: "Gerbang server-side terpusat bagi seluruh aksi berisiko tinggi sebelum menyentuh pelanggan.",
    outcome:
      "Keputusan setuju, sunting, atau tolak diperiksa langsung oleh kode server dan PostgreSQL, bukan model AI.",
    tools: [
      { name: "publish_post", requiresApproval: true },
      { name: "send_message (sensitif)", requiresApproval: true },
    ],
  },
  {
    id: "publisher",
    name: "Publisher",
    href: "/publisher",
    job: "Menampilkan pratinjau per kanal dan mengelola jadwal unggah dengan idempotency key.",
    outcome:
      "Mencegah unggahan ganda saat retry dan menampilkan alasan gagal secara transparan per kanal.",
    tools: [
      { name: "publish_post", requiresApproval: true },
      { name: "pause_automation", requiresApproval: false },
    ],
  },
  {
    id: "leads-inbox",
    name: "Lead Finder & Inbox Agent",
    href: "/inbox",
    job: "Mencari kontak bisnis publik secara aman, memberi skor prospek, lalu mengklasifikasi pesan masuk.",
    outcome:
      "Menghormati robots.txt, mengisolasi prompt injection sebagai data mentah, dan memisahkan tiga tingkat risiko pesan.",
    tools: [
      { name: "find_leads", requiresApproval: false },
      { name: "score_lead", requiresApproval: false },
      { name: "send_message (aman)", requiresApproval: false },
    ],
  },
  {
    id: "analytics",
    name: "Analytics & Atribusi",
    href: "/analytics",
    job: "Menghubungkan konten organik ke klik, percakapan, prospek, dan status transaksi.",
    outcome:
      "Memberikan saran revisi kampanye berikutnya berdasarkan peluang nyata, bukan angka suka semata.",
    tools: [
      { name: "analyze_performance", requiresApproval: false },
      { name: "trace_attribution", requiresApproval: false },
      { name: "daily_brief", requiresApproval: false },
    ],
  },
];

export const INBOX_SAMPLES: InboxSample[] = [
  {
    id: "safe",
    tierLabel: "Aman",
    channel: "WhatsApp",
    sender: "Calon Klien Gudang",
    message: "Halo, jam operasional penjemputan pallet hari Sabtu sampai jam berapa ya?",
    classification: "FAQ operasional yang cocok penuh dengan Brand Hub.",
    serverAction: "Boleh dibalas otomatis bila aturan balas aktif dan tidak sedang jeda krisis.",
    draftReply:
      "Jam operasional penjemputan NusaLogistik B2B adalah Senin sampai Sabtu pukul 08.00 sampai 17.00 WIB. (Sumber: brand_facts.jam_operasional v1)",
    windowNote: "Masih dalam jendela 24 jam pesan pelanggan WhatsApp.",
  },
  {
    id: "sensitive",
    tierLabel: "Sensitif",
    channel: "Email",
    sender: "Tim Procurement Manufaktur",
    message:
      "Kami kirim sekitar 40 pallet per minggu rute Bekasi ke Surabaya. Bisa ajukan diskon kontrak 15% dan jadwalkan meeting?",
    classification: "Negosiasi harga khusus dan komitmen jadwal rapat.",
    serverAction: "Disimpan sebagai draf di Panel Persetujuan. Tidak dikirim sebelum manusia menyetujui.",
    draftReply:
      "Terima kasih atas rencana pengiriman 40 pallet per minggu. Tarif dasar rute Jawa mulai Rp 4.200/kg (min. 250 kg); pengajuan harga kontrak khusus akan kami konfirmasikan bersama tim komersial sebelum jadwal rapat.",
    windowNote: "Wajib melewati persetujuan manusia di server sebelum dikirim.",
  },
  {
    id: "risky",
    tierLabel: "Berisiko",
    channel: "WhatsApp",
    sender: "Pelanggan Aktif",
    message:
      "Pengiriman minggu lalu terlambat 2 hari dan sebagian dus basah. Kami minta kompensasi penuh atau akan kami proses secara hukum.",
    classification: "Komplain layanan, tuntutan ganti rugi, dan risiko hukum.",
    serverAction: "Balas otomatis diblokir. Percakapan langsung dieskalasi ke tim manusia.",
    draftReply:
      "Otomatisasi dihentikan untuk percakapan ini. Tim manusia perlu memverifikasi nomor resi dan foto barang terlebih dahulu.",
    windowNote: "Eskalasi wajib dengan log audit dan penanda belum ditangani.",
  },
];

export const SECURITY_CONTROLS = [
  {
    title: "Enkripsi password & sesi server",
    detail: "Hash bcrypt (cost 12) lewat bcryptjs, cookie HttpOnly SameSite Lax, dan proxy guard Next.js 16.",
  },
  {
    title: "OAuth Token Vault",
    detail: "Token kanal disimpan terenkripsi AES-256-GCM di PostgreSQL dan dapat dicabut kapan saja.",
  },
  {
    title: "Safe Scraper anti-SSRF",
    detail: "Validasi DNS lokal/privat, batas ukuran respons, dan pemeriksaan robots.txt di layanan Python /scraper.",
  },
  {
    title: "Isolasi Prompt Injection & UU PDP",
    detail: "Isi situs hasil scraping dan pesan masuk diperlakukan sebagai data mentah. Hapus total data tersedia per brand.",
  },
];

export const ATTRIBUTION_STEPS: AttributionStep[] = [
  {
    id: "content",
    title: "Konten terbit",
    detail: "Post LinkedIn tarif kargo Jawa yang sudah lolos Cek Klaim dan persetujuan manusia.",
    artifact: "content_drafts",
  },
  {
    id: "shortlink",
    title: "Tautan berkode",
    detail: "Setiap kanal membawa tautan /r/[code] yang mencatat klik atribusi di server.",
    artifact: "/r/[code]",
  },
  {
    id: "contact",
    title: "Formulir atau Inbox",
    detail: "Prospek masuk melalui /kontak/[code], email, atau WhatsApp dengan sumber tercatat.",
    artifact: "/kontak/[code]",
  },
  {
    id: "score",
    title: "Skor prospek",
    detail: "Agen menilai kecocokan profil klien ideal beserta alasan yang bisa diaudit.",
    artifact: "score_lead",
  },
  {
    id: "deal",
    title: "Status transaksi",
    detail: "Pengguna menandai progres penawaran, berhasil, atau batal secara eksplisit.",
    artifact: "deals",
  },
  {
    id: "loop",
    title: "Saran revisi",
    detail: "Analytics merangkum konten mana yang menghasilkan peluang nyata untuk kampanye berikut.",
    artifact: "analyze_performance",
  },
];

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    capability: "Cek klaim terhadap fakta brand",
    brandOps: "Tersedia (berversi)",
    typicalSuite: "Tidak disorot",
    note: "Mengubah satu harga di Brand Hub otomatis menahan draf dan jadwal terkait.",
  },
  {
    capability: "Jejak konten organik ke transaksi",
    brandOps: "Tersedia (/r/[code])",
    typicalSuite: "Umumnya fokus iklan berbayar",
    note: "Menghubungkan konten edukasi B2B ke klik, prospek, dan status transaksi.",
  },
  {
    capability: "Persetujuan server-side & audit trace",
    brandOps: "Wajib di server",
    typicalSuite: "Bervariasi per alat",
    note: "Keputusan izin diperiksa kode backend, setiap tool call terekam di Execution Trace.",
  },
  {
    capability: "Tombol Krisis satu klik",
    brandOps: "Tersedia",
    typicalSuite: "Pengaturan manual per kanal",
    note: "Menahan seluruh jadwal unggah, outreach, dan balasan otomatis dalam satu kontrol.",
  },
  {
    capability: "Mode tamu terisolasi untuk evaluasi",
    brandOps: "Salinan DB 24 jam",
    typicalSuite: "Umumnya wajib kartu / daftar",
    note: "Pengunjung mencoba data sintetis NusaLogistik B2B tanpa memengaruhi akun lain.",
  },
];

export const ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: "web-agents",
    layer: "Web App, Guardrail & AI Agents",
    stack: "Next.js 16 (App Router) · TypeScript · Gemini API",
    role: "UI, autentikasi, Panel Persetujuan, orkestrasi tool AI native, dan Execution Trace.",
  },
  {
    id: "scraper",
    layer: "Layanan Safe Scraping Khusus",
    stack: "Python 3.12+ · FastAPI · Pydantic",
    role: "Terpisah di /scraper untuk validasi DNS anti-SSRF, robots.txt, dan ekstraksi kontak publik.",
  },
  {
    id: "database",
    layer: "Database Relasional",
    stack: "Neon Serverless PostgreSQL · Drizzle ORM",
    role: "Menyimpan fakta berversi, sesi, persetujuan, atribusi, dan isolasi per brand.",
  },
  {
    id: "redis",
    layer: "Rate Limit & Status Job",
    stack: "Upstash Redis Serverless (REST)",
    role: "Pembatasan laju request, kuota mode tamu, dan status antrean pembuatan media.",
  },
];

export const FOOTER_LINKS = [
  { label: "Cara Kerja", href: "#cerita" },
  { label: "Cek Klaim", href: "#cek-klaim" },
  { label: "Modul", href: "#modul" },
  { label: "Guardrail", href: "#guardrail" },
  { label: "Masuk", href: "/login" },
  { label: "Daftar", href: "/register" },
  { label: "Dashboard", href: "/dashboard" },
];

