import { describe, expect, it, vi } from "vitest";

import type { AppTransaction } from "@/db";
import { invalidateOutdatedFactLinks } from "../brand-hub/fact-invalidation";

describe("Automatic fact invalidation trigger", () => {
  it("marks outdated links, places affected drafts on hold, and creates approvals", async () => {
    const updatePayloads: unknown[] = [];
    const insertedApprovals: unknown[] = [];

    const rows = (value: unknown[]) => ({
      from: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(value) }),
    });
    const mockTx = {
      select: vi
        .fn()
        .mockReturnValueOnce(
          rows([
            { id: "link-1", draftId: "draft-1" },
            { id: "link-2", draftId: "draft-1" },
            { id: "link-3", draftId: "draft-2" },
          ]),
        )
        .mockReturnValueOnce(
          rows([
            { id: "draft-1", caption: "Tarif mulai Rp 4.200/kg." },
            { id: "draft-2", caption: "Tanpa angka." },
          ]),
        )
        .mockReturnValueOnce(rows([])),
      update: vi.fn().mockImplementation(() => ({
        set: vi.fn().mockImplementation((payload: unknown) => {
          updatePayloads.push(payload);
          return { where: vi.fn().mockResolvedValue([]) };
        }),
      })),
      insert: vi.fn().mockImplementation(() => ({
        values: vi.fn().mockImplementation((rows: unknown) => {
          insertedApprovals.push(rows);
          return Promise.resolve([]);
        }),
      })),
    } as unknown as AppTransaction;

    const result = await invalidateOutdatedFactLinks(mockTx, {
      brandId: "brand-1",
      factId: "fact-1",
      factKey: "tarif_reguler",
      oldVersion: 1,
      newVersion: 2,
      previousValue: "Rp 4.200/kg",
      newValue: "Rp 4.500/kg",
    });

    expect(result.invalidatedDraftCount).toBe(2);
    expect(result.approvalCreatedCount).toBe(2);
    expect(updatePayloads).toContainEqual({ status: "kedaluwarsa" });
    expect(updatePayloads).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: "on_hold",
          claimStatus: "kedaluwarsa",
        }),
      ]),
    );
    expect(Array.isArray(insertedApprovals[0])).toBe(true);
    expect((insertedApprovals[0] as unknown[]).length).toBe(2);
    expect(insertedApprovals[0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          payloadJson: expect.objectContaining({
            proposedCaption: "Tarif mulai Rp 4.500/kg.",
          }),
        }),
      ]),
    );
  });
});

