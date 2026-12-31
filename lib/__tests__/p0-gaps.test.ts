import { afterEach, describe, expect, it, vi } from "vitest";

import { findAttributionCode } from "@/lib/attribution";
import { compareChannelProfile } from "@/lib/brand-hub/consistency";
import {
  findStaleTokens,
  proposeCaptionUpdate,
  staleTokens,
  textContainsToken,
} from "@/lib/claims/claim-text";
import { mergeClaims } from "@/lib/claims/draft-claims";
import {
  metaWhatsappPayloadSchema,
  parseMetaWhatsapp,
} from "@/lib/messaging/meta-webhook";
import { isOptOutRequest } from "@/lib/messaging/opt-out";
import { sendWhatsapp } from "@/lib/messaging/providers";
import {
  extractClaimChecks,
  isGroundedText,
  type StudioFactRef,
} from "@/lib/validations/content";

const fact = (value: string): StudioFactRef => ({
  id: "fact-price",
  category: "harga",
  key: "tarif",
  value,
  version: 2,
  sourceUrl: null,
});

describe("stale price protection", () => {
  const before = "Rp 4.200/kg untuk pengiriman pallet minimal 250 kg.";
  const after = "Rp 4.500/kg untuk pengiriman pallet minimal 250 kg.";
  const caption = "Kirim pallet mulai Rp 4.200/kg (minimal 250 kg).";

  it("proposes the new price and keeps unchanged numbers", () => {
    expect(proposeCaptionUpdate(caption, before, after)).toBe(
      "Kirim pallet mulai Rp 4.500/kg (minimal 250 kg).",
    );
  });

  it("flags the old price until the caption is fixed", () => {
    const stale = staleTokens([before], [after]);
    expect(findStaleTokens(caption, stale)).toEqual(["rp4.200/kg"]);
    expect(
      findStaleTokens(proposeCaptionUpdate(caption, before, after), stale),
    ).toEqual([]);
  });

  it("leaves unsourced claims without a fact", () => {
    const claims = extractClaimChecks(caption, [fact(after)]);
    const old = claims.find((claim) => claim.claimText.includes("4.200"));
    expect(old).toMatchObject({ status: "tanpa_sumber", factId: null });
  });

  it("does not match a number inside a longer one", () => {
    expect(textContainsToken("Ada 14 gudang aktif.", "4 gudang")).toBe(false);
    expect(textContainsToken("Ada 4 gudang aktif.", "4 gudang")).toBe(true);
  });
});

describe("claim endorsements", () => {
  it("survive a re-check of the same text only", () => {
    const previous = [
      {
        claimText: "Tepat waktu 99%",
        status: "bersumber" as const,
        factId: null,
        factVersionUsed: 0,
      },
    ];
    const check = (caption: string) =>
      mergeClaims(caption, extractClaimChecks(caption, []), previous, {
        keepNarrative: true,
      });

    expect(check("Tepat waktu 99%").map((c) => c.status)).toEqual([
      "bersumber",
    ]);
    // A checker that returns only the number is still covered by the phrase.
    expect(
      mergeClaims(
        "Tepat waktu 99%",
        [{ claimText: "99%", status: "tanpa_sumber", factId: null, factVersionUsed: 0 }],
        previous,
        { keepNarrative: false },
      ).every((c) => c.status === "bersumber"),
    ).toBe(true);
    expect(check("Tepat waktu 98%").map((c) => c.status)).toEqual([
      "tanpa_sumber",
    ]);
  });
});

describe("auto-reply grounding", () => {
  it("holds a reply that carries a number no fact contains", () => {
    const facts = [fact("Senin sampai Sabtu, estimasi 48 jam kerja.")];
    expect(isGroundedText("Halo. Estimasi 48 jam kerja.", facts)).toBe(true);
    expect(isGroundedText("Halo. Estimasi 12 jam kerja.", facts)).toBe(false);
  });
});

describe("opt-out detection", () => {
  it.each([
    "STOP",
    "berhenti.",
    "Mohon jangan hubungi kami lagi",
    "berhenti berlangganan",
    "Hapus nomor saya",
  ])("recognizes %s", (text) => {
    expect(isOptOutRequest(text)).toBe(true);
  });

  it.each([
    "Kapan gudang berhenti beroperasi?",
    "Apakah truk bisa stop di Semarang?",
    "Tolong kirim penawaran",
  ])("ignores %s", (text) => {
    expect(isOptOutRequest(text)).toBe(false);
  });
});

describe("content attribution", () => {
  it("reads codes from chat prefills and links", () => {
    expect(findAttributionCode("Halo, saya tanya. ref:li-1a2b3c")).toBe(
      "li-1a2b3c",
    );
    expect(findAttributionCode("lihat https://x.id/r/pallet-jw-9f8e7d")).toBe(
      "pallet-jw-9f8e7d",
    );
    expect(findAttributionCode("referensi harga bulan lalu")).toBeNull();
  });
});

describe("channel profile comparison", () => {
  it("reports only fields that differ after normalizing", () => {
    const differences = compareChannelProfile(
      {
        name: "Nusa Logistik",
        bio: "Distribusi B2B",
        websiteUrl: "https://www.nusa.id/",
        businessEmail: "halo@nusa.id",
        businessPhone: "+62 812-0000",
      },
      {
        displayName: "nusa  logistik",
        website: "nusa.id",
        email: "sales@nusa.id",
        phone: "0812 0000",
      },
    );
    expect(differences.map((d) => d.field)).toEqual(["Email"]);
  });
});

describe("WhatsApp Cloud API", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("parses the official webhook shape and delivery failures", () => {
    const payload = metaWhatsappPayloadSchema.parse({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "106540" },
                contacts: [{ wa_id: "62812", profile: { name: "Budi" } }],
                messages: [
                  {
                    from: "62812",
                    id: "wamid.1",
                    timestamp: "1749416383",
                    type: "text",
                    text: { body: "Halo" },
                  },
                ],
                statuses: [{ id: "wamid.2", status: "failed" }],
              },
            },
          ],
        },
      ],
    });
    const { messages, failures } = parseMetaWhatsapp(payload);
    expect(messages[0]).toMatchObject({
      phoneNumberId: "106540",
      fromPhone: "+62812",
      senderName: "Budi",
      body: "Halo",
    });
    expect(failures.map((f) => f.externalId)).toEqual(["wamid.2"]);
  });

  it("sends text in the window and a template when named", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messages: [{ id: "wamid.9" }] }), {
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const base = {
      phoneNumberId: "106540",
      accessToken: "token",
      to: "+62 812",
      body: "Halo",
    };

    await expect(sendWhatsapp(base)).resolves.toEqual({
      ok: true,
      externalId: "wamid.9",
    });
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await sendWhatsapp({ ...base, templateName: "jadwal" });

    const bodies = fetchMock.mock.calls.map((call) => JSON.parse(call[1].body));
    expect(bodies[0]).toMatchObject({ to: "62812", type: "text" });
    expect(bodies[1]).toMatchObject({
      type: "template",
      template: { name: "jadwal" },
    });
  });
});
