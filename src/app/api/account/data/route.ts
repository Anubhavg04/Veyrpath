import { z } from "zod";
import {
  existingPassword,
  clearSession,
  consumeLimit,
  privateJson,
  verifyPassword,
} from "@/lib/security/auth";
import { readJson } from "@/lib/security/input";
import {
  protectedRoute,
  withWorkspace,
  workspaceSession,
} from "@/lib/security/workspace";
import { database } from "@/lib/prisma";

const confirmation = z
  .object({
    password: existingPassword,
    confirm: z.literal("DELETE"),
  })
  .strict();

export const DELETE = protectedRoute(
  async (request) => {
    const input = confirmation.safeParse(
      await readJson(request, 4096).catch(() => null),
    );
    if (!input.success)
      return privateJson(
        { error: "Enter your password and confirm deletion." },
        400,
      );
    const { userId } = workspaceSession();
    if (!(await consumeLimit("account-delete:" + userId, 4, 60000)))
      return privateJson({ error: "Try again later." }, 429);
    const current = await database.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (
      !current ||
      !(await verifyPassword(input.data.password, current.passwordHash))
    ) {
      return privateJson({ error: "Password is incorrect." }, 400);
    }
    const result = await withWorkspace(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { passwordHash: true },
      });
      if (user?.passwordHash !== current.passwordHash) return "changed";
      if (
        await tx.gmailConnection.findUnique({
          where: { userId },
          select: { id: true },
        })
      )
        return "gmail";
      await tx.cRMActivity.deleteMany({ where: { userId } });
      await tx.cRMFollowUp.deleteMany({ where: { userId } });
      await tx.cRMApplication.deleteMany({ where: { userId } });
      await tx.cRMContact.deleteMany({ where: { userId } });
      await tx.cRMCompany.deleteMany({ where: { userId } });
      await tx.outreach.deleteMany({ where: { userId } });
      await tx.resume.deleteMany({ where: { userId } });
      await tx.candidateProfile.deleteMany({ where: { userId } });
      await tx.gmailDraftJob.deleteMany({ where: { userId } });
      await tx.aiUsage.deleteMany({ where: { userId } });
      await tx.productFeedback.deleteMany({ where: { userId } });
      await tx.productEvent.deleteMany({ where: { userId } });
      await tx.actionDecision.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
      return "deleted";
    }, true);
    if (result === "gmail")
      return privateJson(
        { error: "Disconnect Gmail in Settings before deleting your account." },
        409,
      );
    if (result !== "deleted")
      return privateJson(
        { error: "Account changed. Sign in again before retrying." },
        409,
      );
    return clearSession(privateJson({ success: true }));
  },
  { transaction: false },
);
