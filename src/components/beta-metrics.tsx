"use client";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
function safe<T extends { url: string }>(event: T) {
  try {
    const u = new URL(event.url, location.origin);
    if (
      u.origin !== location.origin ||
      ![
        "/",
        "/demo",
        "/auth/register",
        "/auth/login",
        "/today",
        "/opportunity",
        "/resumes",
        "/crm",
        "/profile",
        "/analytics",
      ].includes(u.pathname)
    )
      return null;
    return { ...event, url: u.origin + u.pathname };
  } catch {
    return null;
  }
}
export function BetaMetrics() {
  const allowed = useSyncExternalStore(
    () => () => {},
    () =>
      !navigator.webdriver &&
      navigator.doNotTrack !== "1" &&
      !("globalPrivacyControl" in navigator && navigator.globalPrivacyControl),
    () => false,
  );
  return allowed ? <Metrics /> : null;
}
function Metrics() {
  const path = usePathname();
  const last = useRef("");
  useEffect(() => {
    if (last.current === path) return;
    last.current = path;
    if (path !== "/" && path !== "/auth/register" && path !== "/opportunity")
      return;
    void fetch("/api/visit", {
      method: "POST",
      referrerPolicy: "no-referrer",
      headers: {
        "x-visit":
          path === "/"
            ? "landing_viewed"
            : path === "/opportunity"
              ? "opportunity_started"
              : "signup_started",
      },
    }).catch(() => {});
  }, [path]);
  return (
    <>
      <Analytics beforeSend={safe} debug={false} />
      <SpeedInsights beforeSend={safe} debug={false} />
    </>
  );
}
