import {collect} from "@/lib/product/telemetry";
import { AsyncLocalStorage } from "node:async_hooks";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { database } from "@/lib/prisma";
import { allowedOrigin, privateJson, requestSession } from "./auth";

type Session = NonNullable<Awaited<ReturnType<typeof requestSession>>>;
const scope = new AsyncLocalStorage<Prisma.TransactionClient>();
const identity = new AsyncLocalStorage<Session>();

export function workspaceSession() {
  const session = identity.getStore();
  if (!session) throw new Error("Workspace session was not established.");
  return session;
}

export function workspaceDb() {
  const current = scope.getStore();
  if (!current) throw new Error("Workspace transaction was not established.");
  return current;
}

export async function withWorkspace<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>, lock = false) {
  const { userId } = workspaceSession();
  return database.$transaction(async (tx) => {
    const [role] = await tx.$queryRaw<{ bypass: boolean }[]>`
      SELECT set_config('jobpilot.user_id', ${userId}, true) AS scope, rolsuper OR rolbypassrls OR EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = current_schema() AND c.relkind IN ('r','p')
          AND c.relname IN ('User','Resume','Outreach','CRMApplication','ProductEvent')
          AND pg_has_role(current_user, c.relowner, 'MEMBER')
      ) AS bypass FROM pg_roles WHERE rolname = current_user`;
    if (!role || role.bypass) throw new Error("The application database role must enforce row security and may not own application tables.");
    if (lock) await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text`;
    return scope.run(tx, () => fn(tx));
  }, { maxWait: 10000, timeout: 45000 });
}

class CancelTransaction extends Error {
  constructor(readonly response: Response) { super("Workspace transaction cancelled."); }
}

export function protectedRoute<Args extends unknown[]>(
  handler: (request: NextRequest, ...args: Args) => Promise<Response>,
  options: { transaction?: boolean; oauthNavigation?: boolean } = {},
) {
  return async (request: NextRequest, ...args: Args) => {
    try {
      const changes = !["GET", "HEAD", "OPTIONS"].includes(request.method);
      if (changes && !allowedOrigin(request)) return privateJson({ error: "Invalid request origin." }, 403);
      if (options.oauthNavigation && request.headers.get("sec-fetch-site") === "cross-site") {
        return privateJson({ error: "Invalid request origin." }, 403);
      }
      const session = await requestSession(request);
      if (!session) return privateJson({ error: "Sign in required." }, 401);
      const response = await collect(request, session.userId, () => identity.run(session, async () => {
        if (options.transaction === false) return handler(request, ...args);
        return withWorkspace(async () => {
          const result = await handler(request, ...args);
          if (result.status >= 400) throw new CancelTransaction(result);
          return result;
        }, changes);
      }));
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (error) {
      if (error instanceof CancelTransaction) {
        error.response.headers.set("Cache-Control", "private, no-store");
        return error.response;
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2025" || error.code === "P2003") return privateJson({ error: "Record not found." }, 404);
        if (error.code === "P2002") return privateJson({ error: "Record already exists." }, 409);
      }
      return privateJson({ error: "Request could not be completed." }, 500);
    }
  };
}
