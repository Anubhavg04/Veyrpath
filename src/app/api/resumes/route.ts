import { recordProductEvent } from "@/lib/product/events";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { privateJson, consumeLimit } from "@/lib/security/auth";
import { BodyLimitError, readBody } from "@/lib/security/input";
import {
  maxPdfBytes,
  parseResume,
  PdfUnavailable,
} from "@/lib/security/resume-pdf";
import {
  protectedRoute,
  withWorkspace,
  workspaceDb,
  workspaceSession,
} from "@/lib/security/workspace";

const summary = {
  id: true,
  name: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const GET = protectedRoute(async () => {
  await recordProductEvent(
    workspaceDb(),
    workspaceSession().userId,
    "WORKSPACE_ACTIVE",
  );
  return privateJson({
    resumes: await workspaceDb().resume.findMany({
      select: summary,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
  });
});

export const POST = protectedRoute(
  async (request: NextRequest) => {
    const userId = workspaceSession().userId;
    if (!(await consumeLimit(`upload:${userId}`, 8, 60000)))
      return privateJson({ error: "Upload limit reached." }, 429);
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.startsWith("multipart/form-data;"))
      return privateJson({ error: "Expected a PDF upload." }, 400);
    let form: FormData;
    try {
      const data = await readBody(request, maxPdfBytes + 64 * 1024);
      form = await new Response(Buffer.from(data), {
        headers: { "Content-Type": contentType },
      }).formData();
    } catch (error) {
      return privateJson(
        { error: "Invalid upload or the PDF exceeds the size limit." },
        error instanceof BodyLimitError ? 413 : 400,
      );
    }
    const file = form.get("file");
    const name = form.get("name");
    if (
      !(file instanceof File) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 150 ||
      !file.size ||
      file.size > maxPdfBytes ||
      file.type !== "application/pdf"
    ) {
      return privateJson(
        { error: "A named PDF within the upload limit is required." },
        400,
      );
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (
      !/^%PDF-[12]\.\d/.test(new TextDecoder().decode(bytes.subarray(0, 9)))
    ) {
      return privateJson(
        { error: "The uploaded file has no valid PDF signature." },
        415,
      );
    }
    let extractedText: string | null;
    try {
      extractedText = await parseResume(bytes);
    } catch (error) {
      const stage = error instanceof PdfUnavailable ? error.stage : "spawn";
      console.error("resume:parse:" + stage);
      if (stage === "timeout")
        return privateJson(
          {
            error:
              "Reading this PDF took too long. Try exporting a simpler PDF with selectable text.",
          },
          504,
        );
      return privateJson(
        {
          error:
            "PDF processing is temporarily unavailable. Your file was not saved. Try again shortly.",
        },
        503,
      );
    }
    if (!extractedText)
      return privateJson(
        {
          error:
            "Use an unencrypted PDF with selectable text, up to 15 pages and 40,000 characters.",
        },
        422,
      );
    try {
      const resume = await withWorkspace(async (tx) => {
        const created = await tx.resume.create({
          data: {
            userId,
            name: name.trim(),
            filePath: `${randomUUID()}.pdf`,
            fileBytes: bytes,
            extractedText,
            isDefault: (await tx.resume.count()) === 0,
          },
          select: summary,
        });
        await recordProductEvent(tx, userId, "FIRST_RESUME_UPLOADED");
        return created;
      }, true);
      return privateJson({ success: true, resume }, 201);
    } catch {
      console.error("resume:save:failed");
      return privateJson(
        {
          error:
            "We couldn’t confirm the save. Refresh your resume list before trying again.",
        },
        503,
      );
    }
  },
  { transaction: false },
);
