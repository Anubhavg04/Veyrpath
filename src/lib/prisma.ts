import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { lookup, Resolver } from "node:dns";
import { Socket } from "node:net";

function windowsNeonAdapter() {
  if (process.platform !== "win32" || process.env.NODE_ENV !== "development" || !process.env.DATABASE_URL) return;
  const url = new URL(process.env.DATABASE_URL);
  const host = url.hostname;
  if (!host.endsWith(".neon.tech") || url.protocol !== "postgresql:") return;

  const port = Number(url.port || 5432);
  // Only this pool uses the fallback. pg retains the Neon hostname for SNI and certificate checks.
  class NeonSocket extends Socket {
    override connect() {
      return super.connect({
        host, port, family: 4, autoSelectFamily: false,
        lookup(name, _options, done) {
          lookup(name, 4, (error, address) => {
            if (!error) return done(null, address, 4);
            const resolver = new Resolver({ timeout: 3000, tries: 2 });
            resolver.setServers(["1.1.1.1", "8.8.8.8"]);
            resolver.resolve4(name, (failure, addresses) => {
              if (failure || !addresses?.length) return done(failure ?? error, "", 4);
              done(null, addresses[0], 4);
            });
          });
        },
      });
    }
  }

  const config = {
    host, port, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: { rejectUnauthorized: true, servername: host },
    enableChannelBinding: true,
    stream: () => new NeonSocket(),
    connectionTimeoutMillis: 20000,
  };
  return new PrismaPg(config, { schema: url.searchParams.get("schema") ?? "public" });
}

const globalForPrisma = globalThis as typeof globalThis & { jobpilotDatabase?: PrismaClient };
export const database = globalForPrisma.jobpilotDatabase ?? new PrismaClient({
  adapter: windowsNeonAdapter() ?? null,
  transactionOptions: { maxWait: 10000, timeout: 45000 },
});
if (process.env.NODE_ENV !== "production") globalForPrisma.jobpilotDatabase = database;
