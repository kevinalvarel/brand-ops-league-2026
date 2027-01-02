import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fallbackIdeas } from "@/lib/agents/content-ideas";
import { checkDraft } from "@/lib/agents/draft-reviewer";
import { learnFromCorrections } from "@/lib/agents/rule-learner";
import type { AccessibleBrand } from "@/lib/auth/types";
import { buildWhatsappProfile } from "@/lib/brand-hub/consistency";
import {
  buildActivityBuckets,
  buildDashboardCsv,
  fillDays,
  formatDay,
  lastDays,
} from "@/lib/dashboard/series";
import { parseCompanyCandidates } from "@/lib/leads/discovery";
import { buildStoryboard, parseInteraction } from "@/lib/media/video";
import {
  buildAuthorizationUrl,
  createPkcePair,
  createSignedOAuthState,
  getOAuthProviderConfig,
  verifySignedOAuthState,
} from "@/lib/oauth/providers";
import { publishToX, xPostLength } from "@/lib/publisher/x-client";
import { RateLimiter } from "@/lib/rate-limit";
import {
  applySuggestions,
  type ReviewSuggestion,
  type StudioFactRef,
} from "@/lib/validations/content";

const facts: StudioFactRef[] = [
  {
    id: "f-price",
    category: "harga",
    key: "tarif_pallet",
    value: "Rp 4.500/kg untuk pallet minimal 250 kg.",
    version: 1,
    sourceUrl: null,
  },
  {
    id: "f-service",
    category: "layanan",
    key: "gudang_b2b",
    value: "Gudang B2B di Surabaya dengan WMS real-time.",
    version: 1,
    sourceUrl: null,
  },
];

const reviewInput = (caption: string, channel = "linkedin") => ({
  caption,
  channel,
  toneOfVoice: null,
  targetAudience: null,
  facts,
  rules: [],
});

describe("review_draft rule checks", () => {
  it("flags promises, unsourced numbers and a missing call to action", () => {
    const found = checkDraft(
      reviewInput("Layanan terbaik dengan diskon 30% bulan ini."),
    );
    const issues = found.map((item) => item.issue).join(" ");
    expect(issues).toContain('"terbaik"');
    expect(issues).toContain("tidak ada di Brand Hub");
    expect(found.some((item) => item.issue.includes("ajakan"))).toBe(true);
  });

  it("counts the attribution link against the X limit", () => {
    const found = checkDraft(reviewInput("a".repeat(260), "x"));
    expect(found.some((item) => item.issue.includes("285 karakter"))).toBe(
      true,
    );
  });

  it("applies only the suggestions the user picked", () => {
    const pick = (
      find: string | null,
      replacement: string | null,
    ): ReviewSuggestion => ({
      id: `s-${find}`,
      category: "gaya_bahasa",
      issue: "x",
      suggestion: "y",
      find,
      replacement,
    });
    expect(
      applySuggestions("Kami terbaik.", [
        pick("terbaik", "berpengalaman"),
        pick(null, "Hubungi kami."),
        pick(null, null),
      ]),
    ).toBe("Kami berpengalaman.\n\nHubungi kami.");
  });
});

describe("propose_brand_rule without a model", () => {
  it("turns repeated removals and rejection reasons into proposals", () => {
    const rules = learnFromCorrections({
      corrections: [
        { source: "inbox", before: "Halo kak, harga spesial", after: "Halo, harga" },
        { source: "outreach", before: "Promo spesial minggu ini", after: "Promo minggu ini" },
        { source: "approval", reason: "Jangan sebut kompetitor" },
      ],
      existingRules: [],
    });
    expect(rules.map((rule) => rule.ruleText)).toEqual([
      'Hindari kata "spesial".',
      "Perhatikan alasan penolakan ini: Jangan sebut kompetitor",
    ]);
  });

  it("skips rules that already exist", () => {
    const rules = learnFromCorrections({
      corrections: [{ source: "approval", reason: "Terlalu panjang" }],
      existingRules: ["Perhatikan alasan penolakan ini: Terlalu panjang"],
    });
    expect(rules).toEqual([]);
  });
});

describe("next content ideas without a model", () => {
  it("uses priority facts, brand channels and the best performing link", () => {
    const ideas = fallbackIdeas({
      brandName: "NusaLogistik",
      toneOfVoice: null,
      channels: ["instagram", "linkedin"],
      performance: [
        { code: "li-1", channel: "linkedin", caption: null, clicks: 3, leads: 0, won: 0 },
        { code: "li-2", channel: "linkedin", caption: null, clicks: 9, leads: 2, won: 1 },
      ],
      facts,
      rules: [],
    });
    expect(ideas).toHaveLength(2);
    expect(ideas[0].title).toBe("Bahas gudang b2b");
    expect(ideas.map((idea) => idea.channel)).toEqual(["linkedin", "instagram"]);
    expect(ideas[0].basis).toContain("/r/li-2");
  });
});

describe("company search parsing", () => {
  it("keeps company sites once and drops directories and known leads", () => {
    const text = [
      "https://www.pt-maju.co.id/kontak | PT Maju | Distributor di Surabaya",
      "https://pt-maju.co.id | PT Maju lagi | duplikat",
      "https://www.linkedin.com/company/abc | ABC | direktori",
      "https://sudah-ada.id | Lama | sudah tersimpan",
      "http://127.0.0.1 | Lokal | tidak valid",
      "Teks tanpa tautan",
    ].join("\n");
    expect(parseCompanyCandidates(text, new Set(["sudah-ada.id"]))).toEqual([
      {
        url: "https://www.pt-maju.co.id",
        name: "PT Maju",
        reason: "Distributor di Surabaya",
      },
    ]);
  });
});

describe("video job responses", () => {
  it("reads running, finished and failed interactions", () => {
    expect(parseInteraction({ id: "i1", status: "in_progress" })).toEqual({
      id: "i1",
      status: "processing",
    });
    expect(
      parseInteraction({
        id: "i1",
        status: "completed",
        steps: [{ content: [{ type: "video", uri: "files/abc" }] }],
      }),
    ).toEqual({ id: "i1", status: "completed", uri: "files/abc" });
    expect(parseInteraction({ id: "i1", status: "completed" }).status).toBe(
      "failed",
    );
  });

  it("builds a three-scene storyboard from the caption", () => {
    const scenes = buildStoryboard("Nusa", "Kalimat satu. Kalimat dua.");
    expect(scenes).toHaveLength(3);
    expect(scenes[1]).toContain("Kalimat satu.");
    expect(scenes[2]).toContain("Kalimat dua.");
  });
});

describe("X channel", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("refuses posts over 280 characters before calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(xPostLength("a".repeat(255), true)).toBe(280);
    const result = await publishToX({
      accessToken: "t",
      caption: "a".repeat(256),
      attributionUrl: "https://contoh.id/r/x-1",
    });
    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends an S256 challenge and keeps the verifier in the signed state", () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier).toHaveLength(43);
    expect(challenge).toBe(
      createHash("sha256").update(verifier).digest("base64url"),
    );

    const config = getOAuthProviderConfig("x", "http://localhost:3000", {
      X_CLIENT_ID: "id",
      X_CLIENT_SECRET: "secret",
    } as unknown as NodeJS.ProcessEnv);
    const url = new URL(buildAuthorizationUrl(config, "st", challenge));
    expect(url.origin).toBe("https://x.com");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toContain("offline.access");

    const signed = createSignedOAuthState({
      provider: "x",
      brandId: "b1",
      sessionId: "s1",
      signingSecret: "k",
      codeVerifier: verifier,
    });
    const verified = verifySignedOAuthState(signed.cookieValue, {
      returnedState: signed.state,
      provider: "x",
      sessionId: "s1",
      signingSecret: "k",
    });
    expect(verified.ok && verified.payload.codeVerifier).toBe(verifier);
  });
});

describe("WhatsApp profile from Brand Hub", () => {
  it("stays within the Cloud API field limits", () => {
    const brand = {
      name: "Nusa",
      bio: "b".repeat(300),
      industry: "logistik",
      location: "Surabaya",
      businessEmail: "halo@nusa.id",
      businessPhone: null,
      websiteUrl: "nusa.id",
      primaryChannels: [],
    } as unknown as AccessibleBrand;
    const profile = buildWhatsappProfile(brand, [
      { category: "operasional", value: "Senin sampai Jumat 08.00-17.00" },
    ]);
    expect(profile.about.length).toBeLessThanOrEqual(139);
    expect(profile.description.length).toBeLessThanOrEqual(512);
    expect(profile.description).toContain("Senin sampai Jumat");
    expect(profile.websites).toEqual([]);
    expect(profile.email).toBe("halo@nusa.id");
  });
});

describe("dashboard day series", () => {
  it("counts back across a year boundary and fills missing days", () => {
    const days = lastDays("2027-01-02", 4);
    expect(days).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(
      fillDays(days, [
        { day: "2026-12-31", total: 3 },
        { day: "2027-01-02", total: 1 },
        { day: "2026-12-01", total: 9 },
      ]),
    ).toEqual([0, 3, 0, 1]);
    expect(formatDay("2026-12-31", { day: "numeric", month: "short" })).toBe(
      "31 Des",
    );
  });

  it("groups 28 days into 4 weekly buckets and 7 days into daily buckets", () => {
    const days = lastDays("2027-01-02", 28);
    const series = {
      days,
      inbound: Array.from({ length: 28 }, (_, i) => (i === 27 ? 3 : 0)),
      newLeads: Array.from({ length: 28 }, (_, i) => (i === 0 ? 2 : 0)),
      published: Array.from({ length: 28 }, (_, i) => (i === 14 ? 1 : 0)),
    };
    const weekly = buildActivityBuckets(series, "28d");
    expect(weekly).toHaveLength(4);
    expect(weekly.map((b) => b.label)).toEqual([
      "Minggu 1",
      "Minggu 2",
      "Minggu 3",
      "Minggu 4",
    ]);
    expect(weekly[0].newLeads).toBe(2);
    expect(weekly[2].published).toBe(1);
    expect(weekly[3].inbound).toBe(3);

    const daily = buildActivityBuckets(series, "7d");
    expect(daily).toHaveLength(7);
    expect(daily[6].inbound).toBe(3);
  });

  it("neutralizes spreadsheet formulas when exporting dashboard CSV", () => {
    const csv = buildDashboardCsv({
      brandName: "=SUM(A1)",
      rangeLabel: "1 Jan - 2 Jan 2027",
      days: ["2027-01-02"],
      inbound: [3],
      newLeads: [2],
      published: [1],
      approvalsCreated: [1],
      draftsCreated: [2],
      funnel: [{ label: "Klik tautan", value: 12 }],
    });
    expect(csv).toContain(`"'=SUM(A1)"`);
    expect(csv).toContain(`"Klik tautan","12"`);
  });
});

describe("rate limit peek", () => {
  it("reports usage without counting a request", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    const limiter = new RateLimiter();
    limiter.resetMemoryStore();
    const config = { key: "peek-test", limit: 3, windowMs: 60_000 };
    await limiter.check(config);
    expect(await limiter.peek(config)).toBe(1);
    expect(await limiter.peek(config)).toBe(1);
    vi.unstubAllEnvs();
  });
});
