import { describe, expect, it } from "vitest";

import {
  formatActivityToolLabel,
  formatDateId,
  formatDraftStatus,
  formatFactCategoryLabel,
  formatFactKeyLabel,
  formatInfoCheckStatus,
  formatTimeWib,
  toSelectItems,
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

  it("formats dates, WIB times, and Select items cleanly", () => {
    const formatted = formatDateId("2027-01-01T10:00:00.000Z");
    expect(formatted).toContain("2027");
    expect(formatDateId("bukan-tanggal")).toBe("bukan-tanggal");
    expect(formatTimeWib("2027-01-01T10:30:00.000Z")).toBe("17.30 WIB");
    expect(formatTimeWib("invalid", "Baru saja")).toBe("Baru saja");
    expect(
      toSelectItems([
        { value: "a", label: "Opsi A", extra: 1 },
        { value: "b", label: "Opsi B", extra: 2 },
      ]),
    ).toEqual([
      { value: "a", label: "Opsi A" },
      { value: "b", label: "Opsi B" },
    ]);
  });
});
