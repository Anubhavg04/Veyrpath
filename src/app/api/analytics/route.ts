import { Prisma, ApplicationSource } from "@prisma/client";
import { z } from "zod";
import { privateJson } from "@/lib/security/auth";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

const filter = z.object({ days: z.coerce.number().int().min(7).max(365).catch(90), source: z.nativeEnum(ApplicationSource).optional() });
type Counts = { tracked: number; submitted: number; sent: number; replies: number; interviewed: number; offered: number; submittedInterview: number; sentReplies: number };
type Row = Counts & { group: string | null; label: string | null };
const metrics = Prisma.sql`
  count(*)::int AS tracked,
  count("appliedAt")::int AS submitted,
  count("outreachSentAt")::int AS sent,
  count("repliedAt")::int AS replies,
  count("interviewAt")::int AS interviewed,
  count("offerAt")::int AS offered,
  count(*) FILTER (WHERE "appliedAt" IS NOT NULL AND "interviewAt" >= "appliedAt")::int AS "submittedInterview",
  count(*) FILTER (WHERE "outreachSentAt" IS NOT NULL AND "repliedAt" >= "outreachSentAt")::int AS "sentReplies"
`;

export const GET = protectedRoute(async request => {
  const url = new URL(request.url);
  const parsed = filter.safeParse({ days: url.searchParams.get("days") ?? 90, source: url.searchParams.get("source") || undefined });
  if (!parsed.success) return privateJson({ error: "Invalid analytics filter." }, 400);
  const { days, source } = parsed.data;
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - days + 1);
  const filterSql = source ? Prisma.sql` AND "source" = ${source}::"ApplicationSource"` : Prisma.empty;
  const tx = workspaceDb();
  const cohort = Prisma.sql`WHERE "createdAt" >= ${since} ${filterSql}`;
  const [summary, status, timeline, versions, sources, outreach, drafts, followUps] = await Promise.all([
    tx.$queryRaw<Counts[]>`SELECT ${metrics} FROM "CRMApplication" ${cohort}`,
    tx.$queryRaw<Row[]>`SELECT "status"::text AS "group", NULL::text AS label, ${metrics}
      FROM "CRMApplication" ${cohort} GROUP BY "status" ORDER BY tracked DESC, "group"`,
    tx.$queryRaw<Row[]>`SELECT to_char(date_trunc('week',"createdAt"),'YYYY-MM-DD') AS "group", NULL::text AS label, ${metrics}
      FROM "CRMApplication" ${cohort} GROUP BY 1 ORDER BY 1`,
    tx.$queryRaw<Row[]>`SELECT "resumeVersionId" AS "group", max("resumeVersionName") AS label, ${metrics}
      FROM "CRMApplication" ${cohort} GROUP BY "resumeVersionId" ORDER BY tracked DESC LIMIT 50`,
    tx.$queryRaw<Row[]>`SELECT "source"::text AS "group", NULL::text AS label, ${metrics}
      FROM "CRMApplication" ${cohort} GROUP BY "source" ORDER BY tracked DESC, "group"`,
    tx.$queryRaw<Row[]>`SELECT "outreachChannel"::text AS "group", "recipientType"::text AS label, ${metrics}
      FROM "CRMApplication" ${cohort} AND "outreachSentAt" IS NOT NULL GROUP BY "outreachChannel","recipientType"
      ORDER BY sent DESC, "group", label`,
    tx.outreach.count({ where: { createdAt: { gte: since }, OR: [
      { emailBody: { not: null } }, { linkedinDm: { not: null } }, { connectionDraft: { not: null } },
    ], ...(source ? { crmApplication: { source } } : {}) } }),
    tx.cRMFollowUp.groupBy({ by: ["status"], where: { createdAt: { gte: since }, ...(source ? { application: { source } } : {}) }, _count: { _all: true } }),
  ]);
  return privateJson({ days, since: since.toISOString(), summary: summary[0], status, timeline, versions, sources, outreach, drafts,
    followUps: followUps.map(row => ({ status: row.status, count: row._count._all })) });
});
