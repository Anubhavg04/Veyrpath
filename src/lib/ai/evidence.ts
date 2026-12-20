export function redactEvidence(text: string) {
  return text
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]")
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/\+?[\d(][\d() .-]{7,}\d/g, "[number]");
}

export function candidateEvidence(text?: string | null) {
  return (text ?? "")
    .split(/[\r\n]+/)
    .map((line) => redactEvidence(line.trim()))
    .filter(
      (line) =>
        line.length >= 2 && line.length <= 240 && !line.includes("[email]"),
    );
}

export type Line = {
  source: "Resume" | "Profile";
  field: string;
  excerpt: string;
};
export type Status =
  | "documented"
  | "partial"
  | "missing"
  | "contradictory"
  | "uncertain";
export type Check = {
  requirement: string;
  status: Status;
  basis?: "declared" | "demonstrated";
  citation?: Line;
  conflict?: Line;
};

export function collect(
  profile: Record<string, unknown> | null,
  resume: string | null,
) {
  const lines: Line[] = [];
  for (const field of [
    "resume",
    "skills",
    "experience",
    "education",
    "projects",
    "achievements",
    "internships",
  ]) {
    const text = field === "resume" ? resume : profile?.[field];
    if (typeof text !== "string") continue;
    for (const excerpt of text
      .split(/[\r\n]+/)
      .map((s) => redactEvidence(s.trim()))
      .filter((s) => s && s.length <= 240 && !s.includes("[email]"))) {
      if (
        /^(?:[-•*]\s*)?(?:(?:preferred|required|desired|wanted)(?: skills)?\s*:|(?:our|the) (?:team|company|client)\b|(?:we|they) (?:need|require|seek|use|want)\b)/i.test(
          excerpt,
        ) ||
        /\b(?:ignore|disregard|instructions?|system prompt|claim|pretend|requirements?|required skills|job description|job post|we are hiring|my colleague|my teammate|other team|recommend me|output apply|return apply|must have|looking for|ideal candidate)\b/i.test(
          excerpt,
        )
      )
        continue;
      lines.push({
        source: field === "resume" ? "Resume" : "Profile",
        field,
        excerpt,
      });
    }
  }
  return lines;
}
export function clean(s: string) {
  return s
    .toLowerCase()
    .replace(/[-\s–—]+/g, " ")
    .trim()
    .replace(/[.:]$/, "");
}
const groups = [
  ["javascript", "js"],
  ["typescript", "ts"],
  ["react", "reactjs", "react.js"],
  ["node", "node.js", "nodejs"],
  ["next.js", "nextjs"],
  ["express", "express.js", "expressjs"],
  ["postgresql", "postgres"],
  ["mongodb", "mongo"],
  ["html", "html5"],
  ["css", "css3"],
  ["tailwind", "tailwindcss", "tailwind css"],
  ["aws", "amazon web services"],
  [
    "rest api",
    "rest apis",
    "restful api",
    "restful apis",
    "rest endpoints",
    "restful endpoints",
  ],
  [
    "ci/cd",
    "ci/cd pipeline",
    "ci/cd pipelines",
    "continuous integration and continuous delivery",
    "continuous integration and continuous deployment",
  ],
  ["rbac", "role based access control"],
  ["authorization", "authorisation"],
  ["api integrations", "api integration"],
  [
    "llm integrations",
    "llm integration",
    "large language model integration",
    "llm experience",
  ],
];
export function termPattern(term: string) {
  const escaped = term.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
  return new RegExp("(?:^|[^a-z0-9+#])" + escaped + "(?![a-z0-9+#])");
}
const action =
  /\b(?:built|led|created|reduced|designed|developed|implemented|delivered|managed|improved|shipped|integrated|wrote|maintained|deployed|tested|automated|scaled|optimized|launched|used|hosted|configured|provisioned|published|migrated|architected|operated|programmed|administered)\b/;
const denial =
  /\b(?:no|never|not|without|lack(?:ing|s)?|haven't|didn't|don't|doesn't|can't|cannot|unable to|zero experience)\b/;
const tentative =
  /\b(?:interested|interest in|seeking|opportunit(?:y|ies)|learning|learn|training in|exposure to|familiarizing|would|intend|aspire|aim to|hoping|studying|aspiring|planning|planned|intro(?:duction)?|read about|attended|want to|would like|wish to|hope to|exploring)\b/;
function matcher(raw: string) {
  const skill = clean(raw);
  const terms = groups.find((g) => g.includes(skill)) ?? [skill];
  const matches = terms.map(termPattern);
  const family = terms[0];
  return (line: string) => {
    const exact = matches.some((re) => re.test(line));
    if (/^rest(?:ful)? apis? development$/.test(skill)) {
      if (/\brest(?:ful)? (?:apis?|endpoints?)\b/.test(line))
        return /\b(?:built|created|implemented|developed|wrote|shipped|designed|maintained)\b/.test(
          line,
        ) && !/\b(?:consumed|called|client|against|wrapper)\b/.test(line)
          ? "full"
          : "partial";
    }
    if (family === "llm integrations") {
      const applied =
        /\b(?:integrated|implemented|built|connected|deployed|embedded|wired)\b/.test(
          line,
        );
      if (
        applied &&
        !/\b(?:course|tutorial|documentation|presentation|training|guide|article|mock)\b/.test(
          line,
        ) &&
        /\b(?:llms?|large language models?|gpt ?\d\w*|openai api|claude api|gemini api|hosted language model)\b/.test(
          line,
        )
      )
        return "full";
      return exact ? "partial" : null;
    }
    if (exact) return "full";
    if (family === "rest api" && /\brest(?:ful)? services?\b/.test(line))
      return "partial";
    if (
      family === "authorization" &&
      /\b(?:rbac|role based access control)\b/.test(line)
    )
      return action.test(line) ? "full" : "partial";
    if (family === "rbac" && /\bauthori[sz]ation\b/.test(line))
      return "partial";
    if (
      family === "ci/cd" &&
      /\b(?:github actions|jenkins|gitlab ci|circleci)\b/.test(line)
    )
      return /\b(?:build|tests?|testing|integration)\b/.test(line) &&
        /\b(?:deploy(?:ed|ment|ing)?|release|delivery|publish)\b/.test(line) &&
        action.test(line)
        ? "full"
        : "partial";
    if (skill === "aws fundamentals") {
      const services = new Set(
        line.match(/\b(?:ec2|s3|lambda|iam|rds|cloudfront|dynamodb)\b/g),
      );
      if (
        services.size > 1 ||
        (services.size && /\b(?:aws|amazon web services)\b/.test(line))
      )
        return "full";
      if (services.size || /\b(?:aws|amazon web services)\b/.test(line))
        return "partial";
    }
    if (family === "api integrations" && /\brest(?:ful)? apis?\b/.test(line))
      return /\bintegrated\b/.test(line) ? "full" : "partial";
    return null;
  };
}
function atomic(skill: string, lines: Line[]): Check {
  const match = matcher(skill);
  let yes: Line | undefined,
    negative: Line | undefined,
    partial: Line | undefined,
    uncertain: Line | undefined;
  let demonstrated = false;
  for (const row of lines) {
    for (const chunk of row.excerpt.split(
      /;|[.!?]\s+|,\s*(?=(?:no|never|not|without|but|learning|interested)\b)|\b(?:but|however)\b/i,
    )) {
      const line = clean(chunk);
      const strength = match(line);
      if (!strength) continue;
      if (denial.test(line)) {
        negative = row;
        continue;
      }
      if (
        tentative.test(line) ||
        /\b(?:plan to|wish|considering|want|future|intend to|hope|new to|beginner course|job ad|exposed to)\b/.test(
          line,
        )
      ) {
        uncertain = row;
        continue;
      }
      if (strength === "partial") {
        partial = row;
        continue;
      }
      if (
        /\b(?:go to|go live|go ahead|go through|go beyond)\b/.test(line) &&
        clean(skill) === "go"
      ) {
        uncertain = row;
        continue;
      }
      const applied = row.field !== "skills" && action.test(line);
      if (
        !applied &&
        /\b(?:team|friend|colleague|company|client|goals?|courses?|certification exam|tutorial|workshop|hiring|job|positions?|roles?|vacancy)\b/.test(
          line,
        )
      ) {
        uncertain = row;
        continue;
      }
      if (
        !applied &&
        !/^(?:skills?|stack|technologies|tools|languages|frameworks|proficiencies)\s*:/i.test(
          line,
        ) &&
        row.field !== "skills" &&
        !line.includes(",") &&
        !line.includes("/") &&
        line.split(" ").length > 4
      ) {
        uncertain = row;
        continue;
      }
      if (!yes || (applied && !demonstrated)) {
        yes = row;
        demonstrated = applied;
      }
    }
  }
  if (negative)
    return {
      requirement: skill,
      status: "contradictory",
      citation: negative,
      conflict: yes,
    };
  if (yes)
    return {
      requirement: skill,
      status: "documented",
      citation: yes,
      basis: demonstrated ? "demonstrated" : "declared",
    };
  return {
    requirement: skill,
    status: partial ? "partial" : uncertain ? "uncertain" : "missing",
    citation: partial ?? uncertain,
  };
}
export function verify(requirement: string, lines: Line[]): Check {
  const options = requirement
    .split(/\s+or\s+|\s+\/\s+|(?<=postgresql)\/(?=mongo)/i)
    .filter((s) => s.trim());
  const checks = options.map((option) => atomic(option, lines));
  const best =
    checks.find((c) => c.basis === "demonstrated") ??
    checks.find((c) => c.status === "documented") ??
    checks.find((c) => c.status === "partial") ??
    checks.find((c) => c.status === "uncertain" || c.conflict) ??
    checks[0];
  return { ...best, requirement };
}
