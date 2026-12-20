import { draftVersion, draftFields } from "@/lib/product/draftVersion";
import { z } from "zod";
import { readJson } from "@/lib/security/input";
import { privateJson } from "@/lib/security/auth";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

type Context = { params: Promise<{ id: string }> };
const decision = z
  .object({ decision: z.enum(["PENDING", "APPLY", "CONSIDER", "SKIP"]) })
  .strict();

export const GET = protectedRoute(async (_request, { params }: Context) => {
  const item = await workspaceDb().outreach.findUnique({
    where: { id: (await params).id },
    omit: { userId: true, requestKey: true, gmailDraftId: true },
    include: { crmApplication: { select: { id: true } } },
  });
  return item
    ? privateJson({ item, draftVersion: draftVersion(item) })
    : privateJson({ error: "Saved analysis not found." }, 404);
});

export const PATCH = protectedRoute(async (request, { params }: Context) => {
  const edits = z
    .object({
      version: z.string().length(64),
      emailSubject: z
        .string()
        .max(300)
        .regex(/^[^\r\n]*$/),
      emailBody: z.string().max(12000),
      linkedinDm: z.string().max(6000),
      connectionDraft: z.string().max(1000),
      followUpDraft: z.string().max(6000),
    })
    .strict();
  const parsed = z
    .union([decision, edits])
    .safeParse(await readJson(request, 100000).catch(() => null));
  if (!parsed.success)
    return privateJson({ error: "Check your decision or draft lengths." }, 400);
  const tx = workspaceDb();
  if ("version" in parsed.data) {
    const { version, ...draft } = parsed.data;
    const id = (await params).id;
    const current = await tx.outreach.findUnique({
      where: { id },
      select: draftFields,
    });
    if (!current)
      return privateJson({ error: "Saved analysis not found." }, 404);
    if (
      draftVersion(current) !== version &&
      draftVersion(current) !== draftVersion(draft)
    )
      return privateJson(
        {
          error:
            "This draft was edited elsewhere. Review the saved version before replacing it.",
        },
        409,
      );
    await tx.outreach.update({ where: { id }, data: draft });
    return privateJson({ success: true, draftVersion: draftVersion(draft) });
  }
  const result = await tx.outreach.updateMany({
    where: { id: (await params).id },
    data: parsed.data,
  });
  return result.count
    ? privateJson({ success: true })
    : privateJson({ error: "Saved analysis not found." }, 404);
});
