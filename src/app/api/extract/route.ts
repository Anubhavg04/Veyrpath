import {signal} from "@/lib/product/telemetry";
import { NextRequest } from "next/server";
import { subjectFrom } from "@/lib/product/signals";
import { extractJobInfo, JobExtractionSchema } from "@/lib/ai/extractJob";

import { extractExperienceFromPost } from "@/lib/ai/eligibility";
import { z } from "zod";
import { privateJson, emailSchema } from "@/lib/security/auth";
import { BodyLimitError, optionalUrl, readJson } from "@/lib/security/input";
import { protectedRoute } from "@/lib/security/workspace";
import { aiError, useAi } from "@/lib/ai/usage";

export const POST = protectedRoute(async (request: NextRequest) => {
  try {
    const parsed = z.object({ postContent: z.string().trim().min(10).max(18000) }).safeParse(await readJson(request, 80 * 1024));
    if (!parsed.success) return privateJson({ error: "Enter a job post of 10 to 18,000 characters." }, 400);
    const { postContent } = parsed.data;
    const job = await useAi("extract", postContent, JobExtractionSchema, () => extractJobInfo(postContent));
    signal("job_extraction_completed");
    const emails = new Set((postContent.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [])
      .map(value => value.toLowerCase()));
    const email = emailSchema.safeParse(job.recruiterEmail);
    const link = optionalUrl.safeParse(job.linkedinUrl);
    const subject=subjectFrom(postContent);
    return privateJson({ success: true, job: {
      ...job,
      applicationInstruction: subject ? ("Subject: "+subject+"\n"+(job.applicationInstruction??"").split("\n").filter(line=>!subjectFrom(line)).join("\n")).trim().slice(0,3000) : job.applicationInstruction,
      recruiterName: job.recruiterName && postContent.toLowerCase().includes(job.recruiterName.toLowerCase()) ? job.recruiterName : null,
      recruiterDesignation: job.recruiterDesignation && postContent.toLowerCase().includes(job.recruiterDesignation.toLowerCase()) ? job.recruiterDesignation : null,
      recruiterEmail: email.success && emails.has(email.data) ? email.data : null,
      linkedinUrl: link.success && link.data && postContent.includes(link.data) ? link.data : null,
      experienceRequirement: extractExperienceFromPost(postContent) ?? job.experienceRequirement,
    } });
  } catch (error) {
    if (error instanceof BodyLimitError) return privateJson({ error: "Job post is too large." }, 413);
    if (error instanceof SyntaxError) return privateJson({ error: "Invalid JSON." }, 400);
    return aiError(error);
  }
}, { transaction: false });
