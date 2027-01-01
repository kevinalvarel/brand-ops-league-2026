import { describe, expect, it } from "vitest";

import {
  ARCHITECTURE_LAYERS,
  ATTRIBUTION_STEPS,
  CLAIM_SIMULATOR_DRAFTS,
  COMPARISON_ROWS,
  FOOTER_LINKS,
  INBOX_SAMPLES,
  LANDING_NAV_ITEMS,
  SECURITY_CONTROLS,
  STORY_PILLARS,
  WORKFLOW_MODULES,
} from "../../components/features/landing/landing-data";

const VALID_SECTION_IDS = new Set([
  "#beranda",
  "#cerita",
  "#cek-klaim",
  "#modul",
  "#guardrail",
  "#atribusi",
  "#arsitektur",
]);

describe("landing page structured data", () => {
  it("keeps all navigation and footer anchors pointing to real targets", () => {
    for (const item of LANDING_NAV_ITEMS) {
      expect(VALID_SECTION_IDS.has(item.href)).toBe(true);
    }

    for (const link of FOOTER_LINKS) {
      if (link.href.startsWith("#")) {
        expect(VALID_SECTION_IDS.has(link.href)).toBe(true);
      } else {
        expect(link.href.startsWith("/")).toBe(true);
      }
    }
  });

  it("includes complete interactive data for scroll story, simulator, modules, and inbox", () => {
    expect(STORY_PILLARS).toHaveLength(4);
    expect(WORKFLOW_MODULES).toHaveLength(6);
    expect(INBOX_SAMPLES.map((s) => s.id)).toEqual([
      "safe",
      "sensitive",
      "risky",
    ]);
    expect(ATTRIBUTION_STEPS).toHaveLength(6);
    expect(COMPARISON_ROWS.length).toBeGreaterThanOrEqual(4);
    expect(ARCHITECTURE_LAYERS).toHaveLength(4);
    expect(SECURITY_CONTROLS).toHaveLength(4);

    // Ensure selective invalidation: at least one draft depends on paket_kargo_reguler and one does not
    const bound = CLAIM_SIMULATOR_DRAFTS.filter(
      (d) => d.factKey === "paket_kargo_reguler",
    );
    const independent = CLAIM_SIMULATOR_DRAFTS.filter(
      (d) => d.factKey !== "paket_kargo_reguler",
    );
    expect(bound.length).toBeGreaterThan(0);
    expect(independent.length).toBeGreaterThan(0);
  });

  it("contains no em-dash characters in landing copy", () => {
    const serialized = JSON.stringify({
      LANDING_NAV_ITEMS,
      STORY_PILLARS,
      CLAIM_SIMULATOR_DRAFTS,
      WORKFLOW_MODULES,
      INBOX_SAMPLES,
      SECURITY_CONTROLS,
      ATTRIBUTION_STEPS,
      COMPARISON_ROWS,
      ARCHITECTURE_LAYERS,
      FOOTER_LINKS,
    });
    expect(serialized).not.toContain("\u2014");
  });
});

