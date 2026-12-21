import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { releaseErrors, targetId } from "./check-release.mjs";

const config = {
  ...parseEnv(readFileSync("docs/vercel-production.env.example", "utf8")),
  VERCEL_ENV: "production",
  VEYRPATH_OTP_SECRET: randomBytes(32).toString("hex"),
  DATABASE_URL:
    "postgresql://jobpilot_app:fixture@ep-example-pooler.test.neon.tech/neondb?sslmode=require&channel_binding=require",
  RESEND_API_KEY: "re_" + "x".repeat(20),
};
const id = targetId(new URL(config.DATABASE_URL));
const check = (changes) => releaseErrors({ ...config, ...changes }, id);
assert.deepEqual(check({}), []);
assert.deepEqual(releaseErrors({}), []);
for (const [key, value] of Object.entries({
  VEYRPATH_OTP_SECRET: "",
  DIRECT_URL: config.DATABASE_URL,
  JOBPILOT_LOCAL_RESET: "1",
  VEYRPATH_AI_ENABLED: "1",
  VEYRPATH_GMAIL_ENABLED: "1",
  JOBPILOT_ORIGIN: "https://example.invalid",
  JOBPILOT_RESET_WEBHOOK: "https://example.invalid",
  OPENROUTER_API_KEY: "fixture",
  NEXT_PUBLIC_RESEND_API_KEY: "fixture",
  RESEND_API_KEY: "<placeholder>",
}))
  assert(check({ [key]: value }).includes(key));
for (const url of [
  config.DATABASE_URL.replace("jobpilot_app", "owner"),
  config.DATABASE_URL.replace("ep-example", "ep-wrong"),
  config.DATABASE_URL.replace("require", "disable"),
  config.DATABASE_URL + "&sslmode=disable",
  config.DATABASE_URL + "&schema=other",
])
  assert(check({ DATABASE_URL: url }).includes("DATABASE_URL"));
assert(check({ VERCEL_ENV: "preview" }).includes("DATABASE_URL"));
assert(
  check({ VEYRPATH_ANALYTICS: "1", POSTHOG_PROJECT_TOKEN: "831877" }).includes(
    "POSTHOG_PROJECT_TOKEN",
  ),
);
assert.deepEqual(
  check({
    VEYRPATH_ANALYTICS: "1",
    POSTHOG_PROJECT_TOKEN: "phc_" + "x".repeat(24),
    POSTHOG_REGION: "us",
    VEYRPATH_ANALYTICS_SECRET: "x".repeat(64),
  }),
  [],
);
console.log(
  "Production, preview isolation, TLS, credentials, sender and provider gates passed.",
);
