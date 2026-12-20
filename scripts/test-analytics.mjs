// Exercises the actual TypeScript implementation with local SDK doubles and no network.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
const require = createRequire(import.meta.url);
const jobs = [],
  sent = [],
  jar = new Map();
const env = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  VEYRPATH_ANALYTICS: "1",
  POSTHOG_PROJECT_TOKEN: "fixture",
  VEYRPATH_ANALYTICS_SECRET: "x".repeat(32),
};
const mock = {
  "next/server": { after: (fn) => jobs.push(fn) },
  "posthog-node": {
    PostHog: class {
      capture(m) {
        sent.push(m);
      }
      async shutdown() {
        throw Error("offline");
      }
    },
  },
  "next/navigation": {},
  react: {},
  "react/jsx-runtime": {},
  "@vercel/analytics/next": {},
  "@vercel/speed-insights/next": {},
};
function load(file, suffix = "") {
  const source = fs.readFileSync(file, "utf8") + suffix;
  const exports = {};
  const js = ts.transpile(source, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  });
  new Function("exports", "require", "process", "location", js)(
    exports,
    (n) => mock[n] ?? require(n),
    { env },
    { origin: "https://example.invalid" },
  );
  return exports;
}
mock["@/lib/beta"] = load("src/lib/beta.ts");
const a = load("src/lib/product/telemetry.ts");
const { safe } = load("src/components/beta-metrics.tsx", "\nexport {safe}");
for (const url of [
  "/auth/reset?token=private",
  "/crm/private",
  "/api/auth/callback/google?code=private",
  "https://elsewhere.invalid/",
])
  assert.equal(safe({ url }), null);
assert.equal(
  safe({ url: "/today?token=private#private" }).url,
  "https://example.invalid/today",
);
const req = {
  cookies: { get: (key) => jar.get(key) },
  headers: new Headers(),
  nextUrl: new URL("https://example.invalid/api/generate?private"),
};
const res = {
  cookies: { set: (key, value, options) => jar.set(key, { value, options }) },
};
for (const mode of ["development", "preview"]) {
  env.VERCEL_ENV = mode;
  assert(!a.measurable(req));
}
env.VERCEL_ENV = "production";
env.VEYRPATH_AUTOMATED_TEST = "1";
assert(!a.measurable(req));
delete env.VEYRPATH_AUTOMATED_TEST;
req.headers.set("sec-gpc", "1");
assert(!a.measurable(req));
req.headers.delete("sec-gpc");
a.visit(req, res, "landing_viewed");
a.accountEvent(req, "private", "signup_completed");
a.forget(res);
assert.equal(jar.get(a.visitorCookie).options.maxAge, 0);
a.accountEvent(req, "private", "signup_completed");
for (const status of [200, 400, 429, 502, 504]) {
  const r = await a.collect(req, "private", async () => {
    a.signal("outreach_generated");
    return new Response("private", { status });
  });
  assert.equal(r.status, status);
}
await assert.rejects(
  a.collect(req, "private", async () => {
    a.signal("profile_completed");
    throw Error("rollback");
  }),
);
for (const job of jobs) await job();
assert.deepEqual(
  sent.map((x) => x.event),
  [
    "landing_viewed",
    "$identify",
    "signup_completed",
    "signup_completed",
    "outreach_generated",
    "quota_reached",
    "ai_request_failed",
    "ai_request_failed",
  ],
);
assert.equal(sent[0].distinctId, sent[1].properties.$anon_distinct_id);
assert.equal(sent[2].uuid, sent[3].uuid);
assert(!JSON.stringify(sent).includes("private"));
assert.equal(mock["@/lib/beta"].aiEnabled(), false);
assert.equal(mock["@/lib/beta"].gmailEnabled(), false);
console.log(
  "Environment, SDK failure, URL filtering, identity, duplicate keys, post-commit and failure signals passed.",
);
