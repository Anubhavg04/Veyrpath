import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createRequire } from "node:module";
import ts from "typescript";
const env = {
  ...parseEnv(readFileSync("docs/vercel-production.env.example", "utf8")),
  NODE_ENV: "production",
  VEYRPATH_OTP_SECRET: randomBytes(32).toString("hex"),
  RESEND_API_KEY: "synthetic-only",
};
let call;
function load(file, mock) {
  const mod = {};
  const path = new URL("../src/lib/security/" + file + ".ts", import.meta.url);
  const code = ts.transpile(readFileSync(path, "utf8"), {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  });
  new Function("exports", "require", "process", "fetch", code)(
    mod,
    createRequire(path),
    { env },
    mock,
  );
  return mod;
}
const { sendCode } = load("account-email", async (url, opts) => {
  call = { url, opts };
  return { ok: true };
});
const args = [
  "fixture@example.invalid",
  env.JOBPILOT_ORIGIN,
  "verify",
  "012345",
];
for (const purpose of ["verify", "recover"]) {
  args[2] = purpose;
  await sendCode(...args);
  const { url, opts } = call;
  const payload = JSON.parse(opts.body);
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(opts.redirect, "error");
  assert.equal(payload.from, "Veyrpath <noreply@mail.veyrpath.site>");
  assert.equal(payload.subject.startsWith("Verify"), purpose === "verify");
  assert.match(opts.headers["Idempotency-Key"], /^[a-f0-9-]{36}$/);
  const target =
    env.JOBPILOT_ORIGIN +
    (purpose === "verify" ? "/auth/verify" : "/auth/reset");
  for (const body of [payload.text, payload.html]) {
    assert.match(body, /012345/);
    assert.match(body, /10 minutes/);
    assert.ok(!body.includes(env.RESEND_API_KEY));
    assert.deepEqual(body.match(/https:[^\s"]+/g), [target]);
  }
  assert.ok(payload.attachments[0].content.length > 100);
  assert.match(payload.html, /prefers-color-scheme/);
}
await assert.rejects(
  load("account-email", async () => ({ ok: false })).sendCode(...args),
);
env.RESEND_API_KEY = "";
await assert.rejects(sendCode(...args));
for (const failure of [
  async () => ({ status: 200, text: async () => "invalid" }),
  async () => {
    throw Error();
  },
]) {
  assert.equal(
    await load("screen", failure).screen("Synthetic-8-test"),
    "unavailable",
  );
}
console.log(
  "Mocked Resend, link privacy, expiration, fallback, sender, failure and screening checks passed.",
);

// Run the real production handler against an in-memory delivery queue.
env.RESEND_API_KEY = "synthetic-only";
const req = createRequire(import.meta.url);
const { z } = req("zod");
const { createHash } = req("node:crypto");
const digest = (v) => createHash("sha256").update(v).digest("hex");
const jobs = [];
let verified = false,
  saved,
  sends = 0;
const tx = {
  user: { createMany: async () => {} },
  $queryRaw: async () => [
    { id: "fictional", emailVerifiedAt: verified ? new Date() : null },
  ],
  passwordReset: {
    findFirst: async () => null,
    deleteMany: async () => {},
    create: async ({ data }) => {
      saved = data;
    },
  },
};
const mocks = {
  "next/server": { after: (job) => jobs.push(job) },
  "@/lib/security/otp": load("otp"),
  "@/lib/security/input": { readJson: async () => ({ email: args[0] }) },
  "@/lib/security/auth": {
    existingPassword: z.string(),
    emailSchema: z.string(),
    consumeLimit: async () => true,
    allowedOrigin: () => true,
    trustedOrigin: () => env.JOBPILOT_ORIGIN,
    digest,
    privateJson: (body, status) => Response.json(body, { status }),
  },
  "@/lib/security/account-email": {
    sendCode: async (...data) => {
      sends++;
      await sendCode(...data);
    },
  },
  "@/lib/password-policy": { validPassword: () => true },
  "@/lib/security/screen": {},
  "@/lib/product/telemetry": {},
  "@/lib/product/events": {},
  "@/lib/prisma": { database: { $transaction: (fn) => fn(tx) } },
};
const route = {};
const source = readFileSync("src/app/api/account/[action]/route.ts", "utf8");
new Function(
  "exports",
  "require",
  "process",
  ts.transpile(source, {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  }),
)(route, (id) => mocks[id] ?? req(id), { env });
const request = (action) =>
  route.POST({}, { params: Promise.resolve({ action }) });
for (const action of ["register", "recover"]) {
  for (verified of [false, true]) {
    const before = sends;
    const response = await request(action);
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { success: true });
    assert.equal(sends, before);
    await jobs.shift()();
    const eligible = verified === (action === "recover");
    assert.equal(sends, before + Number(eligible));
    if (eligible) {
      const body = JSON.parse(call.opts.body);
      const code = body.text.match(/\b\d{6}\b/)[0];
      const { otpKey, checkChallenge } = mocks["@/lib/security/otp"];
      const purpose = verified ? "recover" : "verify";
      const check = (key, id, p) =>
        checkChallenge(key, id, p, saved.tokenHash, code)?.valid;
      assert.ok(check(otpKey(), "fictional", purpose));
      assert.ok(!check(Buffer.alloc(32), "fictional", purpose));
      assert.ok(!check(otpKey(), "other", purpose));
      assert.ok(!check(otpKey(), "fictional", verified ? "verify" : "recover"));
      assert.ok(
        saved.expiresAt - Date.now() > 590000 &&
          saved.expiresAt - Date.now() <= 600000,
      );
    }
  }
}
env.RESEND_API_KEY = "";
assert.equal((await request("register")).status, 503);
console.log(
  "Generic production responses, purpose-bound digests, eligibility and deferred delivery passed.",
);

env.VERCEL = "1";
const { clientIP } = mocks["@/lib/security/otp"];
assert.equal(
  clientIP({ headers: new Headers({ "x-forwarded-for": "203.0.113.9" }) }),
  null,
);
assert.equal(
  clientIP({
    headers: new Headers({
      "x-forwarded-for": "203.0.113.9",
      "x-vercel-forwarded-for": "192.0.2.1",
    }),
  }),
  "192.0.2.1",
);
assert.equal(
  clientIP({
    headers: new Headers({
      "x-vercel-forwarded-for": "192.0.2.1, 203.0.113.4",
    }),
  }),
  null,
);
