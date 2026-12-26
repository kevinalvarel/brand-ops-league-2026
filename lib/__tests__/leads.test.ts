import { describe, expect, it } from "vitest";

import { parseLeadsCsv, SAMPLE_LEADS_CSV } from "../leads/csv-parser";
import {
  buildGroundedOutreachDraft,
  isForbiddenIp,
  isPathAllowedByRobotsTxt,
  scoreLeadCandidate,
} from "../leads/scoring";
import { parseTargetUrlsInput } from "../validations/leads";

describe("Lead Finder CSV parser, anti-SSRF, robots.txt, and scoring", () => {
  it("parses CSV and deduplicates against existing brand contacts", () => {
    const result = parseLeadsCsv(SAMPLE_LEADS_CSV, {
      emails: ["ops@contoh-sentosa.invalid"],
      phones: ["+628110000201"],
    });

    expect(result.skippedDuplicates).toBe(2);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.companyName).toBe("PT Kemasan Prima B2B");
  });

  it("blocks private, loopback, metadata, and invalid IPs against SSRF", () => {
    expect(isForbiddenIp("127.0.0.1")).toBe(true);
    expect(isForbiddenIp("10.0.0.5")).toBe(true);
    expect(isForbiddenIp("172.16.4.1")).toBe(true);
    expect(isForbiddenIp("192.168.1.10")).toBe(true);
    expect(isForbiddenIp("169.254.169.254")).toBe(true);
    expect(isForbiddenIp("::1")).toBe(true);
    expect(isForbiddenIp("::ffff:127.0.0.1")).toBe(true);
    expect(isForbiddenIp("fe80::1")).toBe(true);

    expect(isForbiddenIp("93.184.216.34")).toBe(false);
    expect(isForbiddenIp("2606:4700:4700::1111")).toBe(false);
  });

  it("respects robots.txt disallow and allow rules", () => {
    const robots = [
      "User-agent: *",
      "Disallow: /private",
      "Allow: /private/public-contact",
    ].join("\n");

    expect(isPathAllowedByRobotsTxt(robots, "/kontak")).toBe(true);
    expect(isPathAllowedByRobotsTxt(robots, "/private/admin")).toBe(false);
    expect(isPathAllowedByRobotsTxt(robots, "/private/public-contact")).toBe(
      true
    );
  });

  it("validates target URLs and rejects non-HTTP schemes", () => {
    const parsed = parseTargetUrlsInput(
      "https://contoh.id\nftp://contoh.id\nhttp://contoh.org/kontak"
    );
    expect(parsed.validUrls).toEqual([
      "https://contoh.id",
      "http://contoh.org/kontak",
    ]);
    expect(parsed.invalidEntries).toHaveLength(1);
  });

  it("scores leads and builds outreach drafts grounded in Brand Hub facts", () => {
    const facts = [
      {
        id: "f1",
        category: "layanan",
        key: "layanan_utama",
        value: "Distribusi pallet antar-kota koridor Jawa SLA 24 jam.",
        version: 1,
      },
      {
        id: "f2",
        category: "harga",
        key: "paket_reguler",
        value: "Tarif mulai Rp 4.200/kg minimal 250 kg.",
        version: 1,
      },
    ];

    const scored = scoreLeadCandidate(
      {
        companyName: "PT Distributor Jawa FMCG",
        contactEmail: "pengadaan@contoh.invalid",
        contactPhone: "+628110000100",
        sourceUrl: "https://contoh.invalid",
        contextText: "Distributor FMCG dan pengiriman pallet antar-kota.",
      },
      {
        brandName: "NusaLogistik B2B",
        industry: "logistik_distribusi",
        targetAudience: "Distributor FMCG koridor Jawa",
        toneOfVoice: "Lugas dan berbasis data.",
        facts,
      }
    );

    expect(scored.score).toBeGreaterThanOrEqual(75);
    expect(scored.reason).toContain("email bisnis tersedia");

    const draft = buildGroundedOutreachDraft({
      companyName: "PT Distributor Jawa FMCG",
      channel: "email",
      brandName: "NusaLogistik B2B",
      toneOfVoice: "Lugas dan berbasis data.",
      facts,
      attributionCode: "pallet-jw-01",
    });

    expect(draft.body).toContain("Rp 4.200/kg");
    expect(draft.body).toContain("/r/pallet-jw-01");
    expect(draft.citedFacts).toHaveLength(2);
  });
});

