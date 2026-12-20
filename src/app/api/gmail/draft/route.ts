import { signal } from "@/lib/product/telemetry";
import { gmailEnabled } from "@/lib/beta";
import { applicationRules } from "@/lib/product/applicationRules";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  consumeLimit,
  digest,
  emailSchema,
  privateJson,
} from "@/lib/security/auth";
import { gmailClient, providerOptions } from "@/lib/security/gmail";
import { BodyLimitError, readJson } from "@/lib/security/input";
import {
  protectedRoute,
  withWorkspace,
  workspaceSession,
} from "@/lib/security/workspace";

const draftInput = z.object({
  to: emailSchema,
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]+$/),
  body: z.string().trim().min(1).max(16000),
  outreachId: z.string().uuid().optional(),
});

function encodeDraft(
  to: string,
  subject: string,
  body: string,
  messageId: string,
) {
  const subjectWords = Array.from(subject)
    .reduce<string[]>((words, point, index) => {
      if (index % 10 === 0) words.push(point);
      else words[words.length - 1] += point;
      return words;
    }, [])
    .map((word) => `=?UTF-8?B?${Buffer.from(word).toString("base64")}?=`)
    .join("\r\n ");
  const content =
    Buffer.from(body.replace(/\r?\n/g, "\r\n"))
      .toString("base64")
      .match(/.{1,76}/g)
      ?.join("\r\n") ?? "";
  return Buffer.from(
    [
      `To: ${to}`,
      `Subject: ${subjectWords}`,
      `Message-ID: <${messageId}>`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      content,
    ].join("\r\n"),
  ).toString("base64url");
}

export const POST = protectedRoute(
  async (request: NextRequest) => {
    if (!gmailEnabled())
      return privateJson(
        { error: "Gmail drafts are currently disabled." },
        503,
      );
    let input: z.infer<typeof draftInput>;
    try {
      const parsed = draftInput.safeParse(await readJson(request, 80 * 1024));
      if (!parsed.success)
        return privateJson({ error: "Invalid draft fields." }, 400);
      input = parsed.data;
    } catch (error) {
      return privateJson(
        { error: "Invalid draft request." },
        error instanceof BodyLimitError ? 413 : 400,
      );
    }
    const { userId } = workspaceSession();
    if (!(await consumeLimit(`gmail:${userId}`, 20, 60000)))
      return privateJson({ error: "Draft limit reached." }, 429);
    const prepared = await withWorkspace(async (tx) => {
      if (input.outreachId) {
        const row = await tx.outreach.findUnique({
          where: { id: input.outreachId },
          select: {
            originalPost: true,
            applicationInstruction: true,
            recipientType: true,
          },
        });
        if (!row)
          return { reply: privateJson({ error: "Outreach not found." }, 404) };
        const rules = applicationRules(
          row.originalPost ?? "",
          row.applicationInstruction,
          row.recipientType ?? "RECRUITER",
        );
        if (!rules.email)
          return {
            reply: privateJson(
              {
                error:
                  "Check the employer’s permitted application channel and instructions.",
              },
              409,
            ),
          };
        if (rules.subject && input.subject !== rules.subject)
          return {
            reply: privateJson(
              { error: "Restore the required email subject." },
              400,
            ),
          };
        if (
          rules.reference &&
          !(
            rules.subjectRef ? input.subject : input.subject + " " + input.body
          ).includes(rules.reference)
        )
          return {
            reply: privateJson(
              { error: "Include the required job reference." },
              400,
            ),
          };
      }
      const connection = await tx.gmailConnection.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (!connection) {
        return {
          reply: privateJson({ error: "Connect Gmail in Settings." }, 409),
        };
      }
      const requestKey = digest(
        connection.id + ":" + (input.outreachId ?? JSON.stringify(input)),
      );
      const existing = await tx.gmailDraftJob.findUnique({
        where: { userId_requestKey: { userId, requestKey } },
      });
      if (existing) return { job: existing, owner: false };
      const job = await tx.gmailDraftJob.create({
        data: {
          userId,
          requestKey,
          messageId: `jobpilot-${randomUUID()}@draft.invalid`,
        },
      });
      return { job, owner: true };
    }, true);
    if ("reply" in prepared) return prepared.reply!;
    const { job, owner } = prepared;
    if (job.draftId)
      return privateJson({ success: true, draftId: job.draftId });
    try {
      const gmail = await gmailClient();
      if (!gmail)
        return privateJson({ error: "Connect Gmail in Settings." }, 409);
      const draftId = owner
        ? (
            await gmail.users.drafts.create(
              {
                userId: "me",
                requestBody: {
                  message: {
                    raw: encodeDraft(
                      input.to,
                      input.subject,
                      input.body,
                      job.messageId,
                    ),
                  },
                },
              },
              providerOptions,
            )
          ).data.id
        : (
            await gmail.users.drafts.list(
              {
                userId: "me",
                q: `rfc822msgid:${job.messageId}`,
                maxResults: 1,
              },
              providerOptions,
            )
          ).data.drafts?.[0]?.id;
      if (!draftId)
        return privateJson(
          { error: "Draft outcome is pending. Check Gmail before retrying." },
          409,
        );
      await withWorkspace(async (tx) => {
        const saved = await tx.gmailDraftJob.updateMany({
          where: { id: job.id, draftId: null },
          data: { draftId, status: "complete" },
        });
        if (saved.count) signal("gmail_draft_created");
        if (input.outreachId)
          await tx.outreach.updateMany({
            where: { id: input.outreachId },
            data: { gmailDraftCreated: true, gmailDraftId: draftId },
          });
      }, true);
      return privateJson({ success: true, draftId });
    } catch {
      return privateJson(
        {
          error:
            "Could not confirm the draft. Retry to reconcile it without creating another.",
        },
        502,
      );
    }
  },
  { transaction: false },
);
