import { describe, expect, it } from "vitest";

import {
  formatActivityToolLabel,
  formatDraftStatus,
  formatFactCategoryLabel,
  formatFactKeyLabel,
  formatInfoCheckStatus,
} from "../ui-labels";

describe("plain-language dashboard UI labels", () => {
  it("maps raw draft and info-check statuses to everyday Indonesian", () => {
    expect(formatDraftStatus("draft")).toBe("Draf");
    expect(formatDraftStatus("on_hold")).toBe("Ditahan");
    expect(formatDraftStatus("scheduled")).toBe("Terjadwal");
    expect(formatDraftStatus("published")).toBe("Terbit");

    expect(formatInfoCheckStatus("verified")).toBe("Info cocok");
    expect(formatInfoCheckStatus("stale")).toBe("Perlu diperbarui");
    expect(formatInfoCheckStatus("unverified")).toBe("Belum dicek");
  });

  it("formats snake_case fact keys and categories cleanly", () => {
    expect(formatFactCategoryLabel("faq")).toBe("Pertanyaan Umum");
    expect(formatFactCategoryLabel("harga")).toBe("Harga");
    expect(formatFactKeyLabel("paket_kargo_reguler")).toBe(
      "Tarif Kirim Pulau Jawa",
    );
    expect(formatFactKeyLabel("biaya_kirim_luar_kota")).toBe(
      "Biaya Kirim Luar Kota",
    );
  });

  it("translates technical tool identifiers into human-readable actions", () => {
    expect(formatActivityToolLabel("plan_campaign")).toBe(
      "Menyusun rencana promosi",
    );
    expect(formatActivityToolLabel("check_claims")).toBe(
      "Mengecek kecocokan info",
    );
    expect(formatActivityToolLabel("brand_hub.update_fact")).toBe(
      "Memperbarui data bisnis",
    );
    expect(formatActivityToolLabel("oauth.connect")).toBe(
      "Menghubungkan akun kanal",
    );
    expect(formatActivityToolLabel("oauth.revoke")).toBe(
      "Memutus koneksi kanal",
    );
  });
});

