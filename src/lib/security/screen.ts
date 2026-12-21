import { createHash } from "node:crypto";

// Only a five-character prefix leaves the server. Never send an incremental lookup.
export async function screen(password: string) {
  if (
    /^(?:p[a@]ssw[o0]rd|qwerty|welcome|letmein|admin|veyrpath|abc123|iloveyou)[\d\W_]*$/i.test(
      password,
    )
  )
    return "blocked";
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  let origin = "https://api.pwnedpasswords.com";
  if (process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS === "1") {
    const fixture = process.env.JOBPILOT_PASSWORD_FIXTURE_ORIGIN;
    if (
      process.env.NODE_ENV === "production" ||
      process.env.VEYRPATH_AUTOMATED_TEST !== "1" ||
      !fixture ||
      !/^http:\/\/127\.0\.0\.1:\d+$/.test(fixture)
    )
      return "unavailable";
    origin = fixture;
  }
  try {
    const response = await fetch(origin + "/range/" + hash.slice(0, 5), {
      headers: {
        "Add-Padding": "true",
        "User-Agent": "Veyrpath-password-check",
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (response.status !== 200) return "unavailable";
    const lines = (await response.text()).trim().split(/\r?\n/);
    if (
      lines.length < 800 ||
      !lines.every((line) => /^[A-F0-9]{35}:\d+$/i.test(line))
    )
      return "unavailable";
    return lines.some(
      (line) =>
        line.slice(0, 35).toUpperCase() === hash.slice(5) &&
        Number(line.slice(36)) > 0,
    )
      ? "blocked"
      : "ok";
  } catch {
    return "unavailable";
  }
}
