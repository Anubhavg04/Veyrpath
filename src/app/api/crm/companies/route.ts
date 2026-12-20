import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { privateJson } from "@/lib/security/auth";
import { paging } from "@/lib/security/input";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

export const GET = protectedRoute(async (request: NextRequest) => {
  const url = new URL(request.url);
  const { page, skip, limit } = paging(url);
  const query = url.searchParams.get("q")?.trim().slice(0, 200);
  const term = { contains: query, mode: "insensitive" as const };
  const where: Prisma.CRMCompanyWhereInput = query ? {
    OR: [{ name: term }, { industry: term }, { location: term }, { website: term },
      { applications: { some: { OR: [{ jobTitle: term }, { location: term }] } } },
      { contacts: { some: { OR: [{ name: term }, { email: term }, { designation: term }] } } }],
  } : {};
  const tx = workspaceDb();
  const [companies, total] = await Promise.all([
    tx.cRMCompany.findMany({ where, skip, take: limit, orderBy: [{ name: "asc" }, { id: "asc" }],
      include: {
        _count: { select: { applications: true, contacts: true } },
        applications: { select: { id: true, jobTitle: true, status: true, createdAt: true, updatedAt: true, matchScore: true, location: true }, orderBy: { updatedAt: "desc" }, take: 8 },
        contacts: { select: { id: true, name: true, designation: true, email: true }, orderBy: { name: "asc" }, take: 8 },
      },
    }), tx.cRMCompany.count({ where }),
  ]);
  return privateJson({ success: true, companies, pagination: { page, limit, total, hasNextPage: page * limit < total } });
});
