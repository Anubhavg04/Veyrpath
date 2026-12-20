import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { lookup, resolve4, Resolver } from "node:dns/promises";
import pg from "pg";
async function inspect() {
  const env = parseEnv(readFileSync(".env", "utf8"));
  const app = new URL(env.DATABASE_URL),
    admin = new URL(env.DIRECT_URL);
  if (
    !app.hostname.endsWith(
      "-pooler." + admin.hostname.split(".").slice(1).join("."),
    ) ||
    !admin.hostname.endsWith(".neon.tech") ||
    app.hostname.replace("-pooler.", ".") !== admin.hostname ||
    app.username !== "jobpilot_app" ||
    admin.username === app.username ||
    app.pathname !== admin.pathname ||
    app.pathname !== "/neondb" ||
    ![app, admin].every(
      (u) =>
        u.protocol === "postgresql:" &&
        ["require", "verify-full"].includes(u.searchParams.get("sslmode")),
    )
  )
    throw Error();
  for (const url of [app, admin]) {
    const role = url === app ? "runtime" : "direct";
    const dns = {};
    for (const [name, fn] of Object.entries({
      os: () => lookup(url.hostname, 4),
      defaultResolver: () => resolve4(url.hostname),
      fallback: () => {
        const r = new Resolver({ tries: 1, timeout: 3000 });
        r.setServers(["1.1.1.1", "8.8.8.8"]);
        return r.resolve4(url.hostname);
      },
    })) {
      try {
        const hit = await fn();
        dns[name] = Array.isArray(hit) ? hit[0] : hit.address;
      } catch {
        dns[name] = null;
      }
      if (name === "defaultResolver" && dns.os) break;
    }
    console.log(
      role,
      "resolution",
      Object.fromEntries(Object.entries(dns).map(([k, v]) => [k, !!v])),
    );
    const host = dns.os || dns.defaultResolver || dns.fallback;
    if (!host) continue;
    const client = new pg.Client({
      host,
      port: Number(url.port || 5432),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)),
      ssl: { rejectUnauthorized: true, servername: url.hostname },
      enableChannelBinding: true,
      connectionTimeoutMillis: 12000,
      query_timeout: 12000,
      options: "-c default_transaction_read_only=on",
    });
    client.on("error", () => {});
    try {
      await client.connect();
      await client.query("BEGIN READ ONLY");
      const query = async (s) => (await client.query(s)).rows[0];
      console.log(
        role,
        await query(
          `SELECT current_setting('transaction_read_only')='on' AS readonly,rolsuper OR rolbypassrls AS bypass, (select count(*)::int from pg_class where relnamespace='public'::regnamespace and relkind='r' and relowner=pg_roles.oid) AS owned, (select count(*)::int from pg_class where relnamespace='public'::regnamespace and relrowsecurity and relforcerowsecurity) AS forced FROM pg_roles WHERE rolname=current_user`,
        ),
      );
      if (url === admin) {
        console.log(
          await query(
            'SELECT count(*)::int AS completed FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
          ),
        );
        console.log(
          await query(
            "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname ~ '^jobpilot_verify_[a-f0-9]{12}$') AS verification_database",
          ),
        );
      }
      console.log(
        role,
        await query(
          'SELECT EXISTS (SELECT 1 FROM "CandidateProfile" WHERE "userId" IS NOT NULL) AS profiles, EXISTS (SELECT 1 FROM "Resume" WHERE "userId" IS NOT NULL) AS resumes, EXISTS (SELECT 1 FROM "CRMApplication" WHERE "userId" IS NOT NULL) AS applications',
        ),
      );
      await client.query("ROLLBACK");
    } catch (e) {
      console.log(
        role,
        "unverified",
        /^[A-Z0-9_]{3,40}$/.test(e.code)
          ? e.code
          : "connection or query failed",
      );
    } finally {
      await client.end().catch(() => {});
    }
  }
}
inspect().catch(() => {
  console.log("Configuration unavailable or failed target checks");
  process.exitCode = 1;
});
