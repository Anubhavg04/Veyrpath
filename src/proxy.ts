import { NextRequest, NextResponse } from "next/server";
import { requestSession } from "@/lib/security/auth";

export async function proxy(request: NextRequest) {
  try {
    if (await requestSession(request)) {
      const response = NextResponse.next();
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  } catch {
    return new NextResponse("Service unavailable.", { status: 503 });
  }
  return NextResponse.redirect(new URL("/auth/login", request.url));
}

export const config = {
  matcher: ["/opportunity/:path*", "/crm/:path*", "/resumes/:path*", "/history/:path*", "/profile/:path*", "/settings/:path*", "/account/:path*", "/today/:path*", "/analytics/:path*", "/feedback/:path*"],
};
