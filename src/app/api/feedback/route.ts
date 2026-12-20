import { z } from "zod";
import { privateJson } from "@/lib/security/auth";
import { readJson, paging } from "@/lib/security/input";
import { protectedRoute, workspaceDb, workspaceSession } from "@/lib/security/workspace";
import { recordProductEvent } from "@/lib/product/events";

const form = z.object({ category: z.enum(["FEATURE", "USABILITY", "EXTRACTION_OR_MATCH", "GENERAL"]),
  message: z.string().trim().min(5).max(2000) }).strict();

function owner() {
  const reviewer = process.env.JOBPILOT_FEEDBACK_REVIEWER_ID?.trim();
  return !!reviewer && workspaceSession().userId === reviewer;
}

export const GET = protectedRoute(async request => {
  const tx = workspaceDb();
  const { page, limit, skip } = paging(new URL(request.url));
  const canReview = owner();
  if (canReview) await tx.$queryRaw`SELECT set_config('jobpilot.feedback_review','true',true)`;
  const [items, total] = await Promise.all([
    tx.productFeedback.findMany({ select: { id: true, category: true, message: true, createdAt: true },
      take: limit, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
    tx.productFeedback.count(),
  ]);
  return privateJson({ items, canReview, pagination: { page, limit, total, hasNextPage: page * limit < total } });
});

export const POST = protectedRoute(async request => {
  const parsed = form.safeParse(await readJson(request, 12 * 1024).catch(() => null));
  if (!parsed.success) return privateJson({ error: "Enter a category and a message of 5 to 2,000 characters." }, 400);
  const tx = workspaceDb();
  const userId = workspaceSession().userId;
  const hourAgo = new Date(Date.now() - 3600000);
  if (await tx.productFeedback.count({ where: { userId, createdAt: { gte: hourAgo } } }) >= 6) {
    return privateJson({ error: "Feedback limit reached. Try again later." }, 429);
  }
  await tx.productFeedback.create({ data: { ...parsed.data, userId } });
  await recordProductEvent(tx, userId, "FEEDBACK_SUBMITTED");
  return privateJson({ success: true }, 201);
});
