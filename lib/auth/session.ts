import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";

import { getDb, getDbTx } from "@/db";
import { brands, sessions, users } from "@/db/schema";
import { seedSyntheticBrand } from "@/db/synthetic-seed";
import { SESSION_COOKIE_NAME } from "./constants";
import type { AccessibleBrand, SessionContext } from "./types";

export { SESSION_COOKIE_NAME };

const USER_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const GUEST_SESSION_TTL_MS = 1000 * 60 * 60 * 24;

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function generateRawToken(): string {
  return randomBytes(32).toString("base64url");
}

async function setSessionCookie(
  rawToken: string,
  expiresAt: Date,
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function createUserSession(
  userId: string,
  activeBrandId: string | null,
): Promise<{ sessionId: string; expiresAt: Date }> {
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + USER_SESSION_TTL_MS);

  const [created] = await getDb()
    .insert(sessions)
    .values({
      tokenHash,
      userId,
      isGuest: false,
      activeBrandId,
      expiresAt,
    })
    .returning({ id: sessions.id });

  await setSessionCookie(rawToken, expiresAt);
  return { sessionId: created.id, expiresAt };
}

export async function createGuestSession(): Promise<{
  sessionId: string;
  brandId: string;
  expiresAt: Date;
}> {
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + GUEST_SESSION_TTL_MS);

  const result = await getDbTx().transaction(async (tx) => {
    const [session] = await tx
      .insert(sessions)
      .values({
        tokenHash,
        userId: null,
        isGuest: true,
        activeBrandId: null,
        expiresAt,
      })
      .returning({ id: sessions.id });

    const { brandId } = await seedSyntheticBrand(tx, {
      guestSessionId: session.id,
      isGuestDemo: true,
    });

    await tx
      .update(sessions)
      .set({ activeBrandId: brandId })
      .where(eq(sessions.id, session.id));

    return { sessionId: session.id, brandId };
  });

  await setSessionCookie(rawToken, expiresAt);
  return { ...result, expiresAt };
}

export async function getAccessibleBrandsForSession(params: {
  sessionId: string;
  userId: string | null;
  isGuest: boolean;
}): Promise<AccessibleBrand[]> {
  const db = getDb();
  const ownershipCondition = params.isGuest
    ? eq(brands.guestSessionId, params.sessionId)
    : params.userId
      ? eq(brands.ownerUserId, params.userId)
      : undefined;

  if (!ownershipCondition) {
    return [];
  }

  const rows = await db
    .select({
      id: brands.id,
      name: brands.name,
      bio: brands.bio,
      logoUrl: brands.logoUrl,
      industry: brands.industry,
      companySize: brands.companySize,
      websiteUrl: brands.websiteUrl,
      businessEmail: brands.businessEmail,
      businessPhone: brands.businessPhone,
      location: brands.location,
      targetAudience: brands.targetAudience,
      primaryChannels: brands.primaryChannels,
      colors: brands.colors,
      toneOfVoice: brands.toneOfVoice,
      channelProfiles: brands.channelProfiles,
      autoReplyApprovedAt: brands.autoReplyApprovedAt,
      automationPaused: brands.automationPaused,
      isGuestDemo: brands.isGuestDemo,
      onboardingCompletedAt: brands.onboardingCompletedAt,
    })
    .from(brands)
    .where(ownershipCondition)
    .orderBy(asc(brands.createdAt));

  return rows.map((row) => ({
    ...row,
    primaryChannels: Array.isArray(row.primaryChannels)
      ? row.primaryChannels
      : [],
    colors: row.colors ?? {},
    channelProfiles: row.channelProfiles ?? {},
    autoReplyApprovedAt: row.autoReplyApprovedAt?.toISOString() ?? null,
    onboardingCompletedAt: row.onboardingCompletedAt
      ? row.onboardingCompletedAt.toISOString()
      : null,
  }));
}

export function getActiveBrand(
  session: SessionContext | null
): AccessibleBrand | null {
  if (!session) {
    return null;
  }
  return (
    session.brands.find((b) => b.id === session.activeBrandId) ??
    session.brands[0] ??
    null
  );
}

export function needsOnboarding(session: SessionContext | null): boolean {
  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return false;
  }
  return activeBrand.onboardingCompletedAt === null;
}

export async function getCurrentSession(): Promise<SessionContext | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const db = getDb();

  const rows = await db
    .select({
      sessionId: sessions.id,
      isGuest: sessions.isGuest,
      activeBrandId: sessions.activeBrandId,
      expiresAt: sessions.expiresAt,
      userId: users.id,
      userName: users.name,
      userEmail: users.email,
    })
    .from(sessions)
    .leftJoin(users, eq(sessions.userId, users.id))
    // Database time: reading the JS clock here errors on every page under Cache Components.
    .where(
      and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, sql`now()`)),
    )
    .limit(1);

  if (rows.length === 0) {
    return null;
  }

  const row = rows[0];
  if (!row.isGuest && !row.userId) {
    return null;
  }

  const accessibleBrands = await getAccessibleBrandsForSession({
    sessionId: row.sessionId,
    userId: row.userId,
    isGuest: row.isGuest,
  });

  const activeBrandId =
    row.activeBrandId &&
    accessibleBrands.some((b) => b.id === row.activeBrandId)
      ? row.activeBrandId
      : (accessibleBrands[0]?.id ?? null);

  return {
    sessionId: row.sessionId,
    isGuest: row.isGuest,
    expiresAt: row.expiresAt.toISOString(),
    user: row.userId
      ? {
          id: row.userId,
          name: row.userName ?? "",
          email: row.userEmail ?? "",
        }
      : null,
    brands: accessibleBrands,
    activeBrandId,
  };
}

export async function getOptionalSession(): Promise<SessionContext | null> {
  try {
    return await getCurrentSession();
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<SessionContext> {
  const session = await getCurrentSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

export function assertBrandAccess(
  session: SessionContext,
  brandId: string,
): AccessibleBrand | null {
  return session.brands.find((b) => b.id === brandId) ?? null;
}

export async function setActiveBrand(
  sessionId: string,
  brandId: string,
): Promise<void> {
  await getDb()
    .update(sessions)
    .set({ activeBrandId: brandId })
    .where(eq(sessions.id, sessionId));
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    const db = getDb();
    const [existing] = await db
      .select({ id: sessions.id, isGuest: sessions.isGuest })
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);

    if (existing) {
      // Guest brands cascade-delete with the session row, keeping demo storage tidy.
      await db.delete(sessions).where(eq(sessions.id, existing.id));
    }
  }

  await clearSessionCookie();
}

export async function verifyBrandOwnershipInDb(
  session: SessionContext,
  brandId: string,
): Promise<boolean> {
  const ownerClause = session.isGuest
    ? eq(brands.guestSessionId, session.sessionId)
    : session.user
      ? eq(brands.ownerUserId, session.user.id)
      : null;

  if (!ownerClause) {
    return false;
  }

  const [found] = await getDb()
    .select({ id: brands.id })
    .from(brands)
    .where(and(eq(brands.id, brandId), ownerClause))
    .limit(1);

  return Boolean(found);
}
