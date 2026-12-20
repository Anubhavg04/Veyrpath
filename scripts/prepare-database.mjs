// Explicit opt-in. No development .env loading. Never provision over an existing schema.
import pg from "pg";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";

async function prepare() {
  const admin = new URL(process.env.DIRECT_URL),
    runtime = new URL(process.env.DATABASE_URL);
  assert.equal(
    process.env.VEYRPATH_FRESH_DATABASE,
    admin.hostname + admin.pathname,
  );
  assert(
    [admin, runtime].every(
      (u) =>
        (!u.port || u.port === "5432") &&
        /^\/[a-zA-Z0-9_-]+$/.test(u.pathname) &&
        Array.from(u.searchParams.keys()).every((k) =>
          [
            "sslmode",
            "channel_binding",
            "connection_limit",
            "pool_timeout",
            "connect_timeout",
            "pgbouncer",
          ].includes(k),
        ),
    ),
  );
  assert(
    admin.hostname.endsWith(".neon.tech") &&
      !admin.hostname.includes("-pooler."),
  );
  assert.equal(runtime.hostname, admin.hostname.replace(".", "-pooler."));
  assert.equal(runtime.pathname, admin.pathname);
  assert.equal(runtime.username, "jobpilot_app");
  assert.notEqual(admin.username, runtime.username);
  assert(
    [admin, runtime].every(
      (u) =>
        u.protocol === "postgresql:" &&
        !!u.password &&
        ["require", "verify-full"].includes(u.searchParams.get("sslmode")),
    ),
  );
  function connection(u) {
    return new pg.Client({
      host: u.hostname,
      port: 5432,
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: decodeURIComponent(u.pathname.slice(1)),
      ssl: { rejectUnauthorized: true, servername: u.hostname },
      enableChannelBinding: true,
      connectionTimeoutMillis: 15000,
    });
  }
  const owner = connection(admin);
  await owner.connect();
  try {
    const {
      rows: [info],
    } = await owner.query(
      "SELECT NOT EXISTS(SELECT 1 FROM pg_class WHERE relnamespace='public'::regnamespace) AS empty,NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='jobpilot_app') AS fresh",
    );
    assert(info.empty && info.fresh);
    assert(/^[a-f0-9]{64}$/.test(runtime.password));
    await owner.query(
      "CREATE ROLE jobpilot_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '" +
        runtime.password +
        "'",
    );
    for (const cmd of ["deploy", "status"]) {
      const result = spawnSync(
        process.execPath,
        ["node_modules/prisma/build/index.js", "migrate", cmd],
        {
          env: {
            ...process.env,
            DATABASE_URL: admin.href,
            DIRECT_URL: admin.href,
            CHECKPOINT_DISABLE: "1",
          },
          stdio: "ignore",
        },
      );
      assert.equal(result.status, 0);
    }
    await owner.query(
      readFileSync(new URL("./runtime-grants.sql", import.meta.url), "utf8"),
    );
    const restricted = connection(runtime);
    await restricted.connect();
    try {
      const probe = await restricted.query(
        'SELECT EXISTS(SELECT 1 FROM "User") AS populated',
      );
      assert.equal(probe.rows[0].populated, false);
    } finally {
      await restricted.end();
    }
    console.log(
      "Fresh schema, forced RLS grants and restricted login verified.",
    );
  } finally {
    await owner.end();
  }
}
prepare().catch(() => {
  console.error(
    "Provisioning stopped. Inspect the isolated target privately before any retry.",
  );
  process.exitCode = 1;
});
