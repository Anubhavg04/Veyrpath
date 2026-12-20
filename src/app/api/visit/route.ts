import { NextResponse, type NextRequest } from "next/server";
import {
  allowedOrigin,
  consumeLimit,
  sessionCookie,
  requestSession,
} from "@/lib/security/auth";
import { measurable, visit, collect, signal } from "@/lib/product/telemetry";
export async function POST(req: NextRequest) {
  const response = new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "private, no-store" },
  });
  try {
    const event = req.headers.get("x-visit");
    if (!measurable(req) || !allowedOrigin(req)) return response;
    if (event === "opportunity_started") {
      const session = await requestSession(req);
      if (session && (await consumeLimit("visit:" + session.userId, 15, 60000)))
        return await collect(req, session.userId, async () => {
          signal("opportunity_started");
          return response;
        });
      return response;
    }
    if (
      req.cookies.has(sessionCookie) ||
      !["landing_viewed", "signup_started"].includes(event ?? "")
    )
      return response;
    if (await consumeLimit("public:visit", 300, 60000))
      visit(
        req,
        response,
        event === "signup_started" ? event : "landing_viewed",
      );
  } catch {
    /* optional measurement */
  }
  return response;
}
