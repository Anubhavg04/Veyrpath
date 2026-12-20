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
  passwordSchema,
  privateJson,
  randomToken,
  requestSession,
  sessionCookie,
  trustedOrigin,
  verifyPassword,
} from "@/lib/security/auth";

const credentials = z.object({ email: emailSchema, password: passwordSchema });
const login = credentials.extend({ password: z.string().min(1).max(128) });
const recovery = z.object({ email: emailSchema });
const reset = z.object({
  token: z.string().regex(/^[\w-]{43}$/),
  password: passwordSchema,
});
const change = z.object({
  current: z.string().min(1).max(128),
  password: passwordSchema,
});
const generic = {
  success: true,
  message: "If that address has an account, reset instructions will be sent.",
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
  if (!allowedOrigin(request))
    return privateJson({ error: "Invalid request origin." }, 403);
  const { action } = await context.params;
  try {
    if (!(await consumeLimit("account:all", 160, 60000))) {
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
    if (action === "register" || action === "login") {
      const parsed = (action === "register" ? credentials : login).safeParse(
        input,
      );
      if (!parsed.success)
        return privateJson({ error: "Enter a valid email and password." }, 400);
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
      if (action === "register") {
        const delivery = accountDelivery(request);
        if (!delivery)
          return privateJson(
            { error: "Account email delivery is not configured." },
            503,
          );
        const passwordHash = await hashPassword(password);
        const [created] = await database.user.createManyAndReturn({
          data: { email, passwordHash },
          skipDuplicates: true,
          select: { id: true },
        });
        if (created) accountEvent(request, created.id, "signup_completed");
        const message = {
          success: true,
          message:
            "Check your email to verify the address and set your password.",
        };
        if (delivery.local) {
          const developmentLink = await makeReset(email, delivery.origin, true);
          return privateJson(
            {
              success: true,
              message: developmentLink
                ? "No email is sent in local development. Follow the link below within 30 minutes and set your password to finish verification."
                : "No email is sent in local development. Try signing in or use Forgot password.",
              developmentLink,
            },
            202,
          );
        }
        deliver(email, delivery, true);
        return forget(privateJson(message, 202));
      }
      const user = await database.user.findUnique({ where: { email } });
      const verified = await verifyPassword(password, user?.passwordHash);
      if (!user?.emailVerifiedAt || !verified)
        return privateJson({ error: "Invalid email or password." }, 401);
      const response = await issueSession(user.id, user.passwordHash, previous);
      if (response.ok) accountEvent(request, user.id, "login_completed");
      return forget(response);
    }
    if (action === "recover") {
      const parsed = recovery.safeParse(input);
      if (!parsed.success)
        return privateJson({ error: "Enter a valid email address." }, 400);
      const { email } = parsed.data;
      const allowed = await consumeLimit(`reset:${email}`, 3, 60 * 60 * 1000);
      if (!allowed) return privateJson(generic);
      const delivery = accountDelivery(request);
      if (delivery?.local) {
        const developmentLink = await makeReset(email, delivery.origin);
        return privateJson({ ...generic, developmentLink });
      }
      if (delivery) deliver(email, delivery, false);
      return privateJson(generic);
    }
    if (action === "reset") {
      const parsed = reset.safeParse(input);
      if (!parsed.success)
        return privateJson({ error: "Invalid reset request." }, 400);
      const tokenHash = digest(parsed.data.token);
      const candidate = await database.passwordReset.findUnique({
        where: { tokenHash },
      });
      if (!candidate || candidate.expiresAt <= new Date()) {
        return privateJson(
          { error: "Reset link expired or already used." },
          400,
        );
      }
      const hash = await hashPassword(parsed.data.password);
      const completed = await replacePassword(candidate.userId, hash, {
        tokenHash,
      });
      if (completed === "verified")
        accountEvent(request, candidate.userId, "email_verified");
      if (!completed)
        return privateJson(
          { error: "Reset link expired or already used." },
          400,
        );
      return clearSession(privateJson({ success: true }));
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
      if (!parsed.success)
        return privateJson({ error: "Enter both passwords." }, 400);
      const user = await database.user.findUniqueOrThrow({
        where: { id: session.userId },
      });
      if (!(await verifyPassword(parsed.data.current, user.passwordHash))) {
        return privateJson({ error: "Current password is incorrect." }, 400);
      }
      const hash = await hashPassword(parsed.data.password);
      if (
        !(await replacePassword(user.id, hash, { previous: user.passwordHash }))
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

async function makeReset(
  email: string,
  origin: string,
  unverifiedOnly = false,
) {
  const user = await database.user.findUnique({ where: { email } });
  if (!user || (unverifiedOnly && user.emailVerifiedAt)) return undefined;
  const token = randomToken();
  await database.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    await tx.passwordReset.deleteMany({ where: { userId: user.id } });
    await tx.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: digest(token),
        expiresAt: new Date(Date.now() + 30 * 60000),
      },
    });
  });
  const url = new URL("/auth/reset", origin);
  // Keep production bearer links out of HTTP access logs.
  if (process.env.NODE_ENV === "production") url.hash = "token=" + token;
  else url.searchParams.set("token", token);
  return url.toString();
}

async function replacePassword(
  userId: string,
  passwordHash: string,
  check: { tokenHash: string } | { previous: string },
) {
  return database.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    if ("tokenHash" in check) {
      const used = await tx.passwordReset.deleteMany({
        where: {
          userId,
          tokenHash: check.tokenHash,
          expiresAt: { gt: new Date() },
        },
      });
      if (used.count !== 1) return false;
    } else {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (user?.passwordHash !== check.previous) return false;
    }
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailVerifiedAt: true },
    });
    await tx.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        ...("tokenHash" in check && !user.emailVerifiedAt
          ? { emailVerifiedAt: new Date() }
          : {}),
      },
    });
    if ("tokenHash" in check && !user.emailVerifiedAt) {
      await tx.$queryRaw`SELECT set_config('jobpilot.user_id', ${userId}, true)`;
      await recordProductEvent(tx, userId, "REGISTERED");
    }
    await tx.session.deleteMany({ where: { userId } });
    await tx.passwordReset.deleteMany({ where: { userId } });
    return "tokenHash" in check && !user.emailVerifiedAt
      ? ("verified" as const)
      : true;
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
  return { origin, local, endpoint, secret, resend };
}

function deliver(
  email: string,
  delivery: NonNullable<ReturnType<typeof accountDelivery>>,
  unverifiedOnly: boolean,
) {
  after(async () => {
    try {
      const resetUrl = await makeReset(email, delivery.origin, unverifiedOnly);
      if (!resetUrl) return;
      if (delivery.resend) {
        const subject = unverifiedOnly
          ? "Verify your Veyrpath account"
          : "Reset your Veyrpath password";
        const sent = await fetch("https://api.resend.com/emails", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + process.env.RESEND_API_KEY,
            "Idempotency-Key": digest(resetUrl),
          },
          body: JSON.stringify({
            from: process.env.VEYRPATH_EMAIL_FROM,
            to: [email],
            subject,
            text:
              subject +
              " within 30 minutes. Open this link to set your password. If you did not request this, ignore this message.\n\n" +
              resetUrl,
          }),
        });
        if (!sent.ok) throw Error();
        return;
      }
      if (!delivery.endpoint || !delivery.secret) return;
      const sent = await fetch(delivery.endpoint, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + delivery.secret,
        },
        body: JSON.stringify({
          email,
          resetUrl,
          purpose: unverifiedOnly ? "verify" : "reset",
        }),
      });
      if (!sent.ok) throw Error();
    } catch {
      console.warn("Account email delivery unavailable");
    }
  });
}
