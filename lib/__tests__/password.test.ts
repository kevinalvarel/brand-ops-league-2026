import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "../auth/password";

describe("password hashing (scrypt)", () => {
  it("verifies matching password and rejects wrong password", async () => {
    const hash = await hashPassword("RahasiaKuat123!");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(await verifyPassword("RahasiaKuat123!", hash)).toBe(true);
    expect(await verifyPassword("SalahPassword", hash)).toBe(false);
  });

  it("rejects malformed stored hash", async () => {
    expect(await verifyPassword("anything", "not-a-valid-hash")).toBe(false);
  });
});

