import type { Line } from "@/lib/ai/evidence";

export const optional =
  /\b(?:prefer(?:red|able|ably|ence)?|ideally|desirable|optional|bonus|a plus|nice[ -]to[ -]have|not (?:mandatory|required|necessary|essential)|advantageous)\b/i;
const duration =
  /\b(\d{1,2}(?:\.\d+)?)\s*(\+)?\s*(?:(?:[-–—]|to)\s*(\d{1,2}(?:\.\d+)?))?\s*(years?|yrs?|months?|mos?)\b/i;
const entry =
  /\b(?:freshers?|(?:new|recent|fresh) graduates?|entry[ -]level|no (?:prior |professional )?experience|without experience)\b/i;
const excludes =
  /\b(?:no freshers?|freshers? (?:are )?not|experienced only)\b/i;
const alternatives = /\b(?:or|equivalent|flexible|alternative)\b/i;

// Preserve the original modifiers. A bare number detached from its clause is unsafe.
export function extractExperienceFromPost(post: string) {
  const clauses = post
    .split(/[\r\n;]+|[.!?]\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length && s.length <= 500);
  const found: string[] = [];
  let softSection = false;
  for (const clause of clauses) {
    if (
      /^(?:preferred|optional|nice to have|bonus|required|mandatory|minimum)(?: qualifications| requirements| skills)?\s*:?\s*$/i.test(
        clause,
      )
    ) {
      softSection = optional.test(clause);
      continue;
    }
    if (/^(?:required|mandatory|minimum)\b/i.test(clause)) softSection = false;
    if (
      !entry.test(clause) &&
      !excludes.test(clause) &&
      !(
        duration.test(clause) &&
        (/\b(?:experience|exp|minimum|maximum|mandatory|required|only|preferred|optional|ideally|nice to have|professional|proven)\b/i.test(
          clause,
        ) ||
          /^\d/.test(clause))
      )
    )
      continue;
    if (
      /\b(?:company history|founded|warranty|contract duration|bond|lock.in)\b/i.test(
        clause,
      )
    )
      continue;
    found.push(softSection ? "Preferred " + clause : clause);
  }
  return found.length && found.join("; ").length <= 500
    ? found.join("; ")
    : null;
}
function limits(text: string) {
  // A reviewed field can retain a section heading on its own line.
  // Carry it through the same clause parser used for the raw post.
  if (
    /^\s*(?:preferred|optional|nice to have|bonus)(?: qualifications| requirements| skills)?\s*:?\s*$/im.test(
      text,
    )
  )
    text = extractExperienceFromPost(text) ?? text;
  let min: number | null = null,
    max: number | null = null,
    ambiguous = false,
    exclude = false;
  for (const clause of text.split(
    /;|\n|,\s*(?=(?:\d+\s*(?:years?|yrs?|months?|preferred|mandatory|required)|maximum|minimum|at least|required:))/i,
  )) {
    if (!clause.trim() || optional.test(clause)) continue;
    if (/^\s*\d+\s*(required|mandatory)\s*$/i.test(clause)) {
      ambiguous = true;
      continue;
    }
    if (excludes.test(clause)) exclude = true;
    if (/\b(?:freshers? only|only freshers?)\b/i.test(clause)) max = 0;
    const m = clause.match(duration);
    if (!m && excludes.test(clause)) continue;
    if (
      alternatives.test(clause.replace(/\bor more\b/i, "")) ||
      (/\binternships?\b/i.test(clause) && m)
    ) {
      ambiguous = true;
      continue;
    }
    if (m) {
      // A global career total cannot establish tenure with a particular skill.
      const tail = clause.slice((m.index ?? 0) + m[0].length);
      if (
        /^\s*(?:(?:of\s+)?(?:professional\s+)?experience\s+)?(?:in|with|using)\s+\w/i.test(
          tail,
        ) ||
        /^\s+of\s+(?!(?:professional|industry|work|commercial|experience|full.time)\b)\w/i.test(
          tail,
        )
      )
        ambiguous = true;
      const factor = /^m/i.test(m[4]) ? 12 : 1;
      const low = Number(m[1]) / factor,
        high = m[3] ? Number(m[3]) / factor : null;
      if (high !== null && high < low) {
        ambiguous = true;
        continue;
      }
      if (/\b(?:max(?:imum)?|up to|at most|no more than)\b/i.test(clause))
        max = high ?? low;
      else {
        min = Math.max(min ?? 0, low);
        if (high !== null && /\b(?:strictly|only|strict)\b/i.test(clause))
          max = high;
        if (low > 0 && /\bfreshers? (?:are )?welcome\b/i.test(clause))
          ambiguous = true;
      }
    } else if (entry.test(clause)) min = min ?? 0;
    else if (!/^(?:none|not specified|n\/a|internship)$/i.test(clause.trim()))
      ambiguous = true;
  }
  if (min !== null && max !== null && min > max) ambiguous = true;
  return { min, max, ambiguous, exclude };
}
function history(lines: Line[]) {
  const records = lines.flatMap((row) => {
    if (!["experience", "resume"].includes(row.field)) return [];
    const s = row.excerpt;
    if (
      /\b(?:intern\w*|academic|project[s]?|volunteer\w*|community|stud(?:y|ies)|course\w*|training|student|seeking|learning)\b/i.test(
        s,
      )
    )
      return [];
    if (/\bnot (?:a )?fresher\b/i.test(s)) return [];
    if (
      /\bfresher\b|^no (?:prior |professional |work )*experience[.! ]*$/i.test(
        s,
      )
    )
      return [{ row, years: 0, lower: false }];
    const m = s.match(duration);
    if (!m || m[3] || /\b(?:not|never|less than|under|up to)\b/i.test(s))
      return [];
    if (
      !/\b(?:professional|work|industry|full[ -]time|commercial)\s+experience\b|\b(?:worked|employed)\s+(?:as|for)\b/i.test(
        s,
      ) &&
      !(
        row.field === "experience" &&
        /^\d[\d.+ ]*(?:years?|months?|yrs?)(?: of experience)?$/i.test(s)
      )
    )
      return [];
    return [
      {
        row,
        years: Number(m[1]) / (/^m/i.test(m[4]) ? 12 : 1),
        lower: !!m[2] || /\bat least\b/i.test(s),
      },
    ];
  });
  const conflict = new Set(records.map((r) => r.years)).size > 1;
  return {
    record: conflict ? undefined : (records.find((r) => r.lower) ?? records[0]),
    conflict,
  };
}
const levels = [
  /\b(?:bachelor\w*|b\.?\s?(?:tech|sc|eng|a|s))\b/i,
  /\b(?:master\w*|m\.?\s?(?:tech|sc|eng|a|s))\b/i,
  /\b(?:ph\.?d|doctorate)\b/i,
];
const subjects = [
  /\b(?:computer science|cs)\b/i,
  /\b(?:mathematics|maths?)\b/i,
  /\bphysics\b/i,
  /\bstatistics\b/i,
  /\b(?:electrical engineering|ee)\b/i,
  /\bdesign\b/i,
  /\binformation technology\b/i,
];
const dates = (s: string) => s.match(/\b(?:19|20)\d{2}\b/g)?.map(Number) ?? [];
function education(text: string, lines: Line[]) {
  const degrees = levels.filter((re) => re.test(text)),
    fields = subjects.filter((re) => re.test(text)),
    years = dates(text);
  const anyDegree = /\bdegree\b/i.test(text);
  const equivalent =
    /\bequivalent|or (?:relevant |professional )?experience\b/i.test(text);
  let mismatch = false;
  for (const row of lines) {
    if (!["resume", "education"].includes(row.field)) continue;
    const s = row.excerpt;
    if (
      /\b(?:no|not|without|never|incomplete|dropped|pursuing|enrolled|expected|seeking|candidate|planning)\b/i.test(
        s,
      )
    )
      continue;
    if (
      !levels.some((re) => re.test(s)) &&
      !/\b(?:graduat\w*|class of|degree)\b/i.test(s)
    )
      continue;
    const earned = dates(s).slice(-1);
    const dateOk =
      !years.length ||
      earned.some(
        (y) =>
          years.includes(y) ||
          (years.length === 2 &&
            /\d{4}\s*(?:[-–—]|to)\s*\d{4}/i.test(text) &&
            y >= years[0] &&
            y <= years[1]),
      );
    const credential = text.match(/\b(?:b|m)\.?(?:tech|sc|eng|a|s)\b/i)?.[0];
    const exactCredential =
      !credential ||
      degrees.length > 1 ||
      s
        .toLowerCase()
        .replace(/\./g, "")
        .split(/\W+/)
        .includes(credential.toLowerCase().replace(/\./g, ""));
    const discipline = text.match(
      /\b(?:in|of|[bm]\.?(?:tech|sc|eng|a|s)(?!\s+(?:required|mandatory|only|or|degree|graduates?|preferred)\b))\s+([a-z ]+?)(?:\s+(?:required|mandatory|only|or)\b|[,\d]|$)/i,
    )?.[1];
    if (
      !exactCredential ||
      (discipline &&
        !fields.length &&
        !s.toLowerCase().includes(discipline.trim().toLowerCase()))
    )
      continue;
    const degreeOk = degrees.length
      ? degrees.some((re) => re.test(s))
      : !anyDegree || levels.some((re) => re.test(s)) || /\bdegree\b/i.test(s);
    const subjectOk = !fields.length || fields.some((re) => re.test(s));
    if (
      (degrees.length || years.length || fields.length || anyDegree) &&
      dateOk &&
      degreeOk &&
      subjectOk
    )
      return { citation: row, blocked: false };
    if (
      (!dateOk &&
        earned.length &&
        /\b(?:only|must|required|mandatory|eligible)\b/i.test(text)) ||
      (!subjectOk &&
        subjects.some((re) => re.test(s)) &&
        /\b(?:mandatory|only)\b/i.test(text))
    )
      mismatch = true;
  }
  return { citation: null, blocked: mismatch && !equivalent };
}

export function eligibility(experience: string, school: string, lines: Line[]) {
  const { min, max, exclude, ambiguous } = limits(experience),
    { record, conflict } = history(lines);
  const years = record?.years ?? null;
  const blockers: string[] = [],
    uncertainty: string[] = [];
  const needsDuration = !!min || max !== null || exclude || ambiguous;
  if (ambiguous)
    uncertainty.push(
      "Confirm the role’s experience limits or accepted alternatives.",
    );
  else if (needsDuration) {
    if (years === null)
      uncertainty.push(
        conflict
          ? "Professional durations conflict. Confirm the total."
          : "Professional experience duration is undocumented.",
      );
    else if (exclude && years === 0)
      blockers.push(
        "The post excludes freshers and the candidate reports no professional experience.",
      );
    else if (max !== null && years > max)
      blockers.push(
        "The documented duration exceeds the maximum of " + max + " years.",
      );
    else if (min !== null && years < min) {
      if (record?.lower)
        uncertainty.push(
          "The documented lower bound does not establish the minimum duration.",
        );
      else
        blockers.push(
          "The role requires " +
            min +
            " years. The candidate reports " +
            years +
            " years.",
        );
    } else if (max !== null && record?.lower)
      uncertainty.push("Confirm the actual duration against the maximum.");
  }
  const experienceMet =
    needsDuration && !blockers.length && !uncertainty.length;
  const mandatory = school
    .split(/;|\n|,\s*(?=(?:master|phd|bachelor|optional|preferred))/i)
    .filter((part) => !optional.test(part))
    .join(", ")
    .trim();
  const schoolRequired = !!mandatory;
  const degree = education(mandatory || school, lines);
  if (schoolRequired && !degree.citation) {
    if (degree.blocked)
      blockers.push(
        "The documented qualification conflicts with the stated restriction — " +
          school,
      );
    else
      uncertainty.push(
        "Confirm the qualification or accepted equivalent — " + school,
      );
  }
  return {
    blockers,
    uncertainty,
    schoolRequired,
    educationEvidence: degree.citation,
    needsDuration,
    experienceMet,
    experienceEvidence: record?.row,
    requiredYears: ambiguous ? null : min,
    candidateYears: years,
    candidateExperience:
      years === null
        ? "No confirmed professional duration"
        : (record?.lower ? "At least " : "") +
          years +
          (years === 1 ? " year" : " years") +
          " of reported professional experience",
  };
}
