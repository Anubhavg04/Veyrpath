import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

// Hash of the production pool hostname and database path only. No role or password.
const productionTarget =
  "1f794edee58ffee39e8cc5c1e0bfca4fdc434deea1820b67ce8ff5f412925acb";
export function targetId(url) {
  return createHash("sha256")
    .update(url.hostname + url.pathname)
    .digest("hex");
}

export function releaseErrors(env, expected = productionTarget) {
  const production = env.VERCEL_ENV === "production";
  if (!production && env.VERCEL_ENV !== "preview") {
    return env.VERCEL === "1" ? ["VERCEL_ENV"] : [];
  }
  const errors = [];
  const requireValue = (key, value) => {
    if (env[key] !== value) errors.push(key);
  };
  const forbid = (...keys) => {
    for (const key of keys) if (env[key]) errors.push(key);
  };
  // Migration credentials belong only in the isolated administrative runner.
  forbid(
    "DIRECT_URL",
    "DATABASE_URL_POOLED",
    "POSTGRES_URL_NON_POOLING",
    "POSTGRES_PRISMA_URL",
    "POSTGRES_URL",
    "POSTGRES_PASSWORD",
    "NEON_API_KEY",
    "JOBPILOT_AI_FIXTURE_ORIGIN",
    "JOBPILOT_GMAIL_FIXTURE_ORIGIN",
    "OPENAI_API_KEY",
    "OPENROUTER_API_KEY",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_REDIRECT_URI",
    "JOBPILOT_GMAIL_ENCRYPTION_KEY",
    "PHASE3D_ISOLATED_KEY",
  );
  for (const key of Object.keys(env)) {
    if (
      /^NEXT_PUBLIC_.*(DATABASE|TOKEN|SECRET|PASSWORD|API_KEY|DIRECT_URL|POSTGRES|RESEND)/i.test(
        key,
      )
    )
      forbid(key);
  }
  requireValue("VEYRPATH_GMAIL_ENABLED", "0");
  requireValue("VEYRPATH_AI_ENABLED", "0");
  requireValue("JOBPILOT_LOCAL_RESET", "0");
  try {
    const db = new URL(env.DATABASE_URL);
    if (
      db.protocol !== "postgresql:" ||
      db.username !== "jobpilot_app" ||
      !db.password ||
      !/^[a-z0-9-]+-pooler\.[a-z0-9.-]+\.neon\.tech$/.test(db.hostname) ||
      (db.port && db.port !== "5432") ||
      db.hash ||
      !["require", "verify-full"].includes(db.searchParams.get("sslmode")) ||
      db.searchParams.get("channel_binding") !== "require" ||
      [...db.searchParams.keys()].some(
        (k) =>
          ![
            "sslmode",
            "channel_binding",
            "connection_limit",
            "pool_timeout",
            "connect_timeout",
          ].includes(k) || db.searchParams.getAll(k).length !== 1,
      ) ||
      (targetId(db) === expected) !== production
    )
      errors.push("DATABASE_URL");
  } catch {
    errors.push("DATABASE_URL");
  }
  if (
    !/^[a-f0-9]{64}$/i.test(env.VEYRPATH_OTP_SECRET ?? "") ||
    new Set((env.VEYRPATH_OTP_SECRET ?? "").toLowerCase()).size < 8
  )
    errors.push("VEYRPATH_OTP_SECRET");
  forbid("JOBPILOT_PASSWORD_FIXTURE_ORIGIN");
  if (!production) {
    requireValue("VEYRPATH_ANALYTICS", "0");
    if (
      !/^https:\/\/[a-z0-9.-]+$/.test(env.JOBPILOT_ORIGIN ?? "") ||
      env.JOBPILOT_ORIGIN === "https://veyrpath.site"
    )
      errors.push("JOBPILOT_ORIGIN");
    return errors;
  }
  requireValue("JOBPILOT_ORIGIN", "https://veyrpath.site");
  requireValue("JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS", "0");
  requireValue("VEYRPATH_EMAIL_FROM", "Veyrpath <noreply@mail.veyrpath.site>");
  forbid(
    "JOBPILOT_RESET_WEBHOOK",
    "JOBPILOT_RESET_WEBHOOK_SECRET",
    "VEYRPATH_AUTOMATED_TEST",
  );
  if (!/^re_[a-zA-Z0-9_-]{16,}$/.test(env.RESEND_API_KEY ?? ""))
    errors.push("RESEND_API_KEY");
  if (env.VEYRPATH_ANALYTICS === "1") {
    requireValue("POSTHOG_REGION", "us");
    if (!/^phc_[a-zA-Z0-9_-]+$/.test(env.POSTHOG_PROJECT_TOKEN ?? ""))
      errors.push("POSTHOG_PROJECT_TOKEN");
    if ((env.VEYRPATH_ANALYTICS_SECRET?.length ?? 0) < 32)
      errors.push("VEYRPATH_ANALYTICS_SECRET");
  } else requireValue("VEYRPATH_ANALYTICS", "0");
  return errors;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const issues = releaseErrors(process.env);
  if (issues.length) {
    console.error("Unsafe or missing deployment settings", issues.join(", "));
    process.exitCode = 1;
  }
}
