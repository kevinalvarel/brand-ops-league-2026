import { describe, expect, it } from "vitest";

import { loginSchema, registerSchema, switchBrandSchema } from "../validations/auth";
import {
  connectOAuthTokenSchema,
  crisisToggleSchema,
  revokeOAuthTokenSchema,
} from "../validations/brand";

describe("Zod validations", () => {
  it("validates register input and normalizes email", () => {
    const parsed = registerSchema.safeParse({
      name: "  Sari Wijaya  ",
      email: "SARI@CONTOH.ID",
      password: "PasswordAman123",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Sari Wijaya");
      expect(parsed.data.email).toBe("sari@contoh.id");
    }
  });

  it("rejects short password on register", () => {
    const parsed = registerSchema.safeParse({
      name: "Budi",
      email: "budi@contoh.id",
      password: "123",
    });
    expect(parsed.success).toBe(false);
  });

  it("validates login schema", () => {
    expect(
      loginSchema.safeParse({ email: "demo@brandops.local", password: "abc" }).success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "not-an-email", password: "abc" }).success
    ).toBe(false);
  });

  it("validates UUID schemas for brand switch and OAuth revoke", () => {
    const validUuid = "550e8400-e29b-41d4-a716-446655440000";
    expect(switchBrandSchema.safeParse({ brandId: validUuid }).success).toBe(true);
    expect(switchBrandSchema.safeParse({ brandId: "invalid" }).success).toBe(false);
    expect(revokeOAuthTokenSchema.safeParse({ tokenId: validUuid }).success).toBe(true);
    expect(revokeOAuthTokenSchema.safeParse({ tokenId: "invalid" }).success).toBe(false);
  });

  it("validates crisis toggle schema", () => {
    expect(crisisToggleSchema.safeParse({ automationPaused: true }).success).toBe(true);
    expect(
      crisisToggleSchema.safeParse({ automationPaused: false, reason: "Sudah aman" })
        .success
    ).toBe(true);
    expect(crisisToggleSchema.safeParse({ automationPaused: "yes" }).success).toBe(false);
  });

  it("validates connect OAuth token schema", () => {
    expect(
      connectOAuthTokenSchema.safeParse({
        provider: "linkedin",
        accountLabel: "LinkedIn Perusahaan Resmi",
        accessToken: "",
        refreshToken: "",
      }).success
    ).toBe(true);
    expect(
      connectOAuthTokenSchema.safeParse({
        provider: "invalid_provider",
        accountLabel: "Akun Salah",
        accessToken: "",
        refreshToken: "",
      }).success
    ).toBe(false);
    expect(
      connectOAuthTokenSchema.safeParse({
        provider: "whatsapp",
        accountLabel: "WhatsApp CS Resmi",
        accessToken: "ya29.real_token_example",
        refreshToken: "refresh_example",
      }).success
    ).toBe(true);
    expect(
      connectOAuthTokenSchema.safeParse({
        provider: "instagram",
        accountLabel: "A",
        accessToken: "tok",
        refreshToken: "",
      }).success
    ).toBe(false);
    expect(
      connectOAuthTokenSchema.safeParse({
        provider: "google",
        accountLabel: "Akun Google Resmi",
        accessToken: "",
        refreshToken: "",
      }).success
    ).toBe(true);
  });
});

