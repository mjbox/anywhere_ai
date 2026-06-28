import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export function extractBearerToken(header: string | string[] | undefined): string | undefined {
  const value = Array.isArray(header) ? header[0] : header;
  if (!value) return undefined;

  const match = /^Bearer\s+(.+)$/i.exec(value.trim());
  return match?.[1];
}

export function readTokenFromUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const parsed = new URL(url, "http://localhost");
  return parsed.searchParams.get("token") ?? undefined;
}

export function isAuthorizedToken(candidate: string | undefined, expected: string): boolean {
  if (!candidate || !expected) return false;

  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  if (candidateBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(candidateBuffer, expectedBuffer);
}

export function tokenFromRequest(request: Request): string | undefined {
  return extractBearerToken(request.headers.authorization) ?? readHeaderToken(request.headers["x-admin-token"]);
}

export function createAuthMiddleware(adminToken: string) {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (isAuthorizedToken(tokenFromRequest(request), adminToken)) {
      next();
      return;
    }

    response.status(401).json({ error: "Unauthorized" });
  };
}

function readHeaderToken(header: string | string[] | undefined): string | undefined {
  if (Array.isArray(header)) return header[0];
  return header;
}
