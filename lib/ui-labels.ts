const DRAFT_STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  on_hold: "Ditahan",
  ready: "Siap",
  scheduled: "Terjadwal",
  published: "Terbit",
};

const INFO_CHECK_LABELS: Record<string, string> = {
  verified: "Info cocok",
  stale: "Perlu diperbarui",
  unverified: "Belum dicek",
};

const FACT_CATEGORY_LABELS: Record<string, string> = {
  layanan: "Layanan",
  harga: "Harga",
  operasional: "Operasional",
  kontak: "Kontak",
  faq: "Pertanyaan Umum",
  aturan: "Aturan",
  profil: "Profil",
};

const FACT_KEY_LABELS: Record<string, string> = {
  paket_kargo_reguler: "Tarif Kirim Pulau Jawa",
  layanan_utama: "Layanan Utama",
  daftar_harga_utama: "Daftar Harga Utama",
  jam_operasional: "Jam Operasional",
  sla_operasional: "Standar Layanan",
  email_bisnis: "Email Bisnis",
  email_sales: "Email Penjualan",
  whatsapp_bisnis: "WhatsApp Bisnis",
};

const ACTIVITY_TOOL_LABELS: Record<string, string> = {
  get_brand_facts: "Membaca data bisnis",
  plan_campaign: "Menyusun rencana promosi",
  generate_asset: "Membuat draf konten",
  publish_post: "Menerbitkan postingan",
  find_leads: "Mencari kontak prospek",
  score_lead: "Menilai kecocokan calon klien",
  send_message: "Mengirim balasan pesan",
  analyze_performance: "Meringkas hasil promosi",
  check_claims: "Mengecek kecocokan info",
  trace_attribution: "Melacak sumber calon klien",
  review_draft: "Memeriksa kelayakan draf",
  propose_brand_rule: "Mengusulkan aturan gaya bahasa",
  pause_automation: "Mengubah status jeda darurat",
  daily_brief: "Menyiapkan ringkasan harian",
};

function toReadableTitle(raw: string): string {
  return raw
    .replace(/[_.-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatDraftStatus(status: string): string {
  return DRAFT_STATUS_LABELS[status] ?? toReadableTitle(status);
}

export function formatInfoCheckStatus(claimStatus: string): string {
  return INFO_CHECK_LABELS[claimStatus] ?? toReadableTitle(claimStatus);
}

export function formatFactCategoryLabel(category: string): string {
  return FACT_CATEGORY_LABELS[category] ?? toReadableTitle(category);
}

export function formatFactKeyLabel(key: string): string {
  return FACT_KEY_LABELS[key] ?? toReadableTitle(key);
}

export function formatActivityToolLabel(toolName: string): string {
  const direct = ACTIVITY_TOOL_LABELS[toolName];
  if (direct) {
    return direct;
  }

  const normalized = toolName.trim().toLowerCase();
  if (normalized.includes("crisis") || normalized.includes("pause")) {
    return "Mengubah status jeda darurat";
  }
  if (normalized.includes("oauth")) {
    return normalized.includes("revoke")
      ? "Memutus koneksi kanal"
      : "Menghubungkan akun kanal";
  }
  if (normalized.includes("fact")) {
    return "Memperbarui data bisnis";
  }
  if (normalized.includes("onboarding")) {
    return "Menyimpan profil awal bisnis";
  }
  if (normalized.includes("claim")) {
    return "Mengecek kecocokan info";
  }
  if (normalized.includes("publish")) {
    return "Menerbitkan postingan";
  }
  if (normalized.includes("lead")) {
    return "Memproses daftar prospek";
  }
  if (normalized.includes("inbox") || normalized.includes("message")) {
    return "Memproses pesan masuk";
  }

  return toReadableTitle(toolName);
}

export interface SelectOption {
  value: string;
  label: string;
}

export function toSelectItems<T extends SelectOption>(
  items: ReadonlyArray<T>,
): SelectOption[] {
  return items.map((item) => ({ value: item.value, label: item.label }));
}

export function formatDateId(
  iso: string | Date,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  },
): string {
  try {
    const date = typeof iso === "string" ? new Date(iso) : iso;
    if (Number.isNaN(date.getTime())) {
      return typeof iso === "string" ? iso : "";
    }
    return new Intl.DateTimeFormat("id-ID", options).format(date);
  } catch {
    return typeof iso === "string" ? iso : "";
  }
}

export function formatTimeWib(iso: string, fallback = ""): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return fallback;
    }
    const formatted = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }).format(date);
    return `${formatted.replace(":", ".")} WIB`;
  } catch {
    return fallback;
  }
}

