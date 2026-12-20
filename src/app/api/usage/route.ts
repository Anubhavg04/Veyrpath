import { aiLimits, workflowKey } from "@/lib/ai/usage";
import { totals, windowStart, type LedgerRow } from "@/lib/ai/accounting";
import { privateJson } from "@/lib/security/auth";
import {
  protectedRoute,
  workspaceDb,
  workspaceSession,
} from "@/lib/security/workspace";
import { Prisma } from "@prisma/client";
import { z } from "zod";

export const GET = protectedRoute(async (request) => {
  const tx = workspaceDb(),
    { userId } = workspaceSession();
  const now = new Date(),
    today = windowStart(now),
    month = windowStart(now, true);
  const id = request.nextUrl.searchParams.get("outreachId");
  let key: string | undefined;
  if (id !== null) {
    if (!z.uuid().safeParse(id).success)
      return privateJson({ error: "Invalid opportunity." }, 400);
    const row = await tx.outreach.findFirst({
      where: { id, userId },
      select: { originalPost: true },
    });
    if (!row) return privateJson({ error: "Opportunity not found." }, 404);
    key = workflowKey(row.originalPost);
  }
  // Keep model outputs and candidate text out of summaries.
  const rows = await tx.$queryRaw<
    LedgerRow[]
  >`SELECT kind,status,"reservedTokens","actualTokens","createdAt",result->'meter' AS meter FROM "AiUsage"
 WHERE "userId"=${userId} AND ("createdAt">=${month} ${key ? Prisma.sql`OR result->'meter'->>'workflow'=${key}` : Prisma.empty})`;
  const monthly = rows.filter((r) => r.createdAt >= month);
  const workflow = key
    ? rows.filter(
        (row) => (row.meter as { workflow?: string } | null)?.workflow === key,
      )
    : [];
  return privateJson({
    limits: aiLimits(),
    used: totals(monthly.filter((r) => r.createdAt >= today)),
    monthly: totals(monthly),
    workflow: key && workflow.length ? totals(workflow) : null,
    resetsAt: new Date(+today + 86400000).toISOString(),
  });
});
