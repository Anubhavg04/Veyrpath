import { clean, collect, verify, type Check } from "@/lib/ai/evidence";
import {
  eligibility,
  optional,
  extractExperienceFromPost,
} from "@/lib/ai/eligibility";

type Job = {
  requiredSkills?: string | null;
  preferredSkills?: string | null;
  experienceRequirement?: string | null;
  educationRequirement?: string | null;
  jobDescription?: string | null;
};
export function classify(skill: string, text: string) {
  const { status } = verify(skill, collect(null, text));
  return status === "documented"
    ? "documented"
    : status === "partial"
      ? "related"
      : "absent";
}
const split = (text?: string | null) =>
  (text ?? "")
    .split(/[,;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
const label = (s: string) =>
  s
    .replace(
      /^(?:required|preferred|optional|nice to have|mandatory|bonus)(?: skills)?\s*:\s*/i,
      "",
    )
    .replace(
      /(?:\s+|\s*[(])(?:preferred|optional|nice to have|a plus|not required|mandatory|required)[)]?$/i,
      "",
    )
    .trim();
function requirements(job: Job) {
  const required = new Map<string, string>(),
    preferred = new Map<string, string>();
  const marked = (job.jobDescription ?? "")
    .split(/[\n;]/)
    .filter((s) =>
      /^\s*(?:optional|preferred|nice to have|bonus)(?: skills)?\s*:/i.test(s),
    )
    .flatMap((s) => split(s.slice(s.indexOf(":") + 1)))
    .map(clean);
  for (const key of ["requiredSkills", "preferredSkills"] as const) {
    let soft = key === "preferredSkills";
    for (const part of split(job[key])) {
      if (
        /^(preferred|optional|nice to have|bonus|required|mandatory)( skills)?:/i.test(
          part,
        )
      )
        soft = optional.test(part);
      const name = label(part),
        id = clean(name);
      if (!id) continue;
      if (soft || optional.test(part) || marked.includes(id))
        preferred.set(id, name);
      else required.set(id, name);
    }
  }
  for (const key of required.keys()) preferred.delete(key);
  return {
    required: [...required.values()],
    preferred: [...preferred.values()],
  };
}
const supported = (checks: Check[]) =>
  checks.filter((c) => c.status === "documented").map((c) => c.requirement);
const missing = (checks: Check[]) =>
  checks.filter((c) => c.status !== "documented").map((c) => c.requirement);
function credit(c: Check) {
  if (c.status === "documented") return c.basis === "declared" ? 0.65 : 1;
  return c.status === "partial" ? 0.25 : 0;
}
const mean = (checks: Check[]) =>
  checks.reduce((sum, c) => sum + credit(c), 0) / checks.length;

// The legacy argument remains for saved analyses and audit callers. Model output is never evidence.
export function validateMatch(
  job: Job,
  profile: Record<string, unknown> | null,
  resumeText: string | null,
  _aiScore?: number,
) {
  void _aiScore;
  const lines = collect(profile, resumeText),
    skills = requirements(job);
  const required = skills.required.map((s) => verify(s, lines)),
    preferred = skills.preferred.map((s) => verify(s, lines));
  const stated = job.experienceRequirement?.trim() ?? "";
  const original = extractExperienceFromPost(job.jobDescription ?? "") ?? "";
  const experience =
    original &&
    optional.test(original) &&
    !optional.test(stated) &&
    !/\b(?:mandatory|minimum|must)\b/i.test(stated)
      ? original
      : stated || original;
  const rules = eligibility(
    experience,
    job.educationRequirement?.trim() ?? "",
    lines,
  );
  const matched = supported(required),
    gaps = missing(required);
  const components: { name: string; weight: number; fraction: number }[] = [];
  if (required.length)
    components.push({ name: "required", weight: 70, fraction: mean(required) });
  if (preferred.length)
    components.push({
      name: "preferred",
      weight: 10,
      fraction: mean(preferred),
    });
  if (rules.needsDuration)
    components.push({
      name: "experience",
      weight: 10,
      fraction: Number(rules.experienceMet),
    });
  if (rules.schoolRequired)
    components.push({
      name: "education",
      weight: 10,
      fraction: Number(!!rules.educationEvidence),
    });
  const weight = components.reduce((a, c) => a + c.weight, 0);
  const adjustedScore = weight
    ? Math.round(
        (100 * components.reduce((a, c) => a + c.weight * c.fraction, 0)) /
          weight,
      )
    : 0;
  const uncertainty = [...rules.uncertainty];
  if (!required.length)
    uncertainty.push("No explicit required skills were supplied.");
  const conflicts = required.filter((c) => c.conflict);
  if (conflicts.length)
    uncertainty.push(
      "Resolve conflicting evidence for " +
        conflicts.map((c) => c.requirement).join(", ") +
        ".",
    );
  const demonstrated = required.some((c) => c.basis === "demonstrated");
  if (matched.length && !demonstrated)
    uncertainty.push(
      "Only skill declarations were found. Confirm practical use.",
    );
  let recommendation: "APPLY" | "SKIP" | "CONSIDER", reason: string;
  if (rules.blockers.length) {
    recommendation = "SKIP";
    reason = rules.blockers.join(" ");
  } else if (
    required.length &&
    !matched.length &&
    !conflicts.length &&
    !required.some((c) => c.status === "partial")
  ) {
    recommendation = "SKIP";
    reason =
      "No required skill has supporting evidence. Review the requirements or supply supporting examples.";
  } else if (uncertainty.length || gaps.length) {
    recommendation = "CONSIDER";
    reason =
      uncertainty[0] ??
      "Review the unverified requirements — " + gaps.join(", ") + ".";
  } else {
    recommendation = "APPLY";
    reason =
      "All listed required skills have supporting evidence and no eligibility issue was identified.";
  }
  return {
    ...rules,
    uncertainty,
    components,
    checks: [...required, ...preferred],
    required,
    preferred,
    adjustedScore,
    recommendation,
    reason,
    hardMismatches: rules.blockers,
    experienceRequired: experience || "Not specified",
    requiredSkillsMatched: matched,
    requiredSkillsMissing: gaps,
    preferredSkillsMatched: supported(preferred),
    preferredSkillsMissing: missing(preferred),
    skillMatchPercentage: required.length
      ? Math.round((100 * matched.length) / required.length)
      : 0,
  };
}
export type ValidationResult = ReturnType<typeof validateMatch>;
