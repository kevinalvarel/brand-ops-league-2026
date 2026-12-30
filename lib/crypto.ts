import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const VERSION_PREFIX = "v1";
const KEY_LENGTH_BYTES = 32;

/**
 * Encrypts and decrypts sensitive OAuth tokens at rest with AES-256-GCM.
 * Caches decoded key buffers by raw key string to avoid repeated hex/base64 decoding.
 */
export class TokenCipher {
  private static readonly keyCache = new Map<string, Buffer>();

  constructor(private readonly overrideKey?: string) {}

  public static parseKey(rawKey: string): Buffer {
    const trimmed = rawKey.trim();
    if (!trimmed) {
      throw new Error("OAUTH_ENCRYPTION_KEY must not be empty.");
    }

    const cached = TokenCipher.keyCache.get(trimmed);
    if (cached) {
      return cached;
    }

    const keyBuffer = /^[0-9a-fA-F]{64}$/.test(trimmed)
      ? Buffer.from(trimmed, "hex")
      : Buffer.from(trimmed, "base64");

    if (keyBuffer.length !== KEY_LENGTH_BYTES) {
      throw new Error(
        `OAUTH_ENCRYPTION_KEY must decode to exactly ${KEY_LENGTH_BYTES} bytes (64 hex chars or 32-byte base64).`,
      );
    }

    if (TokenCipher.keyCache.size > 16) {
      TokenCipher.keyCache.clear();
    }
    TokenCipher.keyCache.set(trimmed, keyBuffer);
    return keyBuffer;
  }

  private resolveKey(overrideKey?: string): Buffer {
    const raw =
      overrideKey ?? this.overrideKey ?? process.env.OAUTH_ENCRYPTION_KEY;
    if (!raw) {
      throw new Error("OAUTH_ENCRYPTION_KEY is not configured.");
    }
    return TokenCipher.parseKey(raw);
  }

  /**
   * Output format: `v1:<iv_base64>:<tag_base64>:<ciphertext_base64>`
   */
  public encrypt(plaintext: string, overrideKey?: string): string {
    if (!plaintext) {
      throw new Error("Cannot encrypt an empty token.");
    }

    const key = this.resolveKey(overrideKey);
    const iv = randomBytes(IV_LENGTH_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });

    const encrypted = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return [
      VERSION_PREFIX,
      iv.toString("base64"),
      tag.toString("base64"),
      encrypted.toString("base64"),
    ].join(":");
  }

  /**
   * Decrypts a token produced by `encrypt`. Fails closed on invalid format,
   * key, or authentication tag.
   */
  public decrypt(payload: string, overrideKey?: string): string {
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
      throw new Error("Invalid encrypted token format.");
    }

    const [, ivB64, tagB64, ciphertextB64] = parts;
    const iv = Buffer.from(ivB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    const ciphertext = Buffer.from(ciphertextB64, "base64");

    if (iv.length !== IV_LENGTH_BYTES) {
      throw new Error("Invalid encrypted token IV length.");
    }
    if (tag.length !== AUTH_TAG_LENGTH_BYTES) {
      throw new Error("Invalid encrypted token authentication tag length.");
    }

    const key = this.resolveKey(overrideKey);
    const decipher = createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);

    return decrypted.toString("utf8");
  }
}

export const defaultTokenCipher = new TokenCipher();

export function parseEncryptionKey(rawKey: string): Buffer {
  return TokenCipher.parseKey(rawKey);
}

export function encryptToken(plaintext: string, overrideKey?: string): string {
  return defaultTokenCipher.encrypt(plaintext, overrideKey);
}

export function decryptToken(payload: string, overrideKey?: string): string {
  return defaultTokenCipher.decrypt(payload, overrideKey);
}
