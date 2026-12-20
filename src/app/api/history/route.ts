import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { privateJson } from "@/lib/security/auth";
import { paging } from "@/lib/security/input";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

export const GET = protectedRoute(async (request: NextRequest) => {
  const url = new URL(request.url);
  const { page, limit, skip } = paging(url);
  const search = url.searchParams.get("q")?.trim().slice(0, 200);
  const where: Prisma.OutreachWhereInput = search ? {
    OR: ["company", "jobTitle", "recruiterName"].map(key => ({
      [key]: { contains: search, mode: "insensitive" },
    })),
  } : {};
  const [history, total] = await Promise.all([
    workspaceDb().outreach.findMany({
      where, skip, take: limit, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      omit: { originalPost: true, userId: true },
    }),
    workspaceDb().outreach.count({ where }),
  ]);
  return privateJson({ history, pagination: { page, limit, total, hasNextPage: page * limit < total } });
});
