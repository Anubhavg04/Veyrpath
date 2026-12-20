import {signal} from "@/lib/product/telemetry";
import { NextRequest } from "next/server";
import { z } from "zod";
import { BodyLimitError, readJson } from "./input";
import { protectedRoute, workspaceDb, workspaceSession } from "./workspace";
import { privateJson } from "./auth";

const profile = z.object(
  Object.fromEntries(
    [
      "name",
      "education",
      "skills",
      "experience",
      "internships",
      "projects",
      "achievements",
      "targetRoles",
      "preferredLocations",
      "otherInformation",
    ].map((key) => [key, z.string().trim().max(6000).nullable().optional()]),
  ),
);

export const GET = protectedRoute(async (request: NextRequest) => {
  if (request.nextUrl.searchParams.get("summary") === "1")
    return privateJson(
      (await workspaceDb().candidateProfile.findUnique({
        where: { userId: workspaceSession().userId },
        select: { name: true },
      })) ?? {},
    );
  const resume = await workspaceDb().resume.findFirst({
    where: { isDefault: true },
    select: { name: true, extractedText: true },
  });
  const line = resume?.extractedText.match(
    /^\s*(?:technical )?skills\s*:\s*([^\r\n]{2,250})/im,
  )?.[1];
  return privateJson({
    suggestion: line ? { skills: line, source: resume?.name } : null,
    profile:
      (await workspaceDb().candidateProfile.findUnique({
        where: { userId: workspaceSession().userId },
      })) ?? {},
  });
});

export const PUT = protectedRoute(async (request: NextRequest) => {
  try {
    const data = profile.safeParse(await readJson(request));
    if (!data.success)
      return privateJson({ error: "Invalid profile fields." }, 400);
    const userId = workspaceSession().userId;
    const saved = await workspaceDb().candidateProfile.upsert({
      where: { userId },
      create: { ...data.data, userId },
      update: data.data,
    });
    if(saved.name||saved.skills||saved.experience)signal("profile_completed",true);
    return privateJson({ success: true, profile: saved });
  } catch (error) {
    if (error instanceof BodyLimitError)
      return privateJson({ error: "Profile is too large." }, 413);
    if (error instanceof SyntaxError)
      return privateJson({ error: "Invalid JSON." }, 400);
    throw error;
  }
});
