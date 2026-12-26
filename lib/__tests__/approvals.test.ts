import { describe, expect, it } from "vitest";

import {
  approvalDecisionSchema,
  getApprovalActionLabel,
  getApprovalSourceHref,
} from "../validations/approvals";

describe("Approvals validations & helpers", () => {
  it("validates approved and rejected decisions", () => {
    expect(
      approvalDecisionSchema.safeParse({
        decision: "approved",
        editedBody: "Draf yang telah diperbarui sesuai tarif terbaru.",
      }).success
    ).toBe(true);

    expect(
      approvalDecisionSchema.safeParse({
        decision: "rejected",
        reason: "Fakta belum terverifikasi.",
      }).success
    ).toBe(true);

    expect(
      approvalDecisionSchema.safeParse({
        decision: "maybe",
      }).success
    ).toBe(false);
  });

  it("maps action types to Indonesian labels and source routes", () => {
    expect(getApprovalActionLabel("review_outdated_claims")).toBe(
      "Klaim Kedaluwarsa"
    );
    expect(getApprovalActionLabel("publish_post")).toBe("Publikasi Konten");
    expect(getApprovalSourceHref("send_message")).toBe("/inbox");
    expect(getApprovalSourceHref("send_outreach")).toBe("/leads");
    expect(getApprovalSourceHref("plan_campaign")).toBe("/campaigns/plan");
    expect(getApprovalSourceHref("review_outdated_claims")).toBe(
      "/studio/claims"
    );
  });
});

