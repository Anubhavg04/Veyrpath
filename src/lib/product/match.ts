import { z } from "zod";
import { validateMatch } from "@/lib/ai/matchValidator";

const brief = z.string().trim().max(500).nullish();
export const comparisonInput = z.object({
  jobTitle: brief,
  experienceRequirement: brief,
  requiredSkills: brief,
  preferredSkills: brief,
  educationRequirement: brief,
  jobDescription: z.string().max(10000).nullish(),
});

type Job = z.infer<typeof comparisonInput>;
type Resume = {
  id: string;
  name: string;
  extractedText: string;
  isDefault?: boolean;
};

import { clean, termPattern, collect } from "@/lib/ai/evidence";
export { candidateEvidence, redactEvidence } from "@/lib/ai/evidence";

export function evidenceBreakdown(
  job: Job,
  profile: Record<string, unknown> | null,
  resumeText: string | null,
  modelScore?: number,
) {
  const result = validateMatch(job, profile, resumeText, modelScore);
  const evidence = result.checks.flatMap((c) =>
    c.status === "documented" && c.citation
      ? [{ ...c.citation, requirement: c.requirement, basis: c.basis }]
      : [],
  );
  return {
    result,
    evidence,
    reason: result.reason,
    qualification: result.educationEvidence?.excerpt ?? null,
    experienceEvidence: result.experienceEvidence,
    educationEvidence: result.educationEvidence,
    qualificationChecks: result.checks,
    scoreComponents: result.components,
    uncertainty: result.uncertainty,
    related: result.required
      .filter((c) => c.status === "partial")
      .map((c) => c.requirement),
    technicalAlignment: result.required.length
      ? result.skillMatchPercentage
      : null,
    preferredSkillsMissing: result.preferredSkillsMissing,
    actions: [
      ...(result.blockers.length
        ? [
            "Confirm whether the employer accepts equivalent experience or qualifications.",
          ]
        : []),
      ...(result.requiredSkillsMissing.length
        ? [
            "Review unverified requirements and add supporting evidence only where you have it.",
          ]
        : []),
      ...(result.uncertainty.length
        ? ["Clarify ambiguous requirements before relying on the score."]
        : []),
      ...(!result.blockers.length && result.requiredSkillsMatched.length
        ? ["Lead with a documented example of a matched skill."]
        : []),
    ],
  };
}

export function compareResumes(job: Job, resumes: Resume[]) {
  const title = (job.jobTitle ?? "")
    .split(/\W+/)
    .filter((w) => w.length > 3 && !/^(senior|junior|lead|staff)$/i.test(w))
    .slice(0, 6);
  return resumes
    .map((resume) => {
      const { result, evidence, qualification, related, uncertainty } =
        evidenceBreakdown(job, null, resume.extractedText);
      const lines = collect(null, resume.extractedText);
      const titleHits = title.filter((word) => {
        const pattern = termPattern(clean(word));
        return lines.some((l) => pattern.test(clean(l.excerpt)));
      });
      // A title is a tie breaker, never qualification evidence.
      return {
        id: resume.id,
        name: resume.name,
        isDefault: !!resume.isDefault,
        score: result.components.length ? result.adjustedScore : null,
        related,
        requiredMatched: result.requiredSkillsMatched,
        requiredMissing: result.requiredSkillsMissing,
        preferredMatched: result.preferredSkillsMatched,
        preferredMissing: result.preferredSkillsMissing,
        experienceYears: result.candidateYears,
        qualification,
        titleHits,
        evidence,
        blockers: result.blockers,
        uncertainty,
      };
    })
    .sort(
      (a, b) =>
        Number(!!b.requiredMatched.length) -
          Number(!!a.requiredMatched.length) ||
        (b.score ?? -1) - (a.score ?? -1) ||
        b.requiredMatched.length - a.requiredMatched.length ||
        a.blockers.length - b.blockers.length ||
        b.titleHits.length - a.titleHits.length ||
        Number(b.isDefault) - Number(a.isDefault) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
}
