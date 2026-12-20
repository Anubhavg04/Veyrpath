import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

function cell(value: unknown) {
  const raw = value instanceof Date ? value.toISOString() : String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"','""') + '"';
}

export const GET = protectedRoute(async () => {
  const rows = await workspaceDb().cRMApplication.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { jobTitle: true, company: { select: { name: true } }, status: true, source: true,
      resumeVersionName: true, createdAt: true, appliedAt: true, outreachSentAt: true,
      outreachChannel: true, recipientType: true, repliedAt: true, interviewAt: true, offerAt: true, jobUrl: true },
  });
  const csv = [
    ["Role","Company","Status","Source","Resume version","Tracked at","Submitted at","Outreach sent at","Channel",
      "Recipient type","Recruiter replied at","Interview confirmed at","Offer confirmed at","Job URL"],
    ...rows.map(row => [row.jobTitle, row.company?.name, row.status, row.source, row.resumeVersionName,
      row.createdAt, row.appliedAt, row.outreachSentAt, row.outreachChannel, row.recipientType,
      row.repliedAt, row.interviewAt, row.offerAt, row.jobUrl]),
  ].map(row => row.map(cell).join(",")).join("\r\n");
  return new Response(csv + "\r\n", { headers: {
    "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="veyrpath-applications.csv"',
  } });
});
