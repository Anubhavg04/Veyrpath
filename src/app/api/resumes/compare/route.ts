import {signal} from "@/lib/product/telemetry";
import { readJson } from "@/lib/security/input";
import { privateJson } from "@/lib/security/auth";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";
import { compareResumes, comparisonInput } from "@/lib/product/match";

export const POST = protectedRoute(async (request) => {
  const input = comparisonInput.safeParse(await readJson(request, 64 * 1024).catch(() => null));
  if (!input.success) return privateJson({ error: "Enter valid job requirements." }, 400);
  const resumes = await workspaceDb().resume.findMany({
    select: { id: true, name: true, extractedText: true, isDefault: true },
  });
  const ranked = compareResumes(input.data, resumes);
  signal("resume_comparison_completed");
  return privateJson({
    recommendedId: ranked[0]?.score != null ? ranked[0].id : null,
    ranked,
  });
});
