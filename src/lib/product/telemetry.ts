import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac, randomUUID } from "node:crypto";
import { after, type NextRequest, type NextResponse } from "next/server";
import { analyticsEnabled } from "@/lib/beta";

type EventName =
  | "landing_viewed"
  | "signup_started"
  | "signup_completed"
  | "email_verified"
  | "login_completed"
  | "onboarding_completed"
  | "profile_completed"
  | "resume_uploaded"
  | "opportunity_started"
  | "job_extraction_completed"
  | "resume_comparison_completed"
  | "match_analysis_completed"
  | "outreach_generated"
  | "gmail_draft_created"
  | "application_tracked"
  | "application_status_changed"
  | "followup_completed"
  | "ai_request_failed"
  | "quota_reached"
  | "feedback_submitted";
type Signal = { event: EventName; once?: boolean };
const pending = new AsyncLocalStorage<Signal[]>();
export function signal(event: EventName, once = false) {
  pending.getStore()?.push({ event, once });
}
export const visitorCookie = "__Host-vp_visit";
function opaque(input: string) {
  return createHmac("sha256", process.env.VEYRPATH_ANALYTICS_SECRET!)
    .update(input)
    .digest("hex");
}
export function measurable(req: NextRequest) {
  return (
    analyticsEnabled() &&
    !!process.env.POSTHOG_PROJECT_TOKEN &&
    (process.env.VEYRPATH_ANALYTICS_SECRET?.length ?? 0) >= 32 &&
    req.headers.get("dnt") !== "1" &&
    req.headers.get("sec-gpc") !== "1"
  );
}
function visitor(req: NextRequest) {
  const [id, signature] =
    req.cookies.get(visitorCookie)?.value.split(".") ?? [];
  return id &&
    /^[0-9a-f-]{36}$/.test(id) &&
    signature === opaque("visitor" + id)
    ? id
    : undefined;
}
export function forget(response: NextResponse) {
  response.cookies.set(visitorCookie, "", {
    httpOnly: true,
    secure: true,
    path: "/",
    sameSite: "lax",
    maxAge: 0,
  });
  return response;
}
export function visit(
  req: NextRequest,
  response: NextResponse,
  event: "landing_viewed" | "signup_started",
) {
  if (!measurable(req)) return;
  const id = visitor(req) ?? randomUUID();
  response.cookies.set(visitorCookie, id + "." + opaque("visitor" + id), {
    httpOnly: true,
    secure: true,
    path: "/",
    sameSite: "lax",
    maxAge: 1800,
  });
  publish(req, undefined, [{ event, once: true }], id);
}
function publish(
  req: NextRequest,
  userId: string | undefined,
  events: Signal[],
  anon?: string,
) {
  if (!events.length || !measurable(req)) return;
  try {
    const distinctId = userId ? opaque("user" + userId) : anon!;
    const token = process.env.POSTHOG_PROJECT_TOKEN!;
    const host =
      process.env.POSTHOG_REGION === "eu"
        ? "https://eu.i.posthog.com"
        : "https://us.i.posthog.com";
    const messages = events.map(({ event, once }) => {
      const hex = opaque(event + distinctId);
      const uuid = once
        ? [
            hex.slice(0, 8),
            hex.slice(8, 12),
            "4" + hex.slice(13, 16),
            "8" + hex.slice(17, 20),
            hex.slice(20, 32),
          ].join("-")
        : randomUUID();
      return {
        event,
        distinctId,
        uuid,
        properties: {
          environment: "production",
          $geoip_disable: true,
          $process_person_profile: !!userId,
        },
      };
    });
    after(async () => {
      try {
        const { PostHog } = await import("posthog-node");
        const client = new PostHog(token, {
          host,
          flushAt: 20,
          flushInterval: 0,
          fetchRetryCount: 0,
          requestTimeout: 2000,
          disableGeoip: true,
        });
        if (userId && anon)
          client.capture({
            distinctId,
            event: "$identify",
            properties: { $anon_distinct_id: anon, $geoip_disable: true },
          });
        for (const message of messages) client.capture(message);
        await client.shutdown(2500);
      } catch {
        /* Analytics is best effort. No request, payload or provider errors are logged. */
      }
    });
  } catch {
    /* No request context, no telemetry. */
  }
}
export function accountEvent(
  req: NextRequest,
  userId: string,
  event: "signup_completed" | "email_verified" | "login_completed",
) {
  if (!measurable(req)) return;
  publish(
    req,
    userId,
    [{ event, once: event !== "login_completed" }],
    event === "email_verified" ? undefined : visitor(req),
  );
}
export async function collect(
  req: NextRequest,
  userId: string,
  run: () => Promise<Response>,
) {
  if (!measurable(req)) return run();
  const batch: Signal[] = [];
  const result = await pending.run(batch, run);
  if (result.ok) publish(req, userId, batch);
  else if (
    req.nextUrl.pathname === "/api/extract" ||
    req.nextUrl.pathname === "/api/generate"
  ) {
    if (result.status === 429)
      publish(req, userId, [{ event: "quota_reached" }]);
    if ([502, 504].includes(result.status))
      publish(req, userId, [{ event: "ai_request_failed" }]);
  }
  return result;
}
