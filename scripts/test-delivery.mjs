// Isolated production email integration test. All imports that can use a network are replaced.
import { strict as assert } from "node:assert";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import ts from "typescript";
import { z } from "zod";

const config = parseEnv(
  readFileSync("docs/vercel-production.env.example", "utf8"),
);
const env = {
  ...config,
  NODE_ENV: "production",
  RESEND_API_KEY: "synthetic-only",
};
const jobs = [],
  mail = [],
  resets = [];
const digest = (v) => createHash("sha256").update(v).digest("hex");
const database = {
  user: {
    findUnique: async () => ({ id: "fictional", emailVerifiedAt: null }),
  },
  $transaction: async (fn) =>
    fn({
      $queryRaw: async () => [],
      passwordReset: {
        deleteMany: async () => {},
        create: async ({ data }) => resets.push(data),
      },
    }),
};
const modules = {
  "next/server": { after: (fn) => jobs.push(fn) },
  zod: { z },
  "@/lib/prisma": { database },
  "@/lib/security/auth": {
    trustedOrigin: () => env.JOBPILOT_ORIGIN,
    emailSchema: z.string(),
    passwordSchema: z.string(),
    randomToken: () => randomBytes(32).toString("base64url"),
    digest,
  },
  "@/lib/product/telemetry": {},
  "@/lib/product/events": {},
  "@/lib/security/input": {},
};
function load(file, extra, imports, globals) {
  const js = ts.transpileModule(readFileSync(file, "utf8") + extra, {
    fileName: file,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const out = {};
  new Function("exports", "require", ...Object.keys(globals), js)(
    out,
    (n) => {
      assert(Object.hasOwn(imports, n));
      return imports[n];
    },
    ...Object.values(globals),
  );
  return out;
}
const route = load(
  "src/app/api/account/[action]/route.ts",
  "\nexport {accountDelivery,deliver}",
  modules,
  {
    process: { env },
    fetch: async (url, opts) => {
      mail.push({ url, opts });
      return { ok: true };
    },
  },
);
for (const verify of [true, false]) {
  const delivery = route.accountDelivery({});
  assert(delivery.resend && !delivery.local);
  route.deliver("candidate@example.invalid", delivery, verify);
  await jobs.shift()();
  const { url, opts } = mail.at(-1),
    payload = JSON.parse(opts.body);
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(opts.redirect, "error");
  assert.equal(payload.from, config.VEYRPATH_EMAIL_FROM);
  assert.equal(payload.subject.startsWith("Verify"), verify);
  assert(!payload.text.includes(env.RESEND_API_KEY));
  const link = new URL(payload.text.split("\n").at(-1));
  assert.equal(link.origin, env.JOBPILOT_ORIGIN);
  assert.equal(link.pathname, "/auth/reset");
  assert.equal(link.search, "");
  const token = new URLSearchParams(link.hash.slice(1)).get("token");
  assert.equal(digest(token), resets.at(-1).tokenHash);
  assert.equal(opts.headers["Idempotency-Key"], digest(link.href));
  let clean = false,
    submitted = false;
  const jsx = (type, props) => ({ type, props });
  const window = {
    location: link,
    history: {
      replaceState: (_state, _title, path) => {
        clean = path === "/auth/reset";
      },
    },
  };
  const { AccountForm } = load(
    "src/components/account-form.tsx",
    "",
    {
      "react/jsx-runtime": { jsx, jsxs: jsx },
      react: {
        useState: (v) => [v, () => {}],
        useRef: (v) => ({ current: v }),
        useEffect: (fn) => fn(),
      },
      "next/navigation": { useRouter: () => ({ replace() {} }) },
      "next/link": {},
      "@/components/ui/button": {},
      "@/components/ui/input": {},
      "@/components/ui/label": {},
    },
    {
      window,
      FormData: class extends Map {},
      fetch: async (target, opts) => {
        submitted =
          target === "/api/account/reset" &&
          JSON.parse(opts.body).token === token;
        return { ok: true, json: async () => ({}) };
      },
    },
  );
  const form = AccountForm({ mode: "reset" }).props.children.find(
    (node) => node?.type === "form",
  );
  await form.props.onSubmit({ preventDefault() {} });
  assert(clean && submitted);
}
assert.notEqual(resets[0].tokenHash, resets[1].tokenHash);
env.RESEND_API_KEY = "";
assert.equal(route.accountDelivery({}), null);
console.log(
  "Mocked verification and recovery, fragment removal, form submission and missing-key rejection passed.",
);
