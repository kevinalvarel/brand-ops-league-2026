export interface ModuleSectionMeta {
  title: string;
  stage: string;
  description: string;
  plannedItems: string[];
}

export const MODULE_SECTIONS: Record<
  string,
  Record<string, ModuleSectionMeta>
> = {
  "brand-hub": {
    profile: {
      title: "Profil brand",
      stage: "Tahap 2",
      description:
        "Pengaturan nama, logo, bio, warna, dan gaya bahasa brand sebagai acuan konsistensi.",
      plannedItems: [
        "CRUD profil brand terisolasi per brand_id",
        "Impor fakta awal dari situs perusahaan melalui safe scraper",
        "Dukungan hapus seluruh data brand (UU PDP)",
      ],
    },
    facts: {
      title: "FAQ & fakta",
      stage: "Tahap 2",
      description:
        "Sumber kebenaran tunggal untuk produk, harga, SLA, FAQ, dan kontak dengan versi otomatis.",
      plannedItems: [
        "Setiap edit menaikkan version dan menyimpan source_url + updated_at",
        "Trigger invalidasi otomatis menandai draft_fact_links lama sebagai kedaluwarsa",
        "Draf terdampak otomatis ditahan ke on_hold dan masuk Panel Persetujuan",
      ],
    },
    consistency: {
      title: "Cek konsistensi",
      stage: "Tahap 2",
      description:
        "Deteksi perbedaan profil antarplatform dan penyedia teks salin cepat bila API tidak mengizinkan write.",
      plannedItems: [
        "Perbandingan bio, kontak, dan tautan antar kanal",
        "Tombol salin teks siap pakai untuk pembaruan manual",
      ],
    },
  },
  campaigns: {
    brief: {
      title: "Instruksi",
      stage: "Tahap P0B & Tahap 2",
      description:
        "Penyusunan tujuan kampanye B2B untuk dipecah oleh agen menjadi sub-tugas terstruktur.",
      plannedItems: [
        "Form instruksi kampanye dengan React Hook Form + Zod",
        "Orkestrasi plan_campaign ke service /agent (target <= 15 detik)",
      ],
    },
    plan: {
      title: "Rencana sub-tugas",
      stage: "Tahap 2",
      description:
        "Daftar sub-tugas konten dan prospek hasil perencanaan agen yang siap ditinjau sebelum eksekusi.",
      plannedItems: [
        "Tinjauan langkah kampanye sebelum disetujui di server",
        "Drawer execution trace pemanggilan tool agen",
      ],
    },
  },
  studio: {
    calendar: {
      title: "Kalender konten",
      stage: "Tahap 4",
      description:
        "Jadwal produksi dan penerbitan konten lintas kanal berdasarkan rencana kampanye.",
      plannedItems: [
        "Tampilan kalender draf beserta status kelayakan publikasi",
        "Penandaan otomatis draf on_hold saat fakta Brand Hub berubah",
      ],
    },
    assets: {
      title: "Caption & gambar",
      stage: "Tahap 4",
      description:
        "Editor caption dan pembuatan aset gambar asinkron melalui Redis worker.",
      plannedItems: [
        "Pembuatan caption berbasis fakta Brand Hub",
        "Status progres job queue gambar generatif secara real-time",
      ],
    },
    claims: {
      title: "Cek Klaim",
      stage: "Tahap 2 & Tahap 4",
      description:
        "Pemeriksaan setiap klaim pada draf agar bertatus bersumber, kedaluwarsa, atau tanpa_sumber.",
      plannedItems: [
        "Highlight klaim bermasalah langsung pada teks caption",
        "Kunci tombol terbit sebelum seluruh klaim terverifikasi",
      ],
    },
  },
  publisher: {
    preview: {
      title: "Pratinjau",
      stage: "Tahap 4",
      description:
        "Pratinjau tampilan konten per platform sebelum diterbitkan atau dijadwalkan.",
      plannedItems: [
        "Pratinjau caption, media, dan tautan atribusi /r/[code]",
        "Verifikasi ulang status persetujuan dan Cek Klaim",
      ],
    },
    schedule: {
      title: "Jadwal",
      stage: "Tahap 4",
      description:
        "Antrean unggahan terjadwal dengan idempotency key dan penanganan retry.",
      plannedItems: [
        "Idempotency key unik per draft_id untuk mencegah unggahan ganda",
        "Status unggahan dan alasan gagal yang jelas",
      ],
    },
    channels: {
      title: "Kanal terhubung",
      stage: "Tahap 4",
      description:
        "Koneksi OAuth 2.0 untuk 1 kanal sosial nyata memakai OAuth Token Vault AES-256-GCM.",
      plannedItems: [
        "Alur OAuth kanal sosial nyata",
        "Pencabutan token kapan saja dari vault",
      ],
    },
  },
  leads: {
    prospects: {
      title: "Prospek",
      stage: "Tahap 3",
      description:
        "Daftar perusahaan prospek beserta skor numerik, alasan terstruktur, dan draf outreach.",
      plannedItems: [
        "Ekstraksi kontak publik lewat safe scraper (robots.txt + anti-SSRF)",
        "Skor prospek dan draf pesan outreach berbasis fakta Brand Hub",
      ],
    },
    import: {
      title: "Impor CSV",
      stage: "Tahap 3",
      description:
        "Unggah daftar prospek dari file CSV dengan deduplikasi kontak otomatis di server.",
      plannedItems: [
        "Parser CSV dan validasi kolom kontak",
        "Deduplikasi email dan nomor telepon per brand_id",
      ],
    },
  },
  inbox: {
    threads: {
      title: "Percakapan",
      stage: "Tahap 3",
      description:
        "Inbox terpadu Email dan WhatsApp dengan klasifikasi 3 tingkat (Aman, Sensitif, Berisiko).",
      plannedItems: [
        "Balas otomatis pesan Aman berbasis brand_facts (<= 30 detik)",
        "Kepatuhan jendela 24 jam WhatsApp Business Platform",
      ],
    },
    escalations: {
      title: "Eskalasi",
      stage: "Tahap 3",
      description:
        "Antrean percakapan Sensitif dan Berisiko yang diteruskan ke manusia untuk ditangani.",
      plannedItems: [
        "Badge tingkat risiko dan sumber fakta pada draf balasan",
        "Tombol ambil alih percakapan dan matikan otomatisasi",
      ],
    },
    "opt-out": {
      title: "Opt-out",
      stage: "Tahap 3",
      description:
        "Daftar kontak yang memilih berhenti menerima pesan otomatis.",
      plannedItems: [
        "Penegakan server-side untuk menahan seluruh pesan ke kontak opt-out",
        "Riwayat perubahan status otomatisasi per thread",
      ],
    },
  },
  analytics: {
    attribution: {
      title: "Jejak konten ke transaksi",
      stage: "Tahap 5",
      description:
        "Pelacakan tautan berkode /r/[code] dari konten organik sampai status transaksi.",
      plannedItems: [
        "Statistik klik tautan berkode dan asal prospek",
        "Pembaruan status transaksi (open, won, lost)",
      ],
    },
    suggestions: {
      title: "Saran revisi",
      stage: "Tahap 5",
      description:
        "Ringkasan performa dan usulan revisi rencana kampanye berikutnya beserta dasarnya.",
      plannedItems: [
        "Perbandingan konten berbasis peluang dan transaksi nyata",
        "Saran revisi rencana dengan alasan terstruktur",
      ],
    },
  },
};

