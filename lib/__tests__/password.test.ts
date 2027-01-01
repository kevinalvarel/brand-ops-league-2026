import { randomBytes, scryptSync } from "node:crypto";
import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";

import {
  BCRYPT_SALT_ROUNDS,
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from "../auth/password";

describe("password hashing (bcrypt + legacy scrypt fallback)", () => {
  it("hashes password with bcrypt cost 12 and unique salts", async () => {
    const hashA = await hashPassword("RahasiaKuat123!");
    const hashB = await hashPassword("RahasiaKuat123!");

    expect(hashA).toMatch(/^\$2[aby]\$12\$/);
    expect(hashB).toMatch(/^\$2[aby]\$12\$/);
    expect(hashA).not.toBe(hashB);
    expect(needsPasswordRehash(hashA)).toBe(false);
    expect(await verifyPassword("RahasiaKuat123!", hashA)).toBe(true);
    expect(await verifyPassword("SalahPassword", hashA)).toBe(false);
  });

  it("verifies legacy scrypt hashes and flags them for rehash", async () => {
    const salt = randomBytes(16).toString("hex");
    const derived = scryptSync("LegacyDemo123!", salt, 64).toString("hex");
    const legacyHash = `scrypt:${salt}:${derived}`;

    expect(needsPasswordRehash(legacyHash)).toBe(true);
    expect(await verifyPassword("LegacyDemo123!", legacyHash)).toBe(true);
    expect(await verifyPassword("WrongPassword", legacyHash)).toBe(false);
  });

  it("flags lower-cost bcrypt hashes for rehash", async () => {
    const weakHash = await bcrypt.hash("WeakCost123!", BCRYPT_SALT_ROUNDS - 2);
    expect(needsPasswordRehash(weakHash)).toBe(true);
    expect(await verifyPassword("WeakCost123!", weakHash)).toBe(true);
  });

  it("rejects empty password or malformed stored hash", async () => {
    const hash = await hashPassword("RahasiaKuat123!");
    expect(await verifyPassword("", hash)).toBe(false);
    expect(await verifyPassword("anything", "")).toBe(false);
    expect(await verifyPassword("anything", "not-a-valid-hash")).toBe(false);
    expect(await verifyPassword("anything", "scrypt:onlytwo")).toBe(false);
  });
});
