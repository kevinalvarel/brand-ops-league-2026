import { describe, expect, it } from "vitest";

import {
  ATTRIBUTION_STEPS,
  CLAIM_SIMULATOR_DRAFTS,
  CLAIM_SIMULATOR_FACT,
  COMPARISON_ROWS,
  FOOTER_LINKS,
  INBOX_SAMPLES,
  LANDING_NAV_ITEMS,
  PRACTICAL_GUARANTEES,
  SECURITY_CONTROLS,
  STORY_INTEGRATIONS,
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

function collectVisibleStrings(value: unknown, key?: string): string[] {
  if (typeof value === "string") {
    // Skip internal identifiers, hrefs, and CSS/enum keys.
    if (
      key === "id" ||
      key === "href" ||
      key === "ctaHref" ||
      key === "sourceGroup" ||
      key === "kind" ||
      key === "channel"
    ) {
      return [];
    }
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry) => collectVisibleStrings(entry));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) =>
      collectVisibleStrings(v, k),
    );
  }
  return [];
}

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
    expect(PRACTICAL_GUARANTEES).toHaveLength(4);
    expect(SECURITY_CONTROLS).toHaveLength(4);

    // Ensure selective hold behavior: at least one draft follows tarif-jawa and one does not.
    const bound = CLAIM_SIMULATOR_DRAFTS.filter(
      (d) => d.sourceGroup === "tarif-jawa",
    );
    const independent = CLAIM_SIMULATOR_DRAFTS.filter(
      (d) => d.sourceGroup !== "tarif-jawa",
    );
    expect(bound.length).toBeGreaterThan(0);
    expect(independent.length).toBeGreaterThan(0);
  });

  it("uses plain Indonesian copy without em-dash, snake_case identifiers, or 'klaim'", () => {
    const visibleText = collectVisibleStrings({
      LANDING_NAV_ITEMS,
      STORY_PILLARS,
      STORY_INTEGRATIONS,
      CLAIM_SIMULATOR_FACT,
      CLAIM_SIMULATOR_DRAFTS,
      WORKFLOW_MODULES,
      INBOX_SAMPLES,
      SECURITY_CONTROLS,
      ATTRIBUTION_STEPS,
      COMPARISON_ROWS,
      PRACTICAL_GUARANTEES,
      FOOTER_LINKS,
    }).join(" ");

    expect(visibleText).not.toContain("\u2014");
    expect(visibleText).not.toMatch(/\b[a-z]+_[a-z_]+\b/);
    expect(visibleText.toLowerCase()).not.toContain("klaim");
    expect(visibleText.toLowerCase()).not.toContain("claim");
    expect(visibleText).not.toContain("/r/[code]");
    expect(visibleText).not.toContain("/kontak/[code]");
  });
});
