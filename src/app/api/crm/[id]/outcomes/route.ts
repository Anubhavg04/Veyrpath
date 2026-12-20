import { z } from "zod";
import { OutreachChannel, ApplicationSource, RecipientType } from "@prisma/client";
import { privateJson } from "@/lib/security/auth";
import { readJson } from "@/lib/security/input";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

type Context = { params: Promise<{ id: string }> };
const recorded = z.iso.datetime({ offset: true }).refine(date => new Date(date).getTime() <= Date.now() + 60000).nullish();
const fields = z.object({
  source: z.nativeEnum(ApplicationSource).nullable().optional(),
  outreachChannel: z.nativeEnum(OutreachChannel).nullable().optional(),
  recipientType: z.nativeEnum(RecipientType).nullable().optional(),
  appliedAt: recorded, outreachSentAt: recorded, repliedAt: recorded, interviewAt: recorded, offerAt: recorded,
  interviewScheduledAt: z.iso.datetime({ offset: true }).nullish(),
}).strict();
const summary = {
  source: true, outreachChannel: true, recipientType: true, appliedAt: true, outreachSentAt: true,
  repliedAt: true, interviewAt: true, offerAt: true, interviewScheduledAt: true, resumeVersionName: true,
} as const;
const dates = ["appliedAt", "outreachSentAt", "repliedAt", "interviewAt", "offerAt", "interviewScheduledAt"] as const;

export const GET = protectedRoute(async (_request, { params }: Context) => {
  const item = await workspaceDb().cRMApplication.findUnique({ where: { id: (await params).id }, select: summary });
  return item ? privateJson({ item }) : privateJson({ error: "Application not found." }, 404);
});

export const PATCH = protectedRoute(async (request, { params }: Context) => {
  const parsed = fields.safeParse(await readJson(request, 4096).catch(() => null));
  if (!parsed.success || Object.keys(parsed.data).length === 0) return privateJson({ error: "Check outcome fields and timestamps." }, 400);
  const tx = workspaceDb();
  const id = (await params).id;
  const existing = await tx.cRMApplication.findUnique({ where: { id }, select: summary });
  if (!existing) return privateJson({ error: "Application not found." }, 404);
  const dateValues = Object.fromEntries(dates.flatMap(key => {
    const value = parsed.data[key];
    return value === undefined ? [] : [[key, value === null ? null : new Date(value)]];
  }));
  const { source, outreachChannel, recipientType } = parsed.data;
  const item = await tx.cRMApplication.update({ where: { id }, select: summary,
    data: { source, outreachChannel, recipientType, ...dateValues } });
  const changed = dates.some(key => existing[key]?.getTime() !== item[key]?.getTime());
  if (changed) await tx.cRMActivity.create({
    data: { applicationId: id, type: "NOTE", title: "Application outcomes updated" },
  });
  return privateJson({ item });
});
