import { NextResponse } from "next/server";

import type { RateLimitResult } from "@/lib/rate-limit";

export class AppHttpError extends Error {
  public readonly statusCode: number;
  public readonly payload: Record<string, unknown>;
  public readonly headers?: HeadersInit;

  constructor(
    message: string,
    statusCode: number,
    payload: Record<string, unknown> = {},
    headers?: HeadersInit,
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.payload = payload;
    this.headers = headers;
  }

  public toResponse(): NextResponse {
    return NextResponse.json(
      {
        error: this.message,
        ...this.payload,
      },
      {
        status: this.statusCode,
        headers: this.headers,
      },
    );
  }
}

export class BadRequestError extends AppHttpError {
  constructor(message: string, payload: Record<string, unknown> = {}) {
    super(message, 400, payload);
  }
}

export class ValidationError extends AppHttpError {
  constructor(
    message: string,
    fieldErrors?: Record<string, string[] | undefined>,
  ) {
    super(message, 400, fieldErrors ? { fieldErrors } : {});
  }
}

export class UnauthorizedError extends AppHttpError {
  constructor(message = "Belum masuk.") {
    super(message, 401);
  }
}

export class ForbiddenError extends AppHttpError {
  constructor(message = "Brand tidak dapat diakses.") {
    super(message, 403);
  }
}

export class NotFoundError extends AppHttpError {
  constructor(message: string) {
    super(message, 404);
  }
}

export class ConflictError extends AppHttpError {
  constructor(
    message: string,
    payload: Record<string, unknown> = {},
    headers?: HeadersInit,
  ) {
    super(message, 409, payload, headers);
  }
}

export class UnprocessableEntityError extends AppHttpError {
  constructor(message: string, payload: Record<string, unknown> = {}) {
    super(message, 422, payload);
  }
}

export class RateLimitError extends AppHttpError {
  constructor(result: RateLimitResult, message: string) {
    super(
      message,
      429,
      { retryAfterSeconds: result.retryAfterSeconds },
      {
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
        "Retry-After": String(Math.max(1, result.retryAfterSeconds)),
      },
    );
  }
}

export class BadGatewayError extends AppHttpError {
  constructor(message: string, payload: Record<string, unknown> = {}) {
    super(message, 502, payload);
  }
}

export class ServiceUnavailableError extends AppHttpError {
  constructor(message: string) {
    super(message, 503);
  }
}
