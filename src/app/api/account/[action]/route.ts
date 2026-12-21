import {
  challenge,
  checkChallenge,
  clientIP,
  lifetimeMs,
  otpKey,
} from "@/lib/security/otp";
import { validPassword } from "@/lib/password-policy";
import { screen } from "@/lib/security/screen";
import { sendCode, type Purpose } from "@/lib/security/account-email";
import { accountEvent, forget } from "@/lib/product/telemetry";
import { recordProductEvent } from "@/lib/product/events";
import { BodyLimitError, readJson } from "@/lib/security/input";
import { after, NextRequest } from "next/server";
import { z } from "zod";
import { database } from "@/lib/prisma";
import {
  allowedOrigin,
  clearSession,
  consumeLimit,
  digest,
  emailSchema,
  hashPassword,
  issueSession,
  existingPassword,
  sessionData,
  sessionResponse,
  privateJson,
  randomToken,
  requestSession,
  sessionCookie,
  trustedOrigin,
  verifyPassword,
} from "@/lib/security/auth";

const address = z.object({ email: emailSchema }).strict();
const login = address.extend({ password: existingPassword });
const password = z.string().refine(validPassword);
const change = z.object({ current: existingPassword, password }).strict();
const exchange = z
  .object({
    purpose: z.enum(["verify", "recover"]),
    email: emailSchema,
    code: z.string().regex(/^[0-9]{6}$/),
  })
  .strict();
const complete = z.object({ intent: z.string().length(64), password }).strict();
const invalid = () =>
  privateJson({ error: "This code is invalid, expired or already used." }, 410);
const policyError = () =>
  privateJson(
    {
      error:
        "Use 8–128 characters with uppercase, lowercase, a number and a symbol.",
    },
    400,
  );
function fingerprint(purpose: Purpose, type: "grant", value: string) {
  return digest(`vp:v3:${purpose}:${type}:${value}`);
}
function proofCookie(purpose: Purpose) {
  return "vp_" + purpose;
}
const proofOptions = {
  path: "/api/account",
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
};
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ action: string }> },
) {
  if ((await context.params).action !== "session")
    return privateJson({ error: "Unknown action." }, 404);
  const session = await requestSession(request);
  return session
    ? privateJson({ user: session.user })
    : privateJson({ error: "Sign in required." }, 401);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ action: string }> },
) {
  const start = performance.now();
  const times: string[] = [];
  async function timed<T>(name: string, fn: () => Promise<T>) {
    const before = performance.now();
    try {
      return await fn();
    } finally {
      times.push(name + ";dur=" + Math.round(performance.now() - before));
    }
  }
  async function prepare(value: string) {
    const result = await timed("screen", () => screen(value));
    if (result === "unavailable")
      return privateJson(
        { error: "Password safety check unavailable. Try again in a moment." },
        503,
      );
    if (result === "blocked")
      return privateJson(
        {
          error:
            "This password is common or has appeared in a breach. Choose a different password.",
        },
        400,
      );
    return timed("hash", () => hashPassword(value));
  }
  const response = await handle();
  response.headers.set(
    "Server-Timing",
    [...times, "total;dur=" + Math.round(performance.now() - start)].join(", "),
  );
  return response;
  async function handle() {
    if (!allowedOrigin(request))
      return privateJson({ error: "Invalid request origin." }, 403);
    const { action } = await context.params;
    try {
      if (!(await timed("db", () => consumeLimit("account:all", 160, 60000)))) {
        return privateJson(
          { error: "Too many attempts. Try again shortly." },
          429,
        );
      }
      if (action === "logout") {
        const session = await requestSession(request);
        if (session)
          await database.session.deleteMany({
            where: { tokenHash: session.tokenHash },
          });
        return clearSession(privateJson({ success: true }));
      }
      let input: unknown;
      try {
        input = await readJson(request, 4096);
      } catch (error) {
        return privateJson(
          { error: "Invalid request." },
          error instanceof BodyLimitError ? 413 : 400,
        );
      }

      const ip = clientIP(request);
      const limited = () =>
        privateJson({ error: "Too many requests. Try again later." }, 429);
      if (!ip)
        return privateJson({ error: "Request source unavailable." }, 503);
      if (
        action === "login" &&
        !(await consumeLimit("login-ip:" + ip, 60, 900000))
      )
        return limited();
      if (action === "login") {
        const parsed = login.safeParse(input);
        if (!parsed.success)
          return privateJson(
            { error: "Enter a valid email and password." },
            400,
          );
        const { email, password } = parsed.data;
        if (
          !(await consumeLimit(`account:${action}:${email}`, 8, 15 * 60 * 1000))
        ) {
          return privateJson(
            { error: "Too many attempts. Try again later." },
            429,
          );
        }
        const previous = request.cookies.get(sessionCookie)?.value;
        const user = await database.user.findUnique({ where: { email } });
        const verified = await timed("hash", () =>
          verifyPassword(password, user?.passwordHash),
        );
        if (!user?.emailVerifiedAt || !verified)
          return privateJson({ error: "Invalid email or password." }, 401);
        const response = await issueSession(
          user.id,
          user.passwordHash,
          previous,
        );
        if (response.ok) accountEvent(request, user.id, "login_completed");
        return forget(response);
      }

      if (action === "register" || action === "recover") {
        const parsed = address.safeParse(input);
        if (!parsed.success)
          return privateJson({ error: "Enter a valid email address." }, 400);
        const key = otpKey();
        const delivery = accountDelivery(request);
        if (!delivery || !key)
          return privateJson(
            { error: "Email delivery is temporarily unavailable." },
            503,
          );
        const { email } = parsed.data;
        const purpose = action === "register" ? "verify" : "recover";
        if (!(await consumeLimit("otp:send-ip:" + ip, 20, 3600000)))
          return limited();
        const allowed =
          (await consumeLimit("send:" + email, 1, 60000)) &&
          (await consumeLimit(`account:${purpose}:${email}`, 3, 3600000));
        // All eligibility-dependent work runs after the same public response.
        if (delivery.local) {
          const developmentCode = allowed
            ? await issueCode(email, purpose, key)
            : undefined;
          return privateJson(
            { success: true, developmentCode, local: true },
            202,
          );
        }
        if (allowed)
          after(async () => {
            let stage = "issuance",
              since = performance.now();
            try {
              const code = await issueCode(email, purpose, key);
              if (!code) return;
              stage = "delivery";
              since = performance.now();
              await sendCode(email, delivery.origin, purpose, code);
              console.info(
                "Account delivery ms",
                Math.round(performance.now() - since),
              );
            } catch {
              console.warn(
                "Account email failed",
                stage,
                Math.round(performance.now() - since),
              );
            }
          });
        return privateJson({ success: true }, 202);
      }
      if (action === "verify") {
        const key = otpKey();
        if (!key)
          return privateJson(
            { error: "Verification is temporarily unavailable." },
            503,
          );
        if (!(await consumeLimit("otp:verify-ip:" + ip, 60, 900000)))
          return limited();
        const parsed = exchange.safeParse(input);
        if (!parsed.success) return invalid();
        const { email, purpose, code } = parsed.data;
        if (!(await consumeLimit("otp:verify-account:" + email, 20, 900000)))
          return limited();
        const grant = randomToken();
        const tokenHash = fingerprint(purpose, "grant", grant);
        const row = await exchangeCode(email, purpose, code, key, tokenHash);
        if (!row)
          return privateJson(
            {
              error:
                "Incorrect, expired or used code. Check your latest email or request a new code after five failed attempts.",
            },
            400,
          );
        const response = privateJson({
          email,
          intent: digest("intent:" + grant),
        });
        response.cookies.set(proofCookie(purpose), grant, {
          ...proofOptions,
          expires: row.expiresAt,
        });
        return response;
      }
      if (action === "activate" || action === "reset") {
        const activation = action === "activate";
        const purpose = activation ? "verify" : "recover";
        const grant = request.cookies.get(proofCookie(purpose))?.value;
        if (!grant || !/^[\w-]{43}$/.test(grant)) return invalid();
        const parsed = complete.safeParse(input);
        if (!parsed.success) return policyError();
        if (parsed.data.intent !== digest("intent:" + grant)) return invalid();
        const tokenHash = fingerprint(purpose, "grant", grant);
        const record = await database.passwordReset.findUnique({
          where: { tokenHash },
        });
        if (!record || record.expiresAt <= new Date()) return invalid();
        const { userId } = record;
        if (!(await consumeLimit("finish:" + userId, 8, 900000)))
          return privateJson(
            { error: "Too many attempts. Try again later." },
            429,
          );
        const hash = await prepare(parsed.data.password);
        if (typeof hash !== "string") return hash;
        const session = activation ? randomToken() : undefined;
        if (!(await replacePassword(userId, hash, { tokenHash, session })))
          return invalid();
        if (activation) {
          accountEvent(request, userId, "signup_completed");
          accountEvent(request, userId, "email_verified");
        }
        const result = session
          ? forget(sessionResponse(session))
          : clearSession(privateJson({ success: true }));
        result.cookies.set(proofCookie(purpose), "", {
          ...proofOptions,
          maxAge: 0,
        });
        return result;
      }
      if (action === "change-password") {
        const session = await requestSession(request);
        if (!session) return privateJson({ error: "Sign in required." }, 401);
        if (
          !(await consumeLimit(`change:${session.userId}`, 6, 15 * 60 * 1000))
        ) {
          return privateJson({ error: "Too many attempts." }, 429);
        }
        const parsed = change.safeParse(input);
        if (!parsed.success) return policyError();
        const user = await database.user.findUniqueOrThrow({
          where: { id: session.userId },
        });
        if (!(await verifyPassword(parsed.data.current, user.passwordHash))) {
          return privateJson({ error: "Current password is incorrect." }, 400);
        }
        const hash = await prepare(parsed.data.password);
        if (typeof hash !== "string") return hash;
        if (
          !(await replacePassword(user.id, hash, {
            previous: user.passwordHash,
          }))
        ) {
          return privateJson(
            { error: "Password changed elsewhere. Sign in again." },
            409,
          );
        }
        return clearSession(privateJson({ success: true }));
      }
      return privateJson({ error: "Unknown action." }, 404);
    } catch (error) {
      const candidate =
        typeof error === "object" && error !== null && "code" in error
          ? error.code
          : undefined;
      const code =
        typeof candidate === "string" && /^P\d{4}$/.test(candidate)
          ? candidate
          : "internal";
      console.error("Account request failed", code);
      return privateJson(
        { error: "Account request could not be completed." },
        500,
      );
    }
  }
}

async function issueCode(email: string, purpose: Purpose, key: Buffer) {
  return database.$transaction(async (tx) => {
    if (purpose === "verify")
      await tx.user.createMany({
        data: { email, passwordHash: "!pending" },
        skipDuplicates: true,
      });
    const [user] = await tx.$queryRaw<
      { id: string; emailVerifiedAt: Date | null }[]
    >`SELECT id,"emailVerifiedAt" FROM "User" WHERE email=${email} FOR UPDATE`;
    if (!user || !!user.emailVerifiedAt !== (purpose === "recover")) return;
    const where = { userId: user.id };
    const previous = await tx.passwordReset.findFirst({
      where,
      select: { tokenHash: true },
    });
    const { code, tokenHash } = challenge(
      key,
      user.id,
      purpose,
      previous?.tokenHash,
    );
    await tx.passwordReset.deleteMany({ where });
    await tx.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + lifetimeMs),
      },
    });
    return code;
  });
}
// All issuance, exchange and final password writes lock User first.
async function exchangeCode(
  email: string,
  purpose: Purpose,
  code: string,
  key: Buffer,
  grantHash: string,
) {
  return database.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw<
      { id: string; emailVerifiedAt: Date | null }[]
    >`SELECT id,"emailVerifiedAt" FROM "User" WHERE email=${email} FOR UPDATE`;
    if (!user || !!user.emailVerifiedAt !== (purpose === "recover"))
      return null;
    const row = await tx.passwordReset.findFirst({
      where: {
        userId: user.id,
        expiresAt: { gt: new Date() },
        tokenHash: { startsWith: "otp3:" + purpose + ":" },
      },
    });
    if (!row) return null;
    const result = checkChallenge(key, user.id, purpose, row.tokenHash, code);
    if (!result) return null;
    const where = { tokenHash: row.tokenHash, expiresAt: { gt: new Date() } };
    const next = result.valid ? grantHash : result.retry;
    if (!next) {
      await tx.passwordReset.deleteMany({ where });
      return null;
    }
    const changed = await tx.passwordReset.updateMany({
      where,
      data: { tokenHash: next },
    });
    return result.valid && changed.count === 1 ? row : null;
  });
}
async function replacePassword(
  userId: string,
  passwordHash: string,
  check: { tokenHash: string; session?: string } | { previous: string },
) {
  return database.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw<
      { emailVerifiedAt: Date | null; passwordHash: string }[]
    >`SELECT "emailVerifiedAt","passwordHash" FROM "User" WHERE id=${userId} FOR UPDATE`;
    if (!user) return false;
    const session = "tokenHash" in check ? check.session : undefined;
    if (!!user.emailVerifiedAt === !!session) return false;
    if ("tokenHash" in check) {
      const used = await tx.passwordReset.deleteMany({
        where: {
          userId,
          tokenHash: check.tokenHash,
          expiresAt: { gt: new Date() },
        },
      });
      if (used.count !== 1) return false;
    } else if (user.passwordHash !== check.previous) return false;
    await tx.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        ...(session ? { emailVerifiedAt: new Date() } : {}),
      },
    });
    await tx.session.deleteMany({ where: { userId } });
    await tx.passwordReset.deleteMany({ where: { userId } });
    if (session) {
      await tx.$queryRaw`SELECT set_config('jobpilot.user_id', ${userId}, true)`;
      await recordProductEvent(tx, userId, "REGISTERED");
      await tx.session.create({ data: sessionData(userId, session) });
    }
    return true;
  });
}
function accountDelivery(request: NextRequest) {
  const origin = trustedOrigin(request);
  if (!origin) return null;
  const local =
    process.env.NODE_ENV !== "production" &&
    process.env.JOBPILOT_LOCAL_RESET === "1" &&
    ["localhost", "127.0.0.1"].includes(new URL(origin).hostname);
  const endpoint = process.env.JOBPILOT_RESET_WEBHOOK;
  const secret = process.env.JOBPILOT_RESET_WEBHOOK_SECRET;
  const resend =
    process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS !== "1" &&
    !endpoint &&
    !!process.env.RESEND_API_KEY &&
    !!process.env.VEYRPATH_EMAIL_FROM;
  if (!local && process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS === "1")
    return null;
  if (
    !local &&
    !resend &&
    (!endpoint || !secret || new URL(endpoint).protocol !== "https:")
  )
    return null;
  return { origin, local };
}
