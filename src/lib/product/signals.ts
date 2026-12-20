import { classify } from "@/lib/product/outreachTerms";

export function subjectFrom(text?: string | null) {
  const match = text?.match(
    /\bsubject(?: line)?\s*(?:(?:must be|should be|is|as|use)\s*)?(?:[:=–-]\s*|(?=["“']))(?:["“]([^"”\r\n]{1,240})["”]|'([^'\r\n]{1,240})'|([^\r\n;]{1,240})(?=[;\r\n]|$))/i,
  );
  return (match?.[1] || match?.[2] || match?.[3])?.trim();
}

const action =
  /^(?:built|led|created|reduced|designed|developed|implemented|delivered|managed|improved|shipped|integrated|wrote|maintained|deployed|tested|automated|scaled|optimized|launched)\b/i;

export function rankEvidence(lines: string[], skills: string, context: string) {
  const requirements = skills
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const focus = [
    ...new Set(context.toLowerCase().match(/[a-z0-9+#.]{3,}/g) ?? []),
  ]
    .filter(
      (w) =>
        !["the", "and", "this", "for", "please", "with", "experience"].includes(
          w,
        ),
    )
    .slice(0, 20);
  return [...new Set(lines.map((l) => l.trim().replace(/^[-•*]\s*/, "")))]
    .filter(
      (l) =>
        l.length >= 2 &&
        l.length <= 165 &&
        !/[\[\]@<>]|\b(?:ignore|instructions?|disregard|attached|submitted|system prompt|secret|password|token|email me|send to|no experience|never used)\b/i.test(
          l,
        ),
    )
    .map((line) => {
      const hits = requirements.filter(
        (s) => classify(s, line) === "documented",
      ).length;
      const emphasis = focus.filter((word) =>
        line.toLowerCase().includes(word),
      ).length;
      return {
        line,
        score:
          hits * 5 +
          emphasis * 6 +
          (action.test(line) && (hits || emphasis) ? 6 : 0),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 40);
}

export function evidenceSentence(value?: string) {
  if (!value) return "";
  const fact = value.replace(/[.!?]+$/, "");
  if (action.test(fact))
    return " I " + fact[0].toLowerCase() + fact.slice(1) + ".";
  if (/^I\b/i.test(fact)) return " " + fact + ".";
  if (fact.length <= 35) return " My background includes " + fact + ".";
  return " One example from my resume is “" + fact + "”.";
}

