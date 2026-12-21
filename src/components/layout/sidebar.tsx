"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState, type ReactNode } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  PanelLeft,
  SunMoon,
  Menu,
  CalendarDays,
  History,
  ChartNoAxesColumn,
  Plus,
  PanelsTopLeft,
  Files,
  UserRound,
  Building2,
  Users,
  Bell,
  Mail,
  Settings,
  MessageSquare,
  ListChecks,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import "./studio.css";
import { LogoutButton } from "@/components/account-form";
function Identity() {
  const [name, setName] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    const update = (event: Event) => {
      abort.abort();
      setName((event as CustomEvent).detail || "");
    };
    window.addEventListener("profile-saved", update);
    fetch("/api/profile?summary=1", { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((value) => {
        if (!abort.signal.aborted) setName(value?.name || "");
      })
      .catch(() => {});
    return () => {
      abort.abort();
      window.removeEventListener("profile-saved", update);
    };
  }, []);
  return (
    <div className="identity">
      <Link title={name || "My account"} href="/account">
        <b aria-hidden>{name.trim()[0]?.toUpperCase() || "V"}</b>
        <div>
          {name || "My account"}
          <small>Account settings</small>
        </div>
      </Link>
      <LogoutButton />
    </div>
  );
}
const groups = [
  ["", [["Home", "/today", CalendarDays]]],
  [
    "Applications",
    [
      ["All applications", "/crm", ListChecks],
      ["Follow-ups", "/crm/follow-ups", Bell],
      ["Companies", "/crm/companies", Building2],
      ["Contacts", "/crm/contacts", Users],
      ["Outreach history", "/history", History],
    ],
  ],
  [
    "My career",
    [
      ["Resumes", "/resumes", Files],
      ["Profile", "/profile", UserRound],
    ],
  ],
  ["", [["Insights", "/analytics", ChartNoAxesColumn]]],
  [
    "Settings",
    [
      ["Account & usage", "/account", Settings],
      ["Gmail", "/settings", Mail],
      ["Feedback", "/feedback", MessageSquare],
    ],
  ],
] as const;
const pages = groups.flatMap(
  ([, items]) => [...items] as readonly (typeof groups)[number][1][number][],
);
const primary = [
  ["Home", "/today", CalendarDays],
  ["Applications", "/crm", PanelsTopLeft],
  ["My career", "/resumes", Files],
  ["Insights", "/analytics", ChartNoAxesColumn],
  ["Settings", "/account", Settings],
] as const;
function Brand({ home = false }: { home?: boolean }) {
  return (
    <Link
      className="brand"
      href={home ? "/today" : "/"}
      title={home ? "Veyrpath Home" : undefined}
    >
      <span aria-hidden="true" />
      Veyrpath
    </Link>
  );
}
function Navigation({
  landing,
  close,
}: {
  landing: boolean;
  close?: () => void;
}) {
  const path = usePathname();
  const current = pages
    .filter(([, url]) => path === url || path.startsWith(url + "/"))
    .at(-1);
  if (landing)
    return (
      <nav className="site-links" onClick={close}>
        <Link href="/#experience">How it works</Link>
        <Link prefetch={false} href="/demo">
          Live demo
        </Link>
        <Link href="/#faq">FAQ</Link>
        {close && <Link href="/auth/login">Sign in</Link>}
      </nav>
    );
  return (
    <nav className="workspace-nav" aria-label="Workspace" onClick={close}>
      <Link
        title="New opportunity"
        className="cta"
        aria-current={path === "/opportunity" ? "page" : undefined}
        href="/opportunity"
      >
        <Plus size={17} />
        New opportunity
      </Link>
      <div>
        {primary.map(([name, url, Icon], i) => {
          const active = groups[i][1].some((item) => item[1] === current?.[1]);
          return (
            <Link
              key={url}
              title={name}
              aria-current={active ? "page" : undefined}
              href={url}
            >
              {active && (
                <motion.span
                  layoutId={close ? "drawer" : "rail"}
                  transition={{ duration: 0.18 }}
                />
              )}
              <Icon size={17} />
              {name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
function Drawer({ landing = false }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="menu-trigger" aria-label="Open navigation">
        <Menu />
      </SheetTrigger>
      <SheetContent side="left" className="overflow-auto p-5">
        <SheetTitle>Veyrpath</SheetTitle>
        <Navigation landing={landing} close={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [compact, toggle] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const theme = (
    <button
      className="theme-key"
      aria-label="Switch color theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <SunMoon size={19} />
    </button>
  );
  const auth = path.startsWith("/auth/");
  const current = pages
    .filter(([, url]) => path === url || path.startsWith(url + "/"))
    .at(-1);
  useEffect(() => {
    const active = document.querySelector<HTMLElement>(
      ".desk .subrail [aria-current]",
    );
    if (active && active.parentElement)
      active.parentElement.scrollLeft = Math.max(0, active.offsetLeft - 20);
    const name = auth
      ? path.split("/").at(-1)?.replaceAll("-", " ")
      : current?.[0];
    const label =
      name ||
      (path === "/demo"
        ? "Interactive demo"
        : path === "/"
          ? "Career workspace"
          : "New opportunity");
    document.title = label[0].toUpperCase() + label.slice(1) + " | Veyrpath";
  }, [path, current, auth]);
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#content">
        Skip to content
      </a>
      {auth ? (
        <div className="vp-auth">
          <header>
            <Brand />
            {theme}
          </header>
          <main id="content">{children}</main>
        </div>
      ) : path === "/" || path === "/demo" ? (
        <div className="public">
          <header className="mast wrap">
            <Brand />
            <Navigation landing />
            <div>
              {theme}
              <Link
                className="signin inline-flex items-center justify-center "
                href="/auth/login"
              >
                Sign in
              </Link>
              <Link className="cta" href="/auth/register">
                Get started
              </Link>
              <Drawer landing />
            </div>
          </header>
          <div id="content" className={path === "/demo" ? "demo-stage" : ""}>
            {children}
          </div>
        </div>
      ) : (
        <div className={compact ? "desk compact" : "desk"}>
          <aside>
            <Brand home />
            <Navigation landing={false} />
            <Identity />
          </aside>
          <div className="min-w-0">
            <header className="desk-head">
              <Drawer />
              <button
                className="fold"
                aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!compact}
                onClick={() => toggle(!compact)}
              >
                <PanelLeft size={18} />
              </button>
              <Link href="/today">Workspace</Link>
              <span>/</span>
              {path.startsWith("/crm/") && current?.[1] === "/crm"
                ? "Application details"
                : (current?.[0] ?? "New opportunity")}
              {theme}
            </header>
            {groups.map(
              ([name, items]) =>
                name &&
                items.some((item) => item[1] === current?.[1]) && (
                  <nav className="subrail" key={name} aria-label={name}>
                    {items.map(([label, url]) => (
                      <Link
                        key={url}
                        aria-current={current?.[1] === url ? "page" : undefined}
                        href={url}
                      >
                        {label}
                      </Link>
                    ))}
                  </nav>
                ),
            )}
            <div
              id="content"
              className="work"
              data-page={path.split("/")[1]}
              key={path}
            >
              {children}
            </div>
          </div>
        </div>
      )}
    </MotionConfig>
  );
}
