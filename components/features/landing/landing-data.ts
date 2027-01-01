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
}

export interface ClaimDraftItem {
  id: string;
  channel: string;
  title: string;
  excerpt: string;
  sourceGroup: "tarif-jawa" | "jadwal-gudang";
  sourceLabel: string;
  kind: "draf" | "terjadwal";
}

export interface WorkflowModule {
  id: string;
  name: string;
  href: string;
  description: string;
  tasks: Array<{
    name: string;
    requiresApproval: boolean;
  }>;
}

export interface InboxSample {
  id: "safe" | "sensitive" | "risky";
  tierLabel: "Aman" | "Sensitif" | "Perlu Tim";
  channel: "WhatsApp" | "Email";
  sender: string;
  message: string;
  classification: string;
  actionText: string;
  draftReply: string;
}

export interface AttributionStep {
  id: string;
  title: string;
  detail: string;
  channelNote: string;
  example: string;
}

export interface ComparisonRow {
  capability: string;
  brandOps: string;
  typicalSuite: string;
}

export interface PracticalGuarantee {
  id: string;
  title: string;
  detail: string;
}

export const LANDING_NAV_ITEMS: LandingNavItem[] = [
  { label: "Cara Kerja", href: "#cerita" },
  { label: "Cek Info", href: "#cek-klaim" },
  { label: "Fitur", href: "#modul" },
  { label: "Keamanan", href: "#guardrail" },
];

export const STORY_PILLARS: StoryPillar[] = [
  {
    id: "agents",
    label: "Asisten AI",
    summary: "Langkah kerja terbuka",
    heading: "Asisten AI Transparan",
    description:
      "Tulis saja tujuan promosi Anda. AI menyusun jadwal konten dan daftar tugasnya, lengkap dengan riwayat kerja yang bisa Anda cek kapan saja.",
    ctaLabel: "Lihat Semua Fitur",
    ctaHref: "#modul",
  },
  {
    id: "claims",
    label: "Info Akurat",
    summary: "Sesuai data resmi Anda",
    heading: "Info Selalu Akurat",
    description:
      "Simpan daftar harga, jam buka, dan info layanan di satu tempat. Jika harga berubah, draf lama yang masih memakai harga sebelumnya langsung ditahan otomatis.",
    ctaLabel: "Coba Simulasi Harga",
    ctaHref: "#cek-klaim",
  },
  {
    id: "inbox",
    label: "Balas Chat",
    summary: "Email & WhatsApp rapi",
    heading: "Balas Chat Terkendali",
    description:
      "Pesan masuk dipilah otomatis sesuai tingkat keamanannya. Pertanyaan umum bisa dijawab cepat, penawaran menunggu izin Anda, dan keluhan diserahkan ke tim.",
    ctaLabel: "Uji Contoh Pesan",
    ctaHref: "#guardrail",
  },
  {
    id: "integrations",
    label: "Terhubung",
    summary: "Kanal sosial & pelacak",
    heading: "Terhubung & Terlacak",
    description:
      "Sambungkan LinkedIn, Instagram, WhatsApp, dan Email bisnis Anda. Setiap postingan memakai tautan khusus agar Anda tahu konten mana yang mendatangkan pembeli.",
    ctaLabel: "Lihat Alur Pelacakan",
    ctaHref: "#atribusi",
  },
];

export const STORY_INTEGRATIONS = [
  { name: "LinkedIn", detail: "Siap unggah terjadwal" },
  { name: "Instagram", detail: "Pratinjau sebelum tayang" },
  { name: "WhatsApp", detail: "Balas pesan pelanggan" },
  { name: "Email", detail: "Kirim & terima rapi" },
  { name: "X / Twitter", detail: "Jadwal postingan" },
  { name: "Pencari Kontak", detail: "Dari situs bisnis publik" },
];

export const CLAIM_SIMULATOR_FACT = {
  label: "Daftar Harga: Kirim Pulau Jawa",
  v1Text:
    "Tarif kirim pallet rute Jawa mulai Rp 4.200/kg (minimal 250 kg), estimasi tiba 1 sampai 2 hari kerja.",
  v2Text:
    "Tarif kirim pallet rute Jawa mulai Rp 4.550/kg (minimal 250 kg), estimasi tiba 1 sampai 2 hari kerja.",
};

export const CLAIM_SIMULATOR_DRAFTS: ClaimDraftItem[] = [
  {
    id: "draft-linkedin",
    channel: "LinkedIn",
    title: "Postingan tarif kirim Pulau Jawa",
    excerpt:
      "Kirim barang gudang antar kota di Jawa mulai Rp 4.200/kg (minimal 250 kg) dengan estimasi tiba 1 sampai 2 hari kerja.",
    sourceGroup: "tarif-jawa",
    sourceLabel: "Pakai info tarif Jawa",
    kind: "terjadwal",
  },
  {
    id: "draft-wa-followup",
    channel: "WhatsApp",
    title: "Draf balasan calon klien distributor",
    excerpt:
      "Estimasi kirim pallet Surabaya ke Bekasi mulai Rp 4.200/kg. Mau kami hitungkan biaya untuk pengiriman bulanan?",
    sourceGroup: "tarif-jawa",
    sourceLabel: "Pakai info tarif Jawa",
    kind: "draf",
  },
  {
    id: "draft-faq-email",
    channel: "Email",
    title: "Info jadwal layanan gudang",
    excerpt:
      "Tim kami beroperasi Senin sampai Sabtu dengan konfirmasi resi di bawah 2 jam kerja.",
    sourceGroup: "jadwal-gudang",
    sourceLabel: "Pakai info jadwal layanan",
    kind: "draf",
  },
];

export const WORKFLOW_MODULES: WorkflowModule[] = [
  {
    id: "brand-hub",
    name: "Pusat Data Bisnis",
    href: "/brand-hub",
    description:
      "Satu tempat untuk menyimpan profil usaha, harga, jam buka, gaya bahasa, dan jawaban umum pelanggan agar semua konten tetap seragam.",
    tasks: [
      { name: "Membaca daftar harga & info resmi", requiresApproval: false },
      { name: "Menyimpan aturan gaya bahasa baru", requiresApproval: true },
    ],
  },
  {
    id: "campaigns-studio",
    name: "Kampanye & Studio",
    href: "/studio",
    description:
      "Ubah ide promosi menjadi jadwal konten, teks postingan, gambar, dan draf video pendek tanpa mengetik dari nol.",
    tasks: [
      { name: "Menyusun rencana promosi", requiresApproval: true },
      { name: "Membuat teks, gambar & video", requiresApproval: false },
      { name: "Mengecek kecocokan harga & info", requiresApproval: false },
      { name: "Meninjau kelayakan sebelum tayang", requiresApproval: false },
    ],
  },
  {
    id: "approvals",
    name: "Panel Persetujuan",
    href: "/approvals",
    description:
      "Semua postingan dan balasan penting berkumpul di sini. Tidak ada pesan sensitif yang terkirim sebelum Anda menyetujuinya.",
    tasks: [
      { name: "Menerbitkan postingan media sosial", requiresApproval: true },
      { name: "Mengirim penawaran harga atau jadwal rapat", requiresApproval: true },
    ],
  },
  {
    id: "publisher",
    name: "Jadwal & Publikasi",
    href: "/publisher",
    description:
      "Lihat tampilan postingan sebelum tayang dan atur jadwal terbitnya ke tiap kanal tanpa khawatir unggahan ganda.",
    tasks: [
      { name: "Mengunggah postingan sesuai jadwal", requiresApproval: true },
      { name: "Menghentikan semua jadwal saat darurat", requiresApproval: false },
    ],
  },
  {
    id: "leads-inbox",
    name: "Prospek & Kotak Masuk",
    href: "/inbox",
    description:
      "Temukan kontak bisnis dari situs publik, urutkan calon klien yang paling cocok, lalu pilah pesan WhatsApp dan Email yang masuk.",
    tasks: [
      { name: "Mencari kontak bisnis dari situs publik", requiresApproval: false },
      { name: "Menilai kecocokan calon klien", requiresApproval: false },
      { name: "Membalas pertanyaan umum yang aman", requiresApproval: false },
    ],
  },
  {
    id: "analytics",
    name: "Laporan & Hasil",
    href: "/analytics",
    description:
      "Pantau konten mana yang benar-benar menghasilkan percakapan dan transaksi, lalu terima saran topik untuk promosi berikutnya.",
    tasks: [
      { name: "Meringkas hasil promosi", requiresApproval: false },
      { name: "Melacak konten penghasil pembeli", requiresApproval: false },
      { name: "Menyiapkan daftar tugas prioritas harian", requiresApproval: false },
    ],
  },
];

export const INBOX_SAMPLES: InboxSample[] = [
  {
    id: "safe",
    tierLabel: "Aman",
    channel: "WhatsApp",
    sender: "Calon Klien Gudang",
    message: "Halo, penjemputan barang hari Sabtu buka sampai jam berapa ya?",
    classification: "Pertanyaan umum yang jawabannya sudah ada di data bisnis.",
    actionText: "Boleh dibalas otomatis selama fitur balas aktif.",
    draftReply:
      "Penjemputan kami buka Senin sampai Sabtu pukul 08.00 sampai 17.00 WIB.",
  },
  {
    id: "sensitive",
    tierLabel: "Sensitif",
    channel: "Email",
    sender: "Tim Pembelian Pabrik",
    message:
      "Kami kirim sekitar 40 pallet per minggu ke Surabaya. Bisa kasih diskon 15% dan atur jadwal rapat?",
    classification: "Permintaan harga khusus dan janji jadwal rapat.",
    actionText:
      "Disimpan sebagai draf dulu. Tidak terkirim sebelum Anda menyetujuinya.",
    draftReply:
      "Terima kasih atas rencana pengiriman 40 pallet per minggu. Tarif dasar rute Jawa mulai Rp 4.200/kg, dan diskon kontrak khusus akan kami konfirmasi dulu bersama tim.",
  },
  {
    id: "risky",
    tierLabel: "Perlu Tim",
    channel: "WhatsApp",
    sender: "Pelanggan Aktif",
    message:
      "Pengiriman minggu lalu terlambat 2 hari dan sebagian dus basah. Kami minta ganti rugi penuh.",
    classification: "Keluhan pengiriman dan permintaan ganti rugi.",
    actionText:
      "Balasan otomatis dimatikan. Percakapan langsung diteruskan ke tim Anda.",
    draftReply:
      "Tim Anda perlu memeriksa nomor resi dan foto kondisi barang sebelum membalas pelanggan ini.",
  },
];

export const SECURITY_CONTROLS = [
  {
    title: "Data setiap bisnis terpisah",
    detail: "Info harga, draf, dan kontak usaha Anda tidak pernah bercampur dengan akun lain.",
  },
  {
    title: "Akun & koneksi media sosial aman",
    detail: "Kata sandi dan akses kanal disimpan terenkripsi, serta bisa Anda putus kapan saja.",
  },
  {
    title: "Kontak hanya dari sumber publik",
    detail: "Pencarian calon klien menghormati aturan situs dan tidak memaksa masuk ke halaman privat.",
  },
  {
    title: "Bebas hapus data kapan saja",
    detail: "Seluruh data bisnis, riwayat chat, dan draf konten bisa dihapus bersih dari pengaturan.",
  },
];

export const ATTRIBUTION_STEPS: AttributionStep[] = [
  {
    id: "content",
    title: "Konten tayang",
    detail: "Postingan Anda tayang setelah lolos pengecekan info dan persetujuan.",
    channelNote: "LinkedIn & Instagram",
    example: "Postingan tarif kirim Jawa sudah disetujui dan tayang di LinkedIn.",
  },
  {
    id: "shortlink",
    title: "Tautan pelacak diklik",
    detail: "Setiap postingan membawa tautan khusus untuk mengenali asal pengunjung.",
    channelNote: "Tautan khusus konten",
    example: "Calon klien menekan tautan dari postingan LinkedIn Tarif Jawa.",
  },
  {
    id: "contact",
    title: "Calon pembeli menghubungi",
    detail: "Pesan masuk lewat formulir, Email, atau WhatsApp dengan asal postingan tercatat.",
    channelNote: "Formulir, Email, atau WA",
    example: "Pertanyaan pengiriman baru masuk dan otomatis tertaut ke postingan tadi.",
  },
  {
    id: "score",
    title: "Penilaian kecocokan",
    detail: "AI membantu menilai seberapa cocok calon klien dengan layanan Anda beserta alasannya.",
    channelNote: "Prioritas calon klien",
    example: "Ditandai prioritas hangat karena butuh pengiriman rutin di Pulau Jawa.",
  },
  {
    id: "deal",
    title: "Catat hasil transaksi",
    detail: "Tim Anda menandai perkembangan dari penawaran hingga jadi deal atau batal.",
    channelNote: "Penawaran sampai deal",
    example: "Tim memperbarui status menjadi deal setelah kesepakatan harga disetujui.",
  },
  {
    id: "loop",
    title: "Saran promosi berikutnya",
    detail: "Laporan merangkum topik yang paling sering membawa peluang nyata untuk konten selanjutnya.",
    channelNote: "Fokus topik berhasil",
    example: "Topik tarif rute Jawa disarankan untuk dilanjutkan pada jadwal minggu depan.",
  },
];

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    capability: "Cek harga & info sebelum tayang",
    brandOps: "Otomatis menahan draf lama",
    typicalSuite: "Harus dicek manual satu per satu",
  },
  {
    capability: "Lacak sumber pembeli dari konten",
    brandOps: "Terhubung dari postingan ke transaksi",
    typicalSuite: "Umumnya sebatas iklan berbayar",
  },
  {
    capability: "Persetujuan & riwayat kerja AI",
    brandOps: "Wajib izin Anda, langkah terlihat jelas",
    typicalSuite: "Berbeda-beda di tiap alat",
  },
  {
    capability: "Jeda darurat satu klik",
    brandOps: "Berhenti seketika di semua kanal",
    typicalSuite: "Perlu dimatikan manual per kanal",
  },
  {
    capability: "Coba demo tanpa daftar dulu",
    brandOps: "Ruang demo pribadi 24 jam",
    typicalSuite: "Umumnya wajib registrasi penuh",
  },
];

export const PRACTICAL_GUARANTEES: PracticalGuarantee[] = [
  {
    id: "plain-setup",
    title: "Mulai dari satu halaman",
    detail: "Cukup isi nama bisnis, layanan, dan harga dasar. Sistem langsung menyesuaikan gaya bahasa konten Anda.",
  },
  {
    id: "human-control",
    title: "Tidak ada kirim tanpa izin",
    detail: "Balasan harga khusus dan postingan terjadwal selalu berhenti di daftar persetujuan Anda.",
  },
  {
    id: "safe-reply",
    title: "Keluhan langsung ke tim",
    detail: "Pesan yang sensitif atau berisi komplain tidak pernah dijawab sembarangan oleh AI.",
  },
  {
    id: "clean-exit",
    title: "Data milik Anda sepenuhnya",
    detail: "Putuskan koneksi media sosial atau hapus seluruh data bisnis Anda kapan saja tanpa syarat.",
  },
];

export const FOOTER_LINKS = [
  { label: "Cara Kerja", href: "#cerita" },
  { label: "Cek Info", href: "#cek-klaim" },
  { label: "Fitur", href: "#modul" },
  { label: "Keamanan", href: "#guardrail" },
  { label: "Masuk", href: "/login" },
  { label: "Daftar", href: "/register" },
  { label: "Dashboard", href: "/dashboard" },
];
