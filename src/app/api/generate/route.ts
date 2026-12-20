import { signal } from "@/lib/product/telemetry";
import { draftVersion } from "@/lib/product/draftVersion";
import { NextRequest } from "next/server";
import { selectFacts } from "@/lib/product/outreachEvidence";
import { z } from "zod";
import { analyzeMatch, MatchAnalysisSchema } from "@/lib/ai/analyzeMatch";

import {
  evidenceBreakdown,
  candidateEvidence,
  compareResumes,
} from "@/lib/product/match";
import {
  createOutreachDrafts,
  outreachPreferences,
} from "@/lib/product/outreach";
import { recordProductEvent, workspaceEvent } from "@/lib/product/events";
import {
  aiError,
  useAi,
  cacheRevision,
  schemaRevision,
  workflowKey,
  AiRejection,
} from "@/lib/ai/usage";
import { defaultModel } from "@/lib/ai/client";
import { digest, emailSchema, privateJson } from "@/lib/security/auth";
import { BodyLimitError, optionalUrl, readJson } from "@/lib/security/input";
import {
  protectedRoute,
  withWorkspace,
  workspaceSession,
} from "@/lib/security/workspace";

const brief = z.string().trim().max(500).nullish();
const jobSchema = z.object({
  recruiterName: brief,
  recruiterDesignation: brief,
  recruiterEmail: emailSchema.or(z.literal("")).nullish(),
  company: brief,
  jobTitle: brief,
  experienceRequirement: brief,
  location: brief,
  workMode: brief,
  joiningRequirement: brief,
  requiredSkills: brief,
  preferredSkills: brief,
  educationRequirement: brief,
  jobDescription: z.string().trim().max(10000).nullish(),
  applicationInstruction: z.string().trim().max(3000).nullish(),
  linkedinUrl: optionalUrl.or(z.literal("")),
});
const inputSchema = z.object({
  originalPost: z.string().trim().min(10).max(18000),
  jobInfo: jobSchema,
  recommendedResume: z.boolean().optional(),
  preferences: outreachPreferences.optional(),
  resumeId: z.string().uuid().or(z.literal("")).nullish(),
  additionalContext: z.string().trim().max(2000).nullish(),
});
const scoringVersion = "4";

function removeContactData(value: string | null | undefined) {
  return (value ?? "")
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]")
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/\+?[\d(][\d() .-]{7,}\d/g, "[number]");
}

export const POST = protectedRoute(
  async (request: NextRequest) => {
    try {
      const parsed = inputSchema.safeParse(await readJson(request, 128 * 1024));
      if (!parsed.success)
        return privateJson(
          {
            error: "Check the job details, selected resume, and input limits.",
          },
          400,
        );
      const { originalPost, jobInfo, resumeId, additionalContext } =
        parsed.data;
      const preferences =
        parsed.data.preferences ?? outreachPreferences.parse({});
      const { userId } = workspaceSession();
      const { profile, resume } = await withWorkspace(async (tx) => ({
        profile: await tx.candidateProfile.findUnique({ where: { userId } }),
        resume: await tx.resume.findFirst({
          where: resumeId ? { id: resumeId } : { isDefault: true },
          select: {
            id: true,
            name: true,
            extractedText: true,
            updatedAt: true,
          },
        }),
      }));
      if (!profile)
        return privateJson(
          { error: "Save your candidate profile first." },
          409,
        );
      if (resumeId && !resume)
        return privateJson({ error: "Resume not found." }, 404);
      const candidate = {
        skills: removeContactData(profile.skills).slice(0, 2000),
        experience: removeContactData(profile.experience).slice(0, 2000),
        education: removeContactData(profile.education).slice(0, 1000),
        internships: removeContactData(profile.internships).slice(0, 1000),
        projects: removeContactData(profile.projects).slice(0, 1000),
        achievements: removeContactData(profile.achievements).slice(0, 1000),
      };
      const evidenceText = candidateEvidence(resume?.extractedText)
        .join("\n")
        .slice(0, 10000);
      const modelJob = {
        jobTitle: jobInfo.jobTitle,
        experienceRequirement: jobInfo.experienceRequirement,
        requiredSkills: jobInfo.requiredSkills,
        preferredSkills: jobInfo.preferredSkills,
        educationRequirement: jobInfo.educationRequirement,
        jobDescription: removeContactData(jobInfo.jobDescription).slice(
          0,
          6000,
        ),
      };
      const context = { modelJob, candidate, evidenceText };
      const generationContext = {
        jobInfo,
        additionalContext: additionalContext ?? null,
        preferences,
      };
      const candidateRevision = digest(
        JSON.stringify([
          profile.id,
          profile.updatedAt,
          resume?.id,
          resume?.updatedAt,
          profile.skills,
          profile.experience,
          profile.education,
          profile.projects,
          profile.achievements,
          profile.internships,
          resume?.extractedText,
        ]),
      );
      const requestKey = digest(
        JSON.stringify([
          originalPost,
          generationContext,
          profile.updatedAt,
          resume?.id,
          resume?.updatedAt,
          defaultModel,
          scoringVersion,
          "outreach-v2",
          cacheRevision,
          schemaRevision(MatchAnalysisSchema),
          candidateRevision,
        ]),
      );
      const prior = await withWorkspace((tx) =>
        tx.outreach.findUnique({
          where: { userId_requestKey: { userId, requestKey } },
          select: { matchAnalysis: true },
        }),
      );
      let snapshot: unknown;
      try {
        snapshot = JSON.parse(prior?.matchAnalysis ?? "{}").modelSnapshot;
      } catch {
        snapshot = null;
      }
      const savedModel = MatchAnalysisSchema.safeParse(snapshot);
      await workspaceEvent("FIRST_ANALYSIS_STARTED");
      const model = await useAi(
        "match",
        context,
        MatchAnalysisSchema,
        () => analyzeMatch(modelJob, candidate, evidenceText),
        {
          workflow: workflowKey(originalPost),
          candidateRevision,
          snapshot: savedModel.success ? savedModel.data : undefined,
        },
      );
      const { result: validation, ...breakdown } = evidenceBreakdown(
        jobInfo,
        profile,
        resume?.extractedText ?? null,
      );

      const skippedOutreach = validation.recommendation === "SKIP";
      const facts = skippedOutreach
        ? []
        : selectFacts(
            validation,
            profile,
            resume?.extractedText ?? null,
            preferences,
            additionalContext,
          );
      const drafts = createOutreachDrafts({
        post: originalPost,
        instructions: jobInfo.applicationInstruction,
        title: jobInfo.jobTitle,
        company: jobInfo.company,
        candidateName: profile.name,
        recruiterName: jobInfo.recruiterName,
        preferences,
        facts,
      });
      const policy = drafts.policy;
      const outreachNotes = skippedOutreach ? [] : [...policy.notes];
      if (!skippedOutreach && (policy.email || policy.dm) && !facts.length)
        outreachNotes.push(
          "No relevant example could be safely quoted. Review the draft and add a specific example if available.",
        );
      const matchAnalysis = {
        outreachNotes,
        outreachEvidence: facts.map(({ line, requirement }) => ({
          ...line,
          requirement,
        })),
        ...breakdown,
        modelInterpretation: {
          estimatedScore: model.overallMatchPercentage,
          observations: [],
        },
        overallMatchPercentage: validation.adjustedScore,
        recommendation: validation.recommendation,
        strengths: [
          ...validation.requiredSkillsMatched,
          ...validation.preferredSkillsMatched,
        ],
        gaps: [
          ...validation.hardMismatches,
          ...validation.required
            .filter((check) => check.status !== "documented")
            .map(
              (check) => check.requirement + " · " + check.status + " evidence",
            ),
        ],
        experienceFit:
          validation.requiredYears === 0
            ? "No minimum professional duration required."
            : `${validation.candidateExperience}. Role requirement: ${validation.experienceRequired}.`,
        hardMismatches: validation.hardMismatches,
        experienceRequired: validation.experienceRequired,
        candidateExperience: validation.candidateExperience,
        requiredSkillsMatched: validation.requiredSkillsMatched,
        requiredSkillsMissing: validation.requiredSkillsMissing,
        preferredSkillsMatched: validation.preferredSkillsMatched,
        skillMatchPercentage: validation.skillMatchPercentage,
        scoringVersion,
      };
      const storedJob = {
        emailSubject:
          !skippedOutreach && policy.email ? drafts.email.subject : null,
        emailBody: !skippedOutreach && policy.email ? drafts.email.body : null,
        linkedinDm: !skippedOutreach && policy.dm ? drafts.dm.body : null,
        connectionDraft:
          !skippedOutreach && policy.connection ? drafts.connection : null,
        followUpDraft:
          !skippedOutreach && policy.followUp ? drafts.followUp : null,
        originalPost,
        recruiterName: jobInfo.recruiterName,
        recruiterDesignation: jobInfo.recruiterDesignation,
        recruiterEmail: jobInfo.recruiterEmail || null,
        company: jobInfo.company,
        jobTitle: jobInfo.jobTitle,
        experienceRequirement: jobInfo.experienceRequirement,
        location: jobInfo.location,
        workMode: jobInfo.workMode,
        joiningRequirement: jobInfo.joiningRequirement,
        requiredSkills: jobInfo.requiredSkills,
        preferredSkills: jobInfo.preferredSkills,
        jobDescription: jobInfo.jobDescription,
        applicationInstruction: jobInfo.applicationInstruction,
        resumeId: resume?.id ?? null,
        recipientType: preferences.recipient,
        matchScore: matchAnalysis.overallMatchPercentage,
        matchAnalysis: JSON.stringify({
          ...matchAnalysis,
          generationContext,
          modelSnapshot: model,
        }),
        scoringVersion,
      };
      const outreach = await withWorkspace(async (tx) => {
        const current = await tx.candidateProfile.findUnique({
          where: { userId },
          select: { id: true, updatedAt: true },
        });
        const selected = await tx.resume.findFirst({
          where: resumeId
            ? { userId, id: resumeId }
            : { userId, isDefault: true },
          select: { id: true, updatedAt: true },
        });
        if (
          current?.id !== profile.id ||
          current.updatedAt.getTime() !== profile.updatedAt.getTime() ||
          selected?.id !== resume?.id ||
          selected?.updatedAt.getTime() !== resume?.updatedAt.getTime()
        )
          throw new AiRejection(
            "Candidate information changed. Review and retry.",
            409,
          );
        await recordProductEvent(tx, userId, "FIRST_ANALYSIS_COMPLETED");
        if (parsed.data.recommendedResume && resume) {
          const owned = await tx.resume.findMany({
            select: {
              id: true,
              name: true,
              extractedText: true,
              isDefault: true,
            },
          });
          if (compareResumes(jobInfo, owned)[0]?.id === resume.id)
            await recordProductEvent(tx, userId, "RECOMMENDATION_USED");
        }
        const existing = await tx.outreach.findUnique({
          where: { userId_requestKey: { userId, requestKey } },
        });
        if (existing) return existing;
        signal("match_analysis_completed");
        const row = await tx.outreach.create({
          data: { ...storedJob, requestKey, userId },
        });

        if (row.emailBody || row.linkedinDm)
          await recordProductEvent(tx, userId, "OUTREACH_GENERATED");
        return row;
      }, true);
      // Return the persisted user copy, even after edits or concurrent replays.
      return privateJson({
        success: true,
        outreachId: outreach.id,
        draftVersion: draftVersion(outreach),
        usedResumeId: resume?.id ?? null,
        recipientType: outreach.recipientType,
        matchAnalysis,
        skippedOutreach,
        email:
          policy.email && outreach.emailBody
            ? { subject: outreach.emailSubject ?? "", body: outreach.emailBody }
            : null,
        dm:
          policy.dm && outreach.linkedinDm
            ? { body: outreach.linkedinDm }
            : null,
        connection: policy.connection ? outreach.connectionDraft : null,
        followUp: policy.followUp ? outreach.followUpDraft : null,
        warning: outreachNotes[0],
      });
    } catch (error) {
      if (error instanceof BodyLimitError)
        return privateJson({ error: "Job input is too large." }, 413);
      if (error instanceof SyntaxError)
        return privateJson({ error: "Invalid JSON." }, 400);
      return aiError(error);
    }
  },
  { transaction: false },
);
