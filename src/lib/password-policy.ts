export const requirements = [
  [
    "8–128 characters",
    (v: string) => Array.from(v).length >= 8 && Array.from(v).length <= 128,
  ],
  ["Uppercase letter", (v: string) => /\p{Lu}/u.test(v)],
  ["Lowercase letter", (v: string) => /\p{Ll}/u.test(v)],
  ["Number", (v: string) => /\p{Nd}/u.test(v)],
  ["Symbol like @ or !", (v: string) => /[\p{P}\p{S}]/u.test(v)],
] as const;
export function validPassword(v: string) {
  return requirements.every(([, test]) => test(v)) && !/[\p{Cs}\r\n]/u.test(v);
}
export function strength(v: string) {
  if (!v) return 0;
  if (
    !validPassword(v) ||
    new Set(v.toLowerCase()).size < 6 ||
    /(.)\1{3}|(.{3,})\2|password|qwerty|12345|abcdef/i.test(v)
  )
    return 1;
  const n = Array.from(v).length;
  return n < 12 ? 2 : n < 15 || new Set(v).size < 10 ? 3 : 4;
}
