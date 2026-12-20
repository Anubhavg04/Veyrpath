import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { privateJson } from "@/lib/security/auth";
import { paging } from "@/lib/security/input";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

export const GET = protectedRoute(async (request: NextRequest) => {
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") || "all";
  const { page, limit, skip } = paging(url);
  const start=Number(url.searchParams.get("start")),end=Number(url.searchParams.get("end"));
  const local = Math.abs(start-Date.now())<26*3600000 && end-start>=23*3600000 && end-start<=25*3600000;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if(local) today.setTime(start);
  const tomorrow = new Date(local ? end : today.getTime() + 86400000);
  const options: Record<string, Prisma.CRMFollowUpWhereInput> = {
    all: {}, today: { dueDate: { gte: today, lt: tomorrow }, status: "PENDING" },
    upcoming: { dueDate: { gte: tomorrow }, status: "PENDING" },
    overdue: { dueDate: { lt: today }, status: "PENDING" },
    completed: { status: "COMPLETED" },
  };
  const where = Object.hasOwn(options, filter) ? options[filter] : options.all;
  const tx = workspaceDb();
  const [followUps, total] = await Promise.all([
    tx.cRMFollowUp.findMany({ where, skip, take: limit,
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      include: { application: { include: { company: true, contact: true } } },
    }),
    tx.cRMFollowUp.count({ where }),
  ]);
  return privateJson({ success: true, followUps, pagination: { page, limit, total, hasNextPage: page * limit < total } });
});
