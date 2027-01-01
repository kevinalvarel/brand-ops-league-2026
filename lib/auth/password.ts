import { scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import bcrypt from "bcryptjs";

const scrypt = promisify(scryptCallback);

export const BCRYPT_SALT_ROUNDS = 12;
const BCRYPT_HASH_PREFIX_RE = /^\$2[aby]\$(\d{2})\$/;

async function verifyLegacyScryptPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }

  try {
    const expected = Buffer.from(expectedHex, "hex");
    const derived = (await scrypt(password, salt, expected.length)) as Buffer;
    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export function needsPasswordRehash(storedHash: string): boolean {
  const match = BCRYPT_HASH_PREFIX_RE.exec(storedHash);
  if (!match) {
    return true;
  }
  const rounds = Number.parseInt(match[1], 10);
  return Number.isNaN(rounds) || rounds < BCRYPT_SALT_ROUNDS;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (!password || !storedHash) {
    return false;
  }

  if (BCRYPT_HASH_PREFIX_RE.test(storedHash)) {
    try {
      return await bcrypt.compare(password, storedHash);
    } catch {
      return false;
    }
  }

  if (storedHash.startsWith("scrypt:")) {
    return verifyLegacyScryptPassword(password, storedHash);
  }

  return false;
}
