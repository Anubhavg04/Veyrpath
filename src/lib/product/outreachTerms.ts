// Compare complete terms in a single evidence line. Alternatives earn one unit.
const synonyms = [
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
    "rest api development",
    "restful api development",
    "rest apis",
    "restful apis",
    "rest api",
    "restful api",
  ],
  [
    "ci/cd pipelines",
    "ci/cd pipeline",
    "ci/cd",
    "continuous integration and continuous delivery",
  ],
  ["rbac", "role based access control"],
  ["api integrations", "api integration", "integrated apis"],
];
function clean(value: string) {
  return value
    .toLowerCase()
    .replace(/[-\s]+/g, " ")
    .trim();
}
function mentions(line: string, term: string) {
  const escaped = term.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
  return (
    !!term &&
    new RegExp("(?:^|[^a-z0-9+#])" + escaped + "(?![a-z0-9+#])").test(line)
  );
}
export function classify(skill: string, text: string) {
  let related = false;
  for (const raw of clean(skill).split(
    /\s+or\s+|\s+\/\s+|(?<=postgresql)\/(?=mongo)/,
  )) {
    const terms = synonyms.find((group) => group.includes(raw)) ?? [raw];
    for (const row of text.split(/[\r\n;]+/)) {
      const line = clean(row);
      if (
        /\b(?:no|without|lack(?:ing|s)?|never|not familiar|learning)\b/.test(
          line,
        )
      )
        continue;
      if (terms.some((term) => mentions(line, term))) return "documented";
      if (
        raw === "aws fundamentals" &&
        /\b(?:aws|amazon web services)\b/.test(line) &&
        /\b(ec2|s3|lambda|iam|rds)\b/.test(line)
      )
        return "documented";
      if (
        (raw === "authorization" &&
          /\b(rbac|role based access control)\b/.test(line)) ||
        (raw === "aws fundamentals" && /\b(aws|s3|ec2)\b/.test(line)) ||
        (terms.includes("ci/cd") &&
          /\b(github actions|jenkins)\b/.test(line)) ||
        (terms.includes("api integration") &&
          /\brest(?:ful)? apis?\b/.test(line))
      )
        related = true;
    }
  }
  return related ? "related" : "absent";
}

