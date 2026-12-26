import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";

import { decryptToken, encryptToken, parseEncryptionKey } from "../crypto";

const TEST_HEX_KEY = randomBytes(32).toString("hex");
const TEST_B64_KEY = randomBytes(32).toString("base64");

describe("AES-256-GCM OAuth token vault", () => {
  it("supports 32-byte hex and base64 keys", () => {
    expect(parseEncryptionKey(TEST_HEX_KEY).length).toBe(32);
    expect(parseEncryptionKey(TEST_B64_KEY).length).toBe(32);
  });

  it("rejects keys with invalid byte length", () => {
    expect(() => parseEncryptionKey("short-key")).toThrow();
    expect(() => parseEncryptionKey("")).toThrow();
  });

  it("round-trips plaintext tokens with v1 format", () => {
    const token = "oauth-secret-access-token-12345";
    const encrypted = encryptToken(token, TEST_HEX_KEY);

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(token);
    expect(decryptToken(encrypted, TEST_HEX_KEY)).toBe(token);
  });

  it("uses a unique random IV on each encryption", () => {
    const token = "same-token-value";
    const first = encryptToken(token, TEST_HEX_KEY);
    const second = encryptToken(token, TEST_HEX_KEY);

    expect(first).not.toBe(second);
    expect(decryptToken(first, TEST_HEX_KEY)).toBe(token);
    expect(decryptToken(second, TEST_HEX_KEY)).toBe(token);
  });

  it("rejects tampered ciphertext or wrong key", () => {
    const encrypted = encryptToken("sensitive-oauth-token", TEST_HEX_KEY);
    const parts = encrypted.split(":");
    const flipped = parts[3].slice(0, -2) + (parts[3].endsWith("A") ? "B" : "A") + "Z";
    const tampered = [parts[0], parts[1], parts[2], flipped].join(":");

    expect(() => decryptToken(tampered, TEST_HEX_KEY)).toThrow();
    expect(() => decryptToken(encrypted, TEST_B64_KEY)).toThrow();
    expect(() => decryptToken("plaintext-token", TEST_HEX_KEY)).toThrow();
  });
});

