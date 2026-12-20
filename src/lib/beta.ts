export function releaseEnvironment() {
  if (
    process.env.NODE_ENV === "test" ||
    process.env.VEYRPATH_AUTOMATED_TEST === "1" ||
    process.env.JOBPILOT_AI_FIXTURE_ORIGIN ||
    process.env.JOBPILOT_GMAIL_FIXTURE_ORIGIN
  )
    return "test";
  if (
    process.env.VERCEL_ENV === "production" &&
    process.env.NODE_ENV === "production"
  )
    return "production";
  return process.env.VERCEL_ENV === "preview" ? "preview" : "development";
}
export function analyticsEnabled() {
  return (
    releaseEnvironment() === "production" &&
    process.env.VEYRPATH_ANALYTICS === "1"
  );
}
export function aiEnabled() {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.JOBPILOT_AI_FIXTURE_ORIGIN
  )
    return true;
  return (
    process.env.VEYRPATH_AI_ENABLED === "1" &&
    process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS !== "1" &&
    !!(process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY)
  );
}
export function gmailEnabled() {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.JOBPILOT_GMAIL_FIXTURE_ORIGIN
  )
    return true;
  return (
    process.env.VEYRPATH_GMAIL_ENABLED === "1" &&
    process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS !== "1"
  );
}
