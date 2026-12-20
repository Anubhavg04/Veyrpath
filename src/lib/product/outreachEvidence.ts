import {
  collect,
  verify,
  clean,
  termPattern,
  type Line,
} from "@/lib/ai/evidence";
import type { ValidationResult } from "@/lib/ai/matchValidator";
import type { OutreachPreferences } from "@/lib/product/outreach";
import { unsafe } from "@/lib/product/applicationRules";

const verb =
  /^(?:built|wrote|implemented|integrated|delivered|shipped|reduced|increased|improved|led|maintained|deployed|automated|created|managed|scaled|optimized|tested|developed|designed|launched|configured|provisioned|migrated|used|published|operated|hosted)\b/i;
const prohibited =
  /[\[\]{}@]|https?:|(?:\d[ .-]?){8}|\b(?:contact|apply|send|hire me|reference|attached|submitted|forward|reach out|must|should|not|never|no|without|learning|interested|aspiring|looking for|requirement|want|hope to|plan to|say|write that|do not|add me|recipient|tell them|confidential)\b/i;
export function safeFact(value: string) {
  const fact = value
    .trim()
    .replace(/^[-•*]\s*/, "")
    .replace(/[.!]+$/, "");
  return fact.length > 1 &&
    fact.length <= 155 &&
    !unsafe.test(fact) &&
    !prohibited.test(fact) &&
    !/[?!;]|[.]\s/.test(fact)
    ? fact
    : "";
}
export function actionSentence(value?: string) {
  const fact = safeFact(value ?? "");
  if (/^I /i.test(fact) && verb.test(fact.slice(2))) return fact + ".";
  return verb.test(fact)
    ? "I " + fact[0].toLowerCase() + fact.slice(1) + "."
    : "";
}
export type Selection = ReturnType<typeof selectFacts>;
export function selectFacts(
  validation: ValidationResult,
  profile: Record<string, unknown>,
  resume: string | null,
  prefs: OutreachPreferences,
  context?: string | null,
) {
  const lines = collect(profile, resume);
  const inputs = validation.checks.filter(
    (c) => c.status === "documented" && c.citation,
  );
  const words = [
    ...new Set(clean(context ?? "").match(/[a-z0-9+#.]{3,}/g) ?? []),
  ]
    .filter(
      (s) =>
        ![
          "the",
          "with",
          "and",
          "for",
          "please",
          "focus",
          "use",
          "from",
          "that",
        ].includes(s),
    )
    .slice(0, 16)
    .map(termPattern);
  const options: {
    sentence: string;
    line: Line;
    score: number;
    requirement: string;
  }[] = [];
  const add = (
    line: Line,
    sentence: string,
    base: number,
    requirement: string,
  ) => {
    if (!sentence) return;
    const s = clean(sentence);
    const interest = {
      RECRUITER: /\b(?:professional experience|degree|years|internship)\b/,
      FOUNDER:
        /\b(?:users?|customers?|launched|shipped|revenue|costs?|reduced|increased|saved|product)\b/,
      HIRING_MANAGER:
        /\b(?:latency|tests?|api|apis|database|implemented|migrated|architecture|performance|debugged|pipelines?)\b/,
      EMPLOYEE_REFERRAL:
        /\b(?:built|project|created|team|designed|collaborated|mentored)\b/,
    }[prefs.recipient];
    const score =
      base +
      (interest.test(s) ? 7 : 0) +
      (words.some((re) => re.test(s)) ? 10 : 0) +
      (/\d+(?:%|ms|\s+users|\s+customers)/i.test(s) ? 4 : 0);
    options.push({ line, sentence, score, requirement });
  };
  for (const check of inputs) {
    const required = validation.required.includes(check);
    const req = check.requirement;
    // Recheck each candidate excerpt with the frozen verifier. A context hint can only reorder eligible facts.
    if (check.basis === "demonstrated") {
      for (const row of lines) {
        // Separate an explicit negative tail only at a clause boundary. Verify
        // the retained claim again and keep the full source line for review.
        const denial = row.excerpt.match(/,\s+no ([\w+#. -]+?)\.?$/i);
        const excerpt =
          denial &&
          validation.required.some(
            (c) =>
              c.status === "contradictory" &&
              clean(c.requirement) === clean(denial[1]),
          )
            ? row.excerpt.slice(0, denial.index)
            : row.excerpt;
        const sentence = actionSentence(excerpt);
        if (
          !sentence ||
          verify(req, [{ ...row, excerpt }]).basis !== "demonstrated"
        )
          continue;
        add(row, sentence, required ? 30 : 26, req);
      }
    }
    if (
      check.basis === "declared" &&
      check.citation &&
      req.length <= 40 &&
      safeFact(req) &&
      !/\b(?:or|years?|expert|proficient|certified|experience)\b/i.test(req) &&
      /^[\w .+#/-]+$/.test(req)
    ) {
      const matched = check.citation.excerpt.match(
        new RegExp(
          "(?<![a-z0-9+#])" +
            req.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&") +
            "(?![a-z0-9+#])",
          "i",
        ),
      );
      if (matched && safeFact(check.citation.excerpt))
        add(
          check.citation,
          "I list " + matched[0] + " among my skills.",
          4,
          req,
        );
    }
  }
  if (validation.educationEvidence && validation.schoolRequired) {
    const fact = safeFact(validation.educationEvidence.excerpt);
    if (fact && fact.length <= 85)
      add(
        validation.educationEvidence,
        "My education includes " + fact + ".",
        20,
        "education",
      );
  }
  if (validation.experienceMet && validation.experienceEvidence) {
    const fact = safeFact(validation.experienceEvidence.excerpt);
    if (/^\d+(?:\.\d+)?\+? years? of professional experience$/i.test(fact))
      add(
        validation.experienceEvidence,
        "I have " + fact + ".",
        24,
        "experience",
      );
  }
  const ranked = options.sort(
    (a, b) => b.score - a.score || a.sentence.length - b.sentence.length,
  );
  const first = ranked[0];
  const second = ranked.find(
    (o) =>
      o.score >= 20 &&
      o.sentence !== first.sentence &&
      o.requirement !== first.requirement &&
      !o.sentence.includes(first.sentence.slice(0, -1)) &&
      !first.sentence.includes(o.sentence.slice(0, -1)),
  );
  return [first, second].filter((item) => item !== undefined);
}
