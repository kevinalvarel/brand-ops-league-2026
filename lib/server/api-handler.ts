import "server-only";

import type { NextResponse } from "next/server";
import { z } from "zod";

import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import type { AccessibleBrand, SessionContext } from "@/lib/auth/types";
import {
  checkGuestQuota,
  checkRateLimit,
  type GuestQuotaAction,
} from "@/lib/rate-limit";
import {
  AppHttpError,
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
} from "./errors";

const uuidSchema = z.uuid();

export interface BrandRouteContext {
  session: SessionContext;
  brand: AccessibleBrand;
}

export interface BrandGuardOptions {
  verifyDbOwnership?: boolean;
  guestQuota?: {
    action: GuestQuotaAction;
    message: string;
  };
  brandRateLimit?: {
    keyPrefix: string;
    limit: number;
    windowMs: number;
    message: string;
  };
}

/**
 * Shared HTTP controller helper that enforces authentication, brand ownership,
 * request validation, rate limits, and uniform `AppHttpError` serialization.
 */
export class ApiController {
  public static async handle(
    fn: () => Promise<NextResponse | Response>,
  ): Promise<NextResponse | Response> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof AppHttpError) {
        return error.toResponse();
      }
      throw error;
    }
  }

  public static async requireSession(): Promise<SessionContext> {
    const session = await getCurrentSession();
    if (!session) {
      throw new UnauthorizedError("Belum masuk.");
    }
    return session;
  }

  public static async requireBrandAccess(
    brandId: string,
    notFoundMessage = "Brand tidak ditemukan atau tidak dapat diakses.",
  ): Promise<SessionContext> {
    const session = await this.requireSession();
    const hasAccess = await verifyBrandOwnershipInDb(session, brandId);
    if (!hasAccess) {
      throw new NotFoundError(notFoundMessage);
    }
    return session;
  }

  public static async requireActiveBrand(
    options: BrandGuardOptions = {},
  ): Promise<BrandRouteContext> {
    const session = await this.requireSession();
    const brand = getActiveBrand(session);
    if (!brand) {
      throw new NotFoundError("Brand aktif tidak ditemukan.");
    }

    if (options.verifyDbOwnership !== false) {
      const hasAccess = await verifyBrandOwnershipInDb(session, brand.id);
      if (!hasAccess) {
        throw new ForbiddenError("Brand tidak dapat diakses.");
      }
    }

    if (options.brandRateLimit) {
      const rate = await checkRateLimit({
        key: `${options.brandRateLimit.keyPrefix}:${brand.id}`,
        limit: options.brandRateLimit.limit,
        windowMs: options.brandRateLimit.windowMs,
      });
      if (!rate.allowed) {
        throw new RateLimitError(rate, options.brandRateLimit.message);
      }
    }

    if (options.guestQuota && session.isGuest) {
      const quota = await checkGuestQuota(
        session.sessionId,
        options.guestQuota.action,
      );
      if (!quota.allowed) {
        throw new RateLimitError(quota, options.guestQuota.message);
      }
    }

    return { session, brand };
  }

  public static async parseJsonBody(
    request: Request,
    options: { allowEmpty?: boolean } = {},
  ): Promise<unknown> {
    try {
      return await request.json();
    } catch {
      if (options.allowEmpty) {
        return {};
      }
      throw new BadRequestError("Body JSON tidak valid.");
    }
  }

  public static validate<TSchema extends z.ZodType>(
    schema: TSchema,
    payload: unknown,
    errorMessage: string,
  ): z.infer<TSchema> {
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new ValidationError(
        errorMessage,
        parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>,
      );
    }
    return parsed.data;
  }

  public static validateUuid(value: string, errorMessage: string): string {
    if (!uuidSchema.safeParse(value).success) {
      throw new BadRequestError(errorMessage);
    }
    return value;
  }
}
