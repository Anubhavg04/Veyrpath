import { forget } from "@/lib/product/telemetry";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/lib/prisma";

export const sessionCookie = "jobpilot_session";
const lifetime = 60 * 60 * 24 * 7;
const scryptOptions = { N: 32768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 };
export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const existingPassword = z
  .string()
  .min(1)
  .refine((v) => Array.from(v).length <= 128);

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken() {
  return randomBytes(32).toString("base64url");
}

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, scryptOptions, (error, value) => {
      if (error) reject(error);
      else resolve(value);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt.v1.${salt.toString("hex")}.${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored?: string) {
  const match = /^scrypt\.v1\.([0-9a-f]{32})\.([0-9a-f]{128})$/.exec(
    stored ?? "",
  );
  const key = await derive(
    password,
    Buffer.from(match?.[1] ?? "0".repeat(32), "hex"),
  );
  return (
    timingSafeEqual(key, Buffer.from(match?.[2] ?? "0".repeat(128), "hex")) &&
    !!match
  );
}

export async function sessionFromToken(value?: string) {
  if (!value || !/^[\w-]{43}$/.test(value)) return null;
  return database.session.findFirst({
    where: { tokenHash: digest(value), expiresAt: { gt: new Date() } },
    include: { user: { select: { id: true, email: true } } },
  });
}

export function requestSession(request: NextRequest) {
  return sessionFromToken(request.cookies.get(sessionCookie)?.value);
}

export async function currentSession() {
  return sessionFromToken((await cookies()).get(sessionCookie)?.value);
}

export function privateJson(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function trustedOrigin(request: NextRequest) {
  if (process.env.JOBPILOT_ORIGIN) {
    const origin = new URL(process.env.JOBPILOT_ORIGIN);
    if (
      process.env.NODE_ENV === "production" &&
      origin.protocol !== "https:" &&
      !["127.0.0.1", "localhost"].includes(origin.hostname)
    )
      return null;
    if (process.env.VERCEL && origin.protocol !== "https:") return null;
    return origin.origin;
  }
  if (process.env.VERCEL) return null;
  return ["127.0.0.1", "localhost"].includes(request.nextUrl.hostname)
    ? request.nextUrl.origin
    : null;
}

export function allowedOrigin(request: NextRequest) {
  const expected = trustedOrigin(request);
  return (
    expected !== null &&
    request.headers.get("origin") === expected &&
    request.headers.get("sec-fetch-site") !== "cross-site"
  );
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

export function clearSession(response: NextResponse) {
  response.cookies.set(sessionCookie, "", { ...cookieOptions(), maxAge: 0 });
  return forget(response);
}

export async function issueSession(
  userId: string,
  verifiedHash: string,
  previous?: string,
) {
  const token = randomToken();
  const created = await database.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const current = await tx.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (current?.passwordHash !== verifiedHash) return false;
    if (previous && /^[\w-]{43}$/.test(previous)) {
      await tx.session.deleteMany({ where: { tokenHash: digest(previous) } });
    }
    await tx.session.create({
      data: sessionData(userId, token),
    });
    return true;
  });
  if (!created)
    return privateJson({ error: "Invalid email or password." }, 401);
  return sessionResponse(token);
}
export function sessionData(userId: string, token: string) {
  return {
    userId,
    tokenHash: digest(token),
    expiresAt: new Date(Date.now() + lifetime * 1000),
  };
}
export function sessionResponse(token: string) {
  const response = privateJson({ success: true });
  response.cookies.set(sessionCookie, token, {
    ...cookieOptions(),
    maxAge: lifetime,
  });
  return response;
}

export async function consumeLimit(
  key: string,
  limit: number,
  intervalMs: number,
) {
  const now = new Date();
  const until = new Date(now.getTime() + intervalMs);
  const lockedKey = digest(key);
  const [row] = await database.$queryRaw<{ count: number }[]>`
    INSERT INTO "ApiThrottle" ("key", "count", "expiresAt") VALUES (${lockedKey}, 1, ${until})
    ON CONFLICT ("key") DO UPDATE
    SET "count" = CASE WHEN "ApiThrottle"."expiresAt" <= ${now} THEN 1 ELSE "ApiThrottle"."count" + 1 END,
        "expiresAt" = CASE WHEN "ApiThrottle"."expiresAt" <= ${now} THEN ${until} ELSE "ApiThrottle"."expiresAt" END
    WHERE "ApiThrottle"."expiresAt" <= ${now} OR "ApiThrottle"."count" < ${limit}
    RETURNING "count"`;
  return !!row;
}
