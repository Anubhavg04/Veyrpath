import {signal} from "@/lib/product/telemetry";
import { z } from "zod";
import { privateJson } from "@/lib/security/auth";
import { readJson } from "@/lib/security/input";
import {
  protectedRoute,
  workspaceDb,
  workspaceSession,
} from "@/lib/security/workspace";
import { recordProductEvent } from "@/lib/product/events";

const actionTypes = z.enum([
  "follow-up",
  "check-in",
  "high-fit",
  "decision",
  "draft",
  "interview",
  "recent",
]);
const input = z
  .object({ kind: actionTypes, id: z.uuid(), complete: z.boolean() })
  .strict();
type Action = {
  kind: z.infer<typeof actionTypes>;
  id: string;
  title: string;
  reason: string;
  href: string;
  date?: string;
};

export const GET = protectedRoute(async (request) => {
  const tx = workspaceDb();
  const now = new Date();
  const query = new URL(request.url).searchParams;
  const start = Number(query.get("start")),
    end = Number(query.get("end"));
  const local =
    Math.abs(start - Date.now()) < 26 * 3600000 &&
    end - start >= 23 * 3600000 &&
    end - start <= 25 * 3600000;
  const today = new Date(
    local
      ? start
      : Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const tomorrow = new Date(local ? end : today.getTime() + 86400000);
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const [followUps, checkIns, interviews, recent, outreach, decisions] =
    await Promise.all([
      tx.cRMFollowUp.findMany({
        where: { status: "PENDING", dueDate: { lt: tomorrow } },
        orderBy: { dueDate: "asc" },
        take: 20,
        select: { id: true, title: true, dueDate: true, applicationId: true },
      }),
      tx.cRMApplication.findMany({
        where: {
          status: { in: ["CONTACTED", "APPLIED"] },
          repliedAt: null,
          OR: [
            { outreachSentAt: { lte: weekAgo } },
            { appliedAt: { lte: weekAgo }, outreachSentAt: null },
          ],
          followUps: { none: { status: "PENDING" } },
        },
        orderBy: { updatedAt: "asc" },
        take: 15,
        select: { id: true, jobTitle: true },
      }),
      tx.cRMApplication.findMany({
        where: {
          interviewScheduledAt: { gte: now },
          status: { notIn: ["WITHDRAWN", "REJECTED", "OFFER"] },
        },
        orderBy: { interviewScheduledAt: "asc" },
        take: 10,
        select: { id: true, jobTitle: true, interviewScheduledAt: true },
      }),
      tx.cRMApplication.findMany({
        where: { updatedAt: { gte: weekAgo } },
        orderBy: { updatedAt: "desc" },
        take: 8,
        select: { id: true, jobTitle: true },
      }),
      tx.outreach.findMany({
        where: {
          decision: { not: "SKIP" },
          OR: [
            { crmApplication: null },
            { emailBody: null },
            { linkedinDm: null },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 40,
        select: {
          id: true,
          jobTitle: true,
          matchScore: true,
          matchAnalysis: true,
          decision: true,
          emailSubject: true,
          linkedinDm: true,
          crmApplication: { select: { id: true, appliedAt: true } },
        },
      }),
      tx.actionDecision.findMany({ select: { actionKey: true } }),
    ]);
  const dismissed = new Set(decisions.map((row) => row.actionKey));
  const actions: Action[] = [];
  for (const item of followUps)
    actions.push({
      kind: "follow-up",
      id: item.id,
      title: item.title,
      reason:
        item.dueDate < today
          ? "This follow-up was due before today."
          : "You scheduled this follow-up for today.",
      date: item.dueDate.toISOString(),
      href: "/crm/" + item.applicationId,
    });
  for (const item of interviews)
    actions.push({
      kind: "interview",
      id: item.id,
      title: item.jobTitle,
      reason: "You recorded an upcoming interview.",
      date: item.interviewScheduledAt?.toISOString(),
      href: "/crm/" + item.id,
    });
  for (const item of checkIns)
    actions.push({
      kind: "check-in",
      id: item.id,
      title: item.jobTitle,
      reason:
        "At least seven days have passed since your recorded submission or outreach, with no recorded reply or pending follow-up.",
      href: "/crm/" + item.id,
    });
  for (const item of outreach) {
    let guidance: unknown;
    try {
      guidance = JSON.parse(item.matchAnalysis ?? "{}").recommendation;
    } catch {
      guidance = undefined;
    }
    const title = item.jobTitle ?? "Saved opportunity";
    const href = "/history/" + item.id;
    if (
      !item.crmApplication?.appliedAt &&
      guidance === "APPLY" &&
      (item.matchScore ?? 0) >= 70
    )
      actions.push({
        kind: "high-fit",
        id: item.id,
        title,
        reason: item.crmApplication
          ? "Estimated high fit, with no recorded submission."
          : "Estimated high fit, without a linked application.",
        href: item.crmApplication ? "/crm/" + item.crmApplication.id : href,
      });
    if (item.decision === "PENDING" && !item.crmApplication)
      actions.push({
        kind: "decision",
        id: item.id,
        title,
        reason: "You saved this analysis but have not recorded a decision.",
        href,
      });
    if (
      guidance !== "SKIP" &&
      guidance !== undefined &&
      (!item.emailSubject || !item.linkedinDm)
    )
      actions.push({
        kind: "draft",
        id: item.id,
        title,
        reason:
          "One or more outreach drafts are missing. Open the saved analysis to resume.",
        href,
      });
  }
  for (const item of recent)
    actions.push({
      kind: "recent",
      id: item.id,
      title: item.jobTitle,
      reason: "This application was updated in the past seven days.",
      href: "/crm/" + item.id,
    });
  await recordProductEvent(tx, workspaceSession().userId, "WORKSPACE_ACTIVE");
  const [summary] = await tx.$queryRaw<
    {
      name: string | null;
      hasProfile: boolean;
      resumes: boolean;
      analyses: boolean;
      tracked: number;
      submitted: number;
      interviews: number;
    }[]
  >`
    SELECT p.name, coalesce(length(p.name)>0 OR length(p.skills)>0 OR length(p.experience)>0,false) AS "hasProfile",
      EXISTS(SELECT 1 FROM "Resume") AS resumes, EXISTS(SELECT 1 FROM "Outreach") AS analyses,
      c.tracked,c.submitted,c.interviews
    FROM (SELECT count(*)::int AS tracked,count("appliedAt")::int AS submitted,count("interviewAt")::int AS interviews FROM "CRMApplication") c
    LEFT JOIN "CandidateProfile" p ON p."userId"=${workspaceSession().userId}`;
  if(summary.hasProfile&&summary.resumes&&summary.analyses)signal("onboarding_completed",true);
  return privateJson({
    setup: [summary.hasProfile, summary.resumes, summary.analyses],
    tracked: summary.tracked,
    submitted: summary.submitted,
    interviewsRecorded: summary.interviews,
    name: summary.name,
    actions: actions
      .filter((item) => !dismissed.has(item.kind + ":" + item.id))
      .slice(0, 40),
  });
});

export const POST = protectedRoute(async (request) => {
  const parsed = input.safeParse(
    await readJson(request, 4096).catch(() => null),
  );
  if (!parsed.success)
    return privateJson({ error: "Invalid suggestion." }, 400);
  const tx = workspaceDb();
  const { kind, id, complete } = parsed.data;
  const record =
    kind === "follow-up"
      ? await tx.cRMFollowUp.findUnique({ where: { id }, select: { id: true } })
      : ["high-fit", "decision", "draft"].includes(kind)
        ? await tx.outreach.findUnique({ where: { id }, select: { id: true } })
        : await tx.cRMApplication.findUnique({
            where: { id },
            select: { id: true },
          });
  if (!record) return privateJson({ error: "Suggestion unavailable." }, 404);
  const userId = workspaceSession().userId;
  const actionKey = kind + ":" + id;
  await tx.actionDecision.upsert({
    where: { userId_actionKey: { userId, actionKey } },
    create: { userId, actionKey, completed: complete },
    update: { completed: complete },
  });
  return privateJson({ success: true });
});
