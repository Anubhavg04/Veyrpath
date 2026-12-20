import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getCACertificates } from "node:tls";
import { parseEnv } from "node:util";

const settings = parseEnv(readFileSync(".env", "utf8"));
const migrateUrl = new URL(settings.DIRECT_URL);
const appUrl = new URL(settings.DATABASE_URL);
assert.equal(migrateUrl.protocol, "postgresql:");
assert.equal(appUrl.protocol, "postgresql:");
assert.ok(migrateUrl.hostname.endsWith(".neon.tech") && !migrateUrl.hostname.includes("-pooler."));
assert.equal(appUrl.hostname.replace("-pooler.", "."), migrateUrl.hostname);
assert.ok(appUrl.hostname.includes("-pooler.") && appUrl.username === "jobpilot_app");
assert.notEqual(appUrl.username, migrateUrl.username);
assert.equal(appUrl.pathname, migrateUrl.pathname);
for (const url of [appUrl, migrateUrl]) assert.equal(url.searchParams.get("sslmode"), "require");

const certFolder = mkdtempSync(join(tmpdir(), "jobpilot-neon-ca-"));
const certFile = join(certFolder, "roots.pem");
writeFileSync(certFile, getCACertificates("default").join("\n"));

function psql(url, input) {
  const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || "5432",
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)), PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password), PGSSLMODE: "verify-full", PGSSLROOTCERT: certFile,
    PGCONNECT_TIMEOUT: "12" };
  delete env.PGOPTIONS;
  const result = spawnSync("psql", ["-X","-w","-qAt","-v","ON_ERROR_STOP=1"],
    { env, input, encoding: "utf8", timeout: 25000 });
  if (result.status !== 0) {
    const failure = result.stderr ?? "";
    const reason = result.error?.code ?? [
      [/certificate|SSL/i, "TLS verification"], [/password authentication failed/i, "authentication"],
      [/could not translate host name|name resolution/i, "DNS lookup"], [/timeout expired/i, "connection timeout"],
      [/permission denied/i, "permission"], [/does not exist/i, "missing database object"],
    ].find(([pattern]) => pattern.test(failure))?.[1] ?? `psql exit ${result.status}`;
    throw new Error(`Neon SQL check failed (${reason}). No connection details were logged.`);
  }
  return result.stdout.trim();
}

function runPrisma(args) {
  const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], {
    env: { ...process.env, DATABASE_URL: appUrl.href, DIRECT_URL: migrateUrl.href,
      CHECKPOINT_DISABLE: "1", PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    encoding: "utf8", timeout: 90000,
  });
  if (result.status !== 0) throw new Error("Prisma " + args[1] + " failed. Code: "
    + ((result.stderr ?? "").match(/\bP\d{4}\b/)?.[0] ?? result.status));
}

const baseline = ["20261216000000_postgresql_baseline","20261216110000_workspace_ownership"];
const product = "20261216130000_product_workspace";
const command = process.argv[2] ?? "status";
try {
  const inspection = psql(migrateUrl, `\\conninfo
BEGIN READ ONLY;
SELECT json_build_object('ownsDatabase',pg_get_userbyid(datdba)=current_user, 'canCreateDatabases', rolcreatedb)
FROM pg_database JOIN pg_roles ON rolname=current_user WHERE datname=current_database();
ROLLBACK;`);
  assert.match(inspection, /SSL connection/i);
  assert.ok(JSON.parse(inspection.split(/\r?\n/).find(line => line.startsWith("{"))).ownsDatabase);
  const runtime = psql(appUrl, `\\conninfo
BEGIN READ ONLY;
SELECT json_build_object('privileged', rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR
  has_schema_privilege(current_user,'public','CREATE') OR
  exists(select from pg_tables where schemaname='public' and tableowner=current_user))
FROM pg_roles WHERE rolname=current_user;
ROLLBACK;`);
  assert.match(runtime, /SSL connection/i);
  assert.equal(JSON.parse(runtime.split(/\r?\n/).find(line => line.startsWith("{"))).privileged, false);

  const ledger = JSON.parse(psql(migrateUrl, `BEGIN READ ONLY;
SELECT json_build_object('applied', array_agg(migration_name ORDER BY started_at) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL),
  'unfinished', count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)) FROM "_prisma_migrations";
ROLLBACK;`));
  assert.equal(ledger.unfinished, 0);
  assert.deepEqual(ledger.applied.slice(0,2), baseline);
  assert.ok(ledger.applied.length === 2 || (ledger.applied.length === 3 && ledger.applied[2] === product));

  if (command === "apply-product") {
    runPrisma(["migrate","deploy"]);
    psql(migrateUrl, 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "ProductEvent","ProductFeedback","ActionDecision" TO jobpilot_app;');
    console.log("Neon product migration and application table grants applied.");
  }

  if (command === "test-isolated") {
    const name = "jobpilot_verify_" + randomBytes(6).toString("hex");
    psql(migrateUrl, 'CREATE DATABASE "' + name + '";');
    const migration = new URL(migrateUrl); migration.pathname = "/" + name;
    const runtime = new URL(appUrl); runtime.pathname = "/" + name;
    const test = spawnSync(process.execPath, ["scripts/test-workspace.mjs"], {
      stdio: "inherit", timeout: 720000,
      env: {
        ...process.env, DATABASE_URL: runtime.href, DIRECT_URL: migration.href,
        JOBPILOT_TEST_NEON: "1", JOBPILOT_TEST_PORT: "43181",
        CHECKPOINT_DISABLE: "1", JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS: "1",
        OPENAI_API_KEY: "", OPENROUTER_API_KEY: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
      },
    });
    console.log("Isolated Neon synthetic database retained: " + name);
    assert.equal(test.status, 0, "Isolated Neon suite failed.");
  } else if (command === "status" || command === "apply-product") {
    if (command === "apply-product" || ledger.applied.includes(product)) {
      runPrisma(["migrate","status"]);
      runPrisma(["migrate","diff","--from-schema-datasource","prisma/schema.prisma","--to-schema-datamodel","prisma/schema.prisma","--exit-code"]);
      const grants = JSON.parse(psql(appUrl, `BEGIN READ ONLY;
SELECT json_build_object('rls', bool_and(relrowsecurity AND relforcerowsecurity),
  'readWrite', bool_and(has_table_privilege(current_user,oid,'SELECT') AND has_table_privilege(current_user,oid,'INSERT')),
  'ledgerReadable', has_table_privilege(current_user,'public._prisma_migrations','SELECT'))
FROM pg_class WHERE oid IN ('public."ProductEvent"'::regclass,'public."ProductFeedback"'::regclass,'public."ActionDecision"'::regclass);
ROLLBACK;`));
      assert.deepEqual(grants, { rls: true, readWrite: true, ledgerReadable: false });
      console.log("Neon schema parity, migration status, verified TLS, runtime grants, and forced row security passed.");
    } else console.log("Neon verified. The product migration is pending.");
  } else throw Error("Use status, test-isolated, or apply-product.");
} finally {
  unlinkSync(certFile);
  rmdirSync(certFolder);
}
