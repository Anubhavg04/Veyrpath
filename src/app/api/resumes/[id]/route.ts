import { NextRequest } from "next/server";
import { privateJson } from "@/lib/security/auth";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

import { readJson } from "@/lib/security/input";
import { z } from "zod";
type Params = { params: Promise<{ id: string }> };

export const GET = protectedRoute(
  async (_request: NextRequest, { params }: Params) => {
    if (_request.nextUrl.searchParams.get("preview") === "1") {
      const preview = await workspaceDb().resume.findUnique({
        where: { id: (await params).id },
        select: { extractedText: true },
      });
      return preview
        ? privateJson(preview)
        : privateJson({ error: "Resume not found." }, 404);
    }
    const resume = await workspaceDb().resume.findUnique({
      where: { id: (await params).id },
      select: { fileBytes: true },
    });
    if (!resume?.fileBytes)
      return privateJson({ error: "Resume not found." }, 404);
    return new Response(new Uint8Array(resume.fileBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="resume.pdf"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
);

export const PATCH = protectedRoute(
  async (_request: NextRequest, { params }: Params) => {
    const id = (await params).id;
    const tx = workspaceDb();
    if (
      !(await tx.resume.findUnique({ where: { id }, select: { id: true } }))
    ) {
      return privateJson({ error: "Resume not found." }, 404);
    }
    await tx.resume.updateMany({
      where: { isDefault: true, NOT: { id } },
      data: { isDefault: false },
    });
    await tx.resume.update({ where: { id }, data: { isDefault: true } });
    return privateJson({ success: true });
  },
);

export const DELETE = protectedRoute(
  async (_request: NextRequest, { params }: Params) => {
    const tx = workspaceDb();
    const id = (await params).id;
    const resume = await tx.resume.findUnique({
      where: { id },
      select: { isDefault: true },
    });
    if (!resume) return privateJson({ error: "Resume not found." }, 404);
    await tx.resume.delete({ where: { id } });
    if (resume.isDefault) {
      const replacement = await tx.resume.findFirst({
        select: { id: true },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      });
      if (replacement)
        await tx.resume.update({
          where: { id: replacement.id },
          data: { isDefault: true },
        });
    }
    return privateJson({ success: true });
  },
);

export const PUT = protectedRoute(
  async (request: NextRequest, { params }: Params) => {
    const parsed = z
      .object({ name: z.string().trim().min(1).max(150) })
      .strict()
      .safeParse(await readJson(request, 4096).catch(() => null));
    if (!parsed.success)
      return privateJson(
        { error: "Enter a resume name up to 150 characters." },
        400,
      );
    const result = await workspaceDb().resume.updateMany({
      where: { id: (await params).id },
      data: parsed.data,
    });
    return result.count
      ? privateJson({ success: true })
      : privateJson({ error: "Resume not found." }, 404);
  },
);
