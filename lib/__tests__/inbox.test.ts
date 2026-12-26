import { describe, expect, it } from "vitest";

import {
  classifyInboundMessage,
  computeWhatsappWindow,
  inboxDecisionSchema,
  simulateInboundSchema,
  type BrandFactSummary,
} from "../validations/inbox";

const FACTS: BrandFactSummary[] = [
  {
    id: "fact-hours",
    category: "operasional",
    key: "jam_operasional",
    value: "Senin sampai Sabtu, 08.00 sampai 18.00 WIB.",
    version: 1,
  },
  {
    id: "fact-discount",
    category: "harga",
    key: "diskon_kontrak_tahunan",
    value: "Potongan kontrak tahunan 8% untuk komitmen di atas 10 ton/bulan.",
    version: 2,
  },
];

describe("Inbox validations & classification", () => {
  it("computes active and expired 24-hour WhatsApp windows", () => {
    const now = new Date("2026-12-26T12:00:00.000Z");
    const fiveHoursAgo = new Date("2026-12-26T07:00:00.000Z");
    const twoDaysAgo = new Date("2026-12-24T10:00:00.000Z");

    expect(computeWhatsappWindow(fiveHoursAgo, now)).toEqual({
      active: true,
      remainingHours: 19,
    });
    expect(computeWhatsappWindow(twoDaysAgo, now)).toEqual({
      active: false,
      remainingHours: 0,
    });
    expect(computeWhatsappWindow(null, now)).toEqual({
      active: false,
      remainingHours: 0,
    });
  });

  it("classifies safe, sensitive, and risky inbound messages grounded in brand facts", () => {
    const aman = classifyInboundMessage(
      "Halo, jam operasional gudang sampai jam berapa?",
      FACTS
    );
    expect(aman.riskLevel).toBe("aman");
    expect(aman.citedFacts[0]?.id).toBe("fact-hours");
    expect(aman.draftBody).toContain("08.00 sampai 18.00 WIB");

    const sensitif = classifyInboundMessage(
      "Kalau kontrak rutin 12 ton/bulan apakah ada diskon khusus?",
      FACTS
    );
    expect(sensitif.riskLevel).toBe("sensitif");
    expect(sensitif.citedFacts[0]?.id).toBe("fact-discount");

    const berisiko = classifyInboundMessage(
      "Komplain surat jalan terlambat 2 hari, kami minta ganti rugi.",
      FACTS
    );
    expect(berisiko.riskLevel).toBe("berisiko");
    expect(berisiko.draftBody).toBeNull();
  });

  it("validates inbox decision and webhook simulation schemas", () => {
    const validUuid = "550e8400-e29b-41d4-a716-446655440000";

    expect(
      inboxDecisionSchema.safeParse({
        action: "approve_and_send",
        approvalId: validUuid,
        body: "Siap, kami kirimkan penawaran resmi.",
      }).success
    ).toBe(true);

    expect(
      inboxDecisionSchema.safeParse({
        action: "approve_and_send",
      }).success
    ).toBe(false);

    expect(
      inboxDecisionSchema.safeParse({
        action: "send_manual_reply",
        body: "",
      }).success
    ).toBe(false);

    expect(
      simulateInboundSchema.safeParse({
        companyName: "CV Karya Logam",
        channel: "whatsapp",
        message: "Minta penawaran kontrak 12 bulan.",
        presetTier: "auto",
      }).success
    ).toBe(true);
  });
});

