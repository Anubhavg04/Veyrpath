"use client";
import { formatDateTime } from "@/components/workspace-format";

import Loading from "../loading";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  useWorkspaceData,
  workspaceMutation,
} from "@/components/workspace-data";

type Action = {
  kind: string;
  id: string;
  title: string;
  reason: string;
  href: string;
  date?: string;
};

const steps = [
  [
    "Create your profile",
    "/profile",
    "Add the skills and experience you want to highlight.",
  ],
  [
    "Upload your resume",
    "/resumes",
    "Save different versions for different roles.",
  ],

  [
    "Analyze your first opportunity",
    "/opportunity",
    "Bring a job post and compare your options.",
  ],
];
function listen(callback: () => void) {
  window.addEventListener("setup-change", callback);
  return () => window.removeEventListener("setup-change", callback);
}
function Setup({ done }: { done: boolean[] }) {
  const next = done.indexOf(false);
  const hidden = useSyncExternalStore(
    listen,
    () => localStorage.getItem("veyrpath-setup") === "hidden",
    () => true,
  );
  function toggle() {
    localStorage.setItem("veyrpath-setup", hidden ? "open" : "hidden");
    window.dispatchEvent(new Event("setup-change"));
  }
  if (next < 0)
    return (
      <details>
        <summary>Replay setup guide</summary>
        {steps.map(([label, url, text]) => (
          <p key={url}>
            <Link className="underline" href={url}>
              {label}
            </Link>{" "}
            · {text}
          </p>
        ))}
      </details>
    );
  return hidden ? (
    <Button variant="outline" onClick={toggle}>
      Show setup guide
    </Button>
  ) : (
    <section className="guide">
      <div className="flex items-center justify-between">
        <h2>Getting started · {done.filter(Boolean).length} of 3</h2>
        <Button variant="ghost" onClick={toggle}>
          Skip for now
        </Button>
      </div>
      <progress
        max="3"
        value={done.filter(Boolean).length}
        aria-label="Setup"
      />
      <h2 className="text-xl font-semibold">{steps[next][0]}</h2>
      <p>{steps[next][2]}</p>
      <div className="flex gap-4 items-center">
        <Link className="cta" href={steps[next][1]}>
          {["Build profile", "Add resume", "Paste job post"][next]} →
        </Link>
        <Link href="/demo">Try the fictional demo ↗</Link>
      </div>
    </section>
  );
}

export default function TodayPage() {
  const { data, error, loading, refresh } = useWorkspaceData<{
    actions: Action[];
    setup: boolean[];
    tracked: number;
    submitted: number;
    interviewsRecorded: number;
    name?: string;
  }>(
    `/api/today?start=${new Date().setHours(0, 0, 0, 0)}&end=${new Date().setHours(24, 0, 0, 0)}`,
    true,
  );
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const firstName = data?.name?.trim().split(/\s+/)[0];
  if (loading && !data)
    return (
      <div className="home-pending">
        <Loading label="Loading your workspace…" />
      </div>
    );
  async function resolve(action: Action, complete: boolean) {
    setBusy(action.kind + action.id);
    try {
      await workspaceMutation("/api/today", "POST", {
        kind: action.kind,
        id: action.id,
        complete,
      });
      setNotice(complete ? "Suggestion marked done." : "Suggestion dismissed.");
      refresh();
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not update the suggestion.",
      );
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="today space-y-4">
      {data && (
        <>
          <div className="desk-welcome">
            <div>
              <time>
                {new Date().toLocaleDateString("en-GB", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </time>
              <h1>
                Welcome
                {firstName && (
                  <>
                    , <em title={firstName}>{firstName}</em>
                  </>
                )}
              </h1>
              <p>
                Compare your resumes, plan outreach and track each application.
              </p>
              <Link className="cta" href="/opportunity">
                New opportunity ↗
              </Link>
            </div>
            <div className="welcome-flight" aria-hidden="true" />
          </div>
          <dl className="strip">
            {[
              ["Tracked", data.tracked],
              ["Submitted", data.submitted],
              ["Interviews", data.interviewsRecorded],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <Setup done={data.setup} />
        </>
      )}
      <h2 className="text-xl font-semibold">Your next actions</h2>
      <p className="text-sm">
        Marking a suggestion done only clears it from Home.
      </p>
      {notice && <p role="status">{notice}</p>}

      {error && (
        <p role="alert">
          {error}{" "}
          <Button variant="outline" onClick={refresh}>
            Retry
          </Button>
        </p>
      )}
      {data?.actions.length === 0 && (
        <p className="rounded border p-4">
          No suggested actions.{" "}
          <Link className="underline" href="/opportunity">
            Review a job post
          </Link>{" "}
          or browse your{" "}
          <Link className="underline" href="/crm">
            applications
          </Link>
          .
        </p>
      )}
      {data?.actions.map((action) => (
        <article className="action-row" key={action.kind + action.id}>
          <small>{action.kind.replace("-", " ")}</small>
          <h2 className="font-semibold">{action.title}</h2>
          <p>{action.reason}</p>
          {action.date && (
            <time
              dateTime={action.date}
              className="block text-sm text-muted-foreground"
            >
              {formatDateTime(action.date)}
            </time>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Link className="underline" href={action.href}>
              {["draft", "decision", "high-fit"].includes(action.kind)
                ? "Review opportunity"
                : "Open application"}
            </Link>
            <Button
              size="sm"
              variant="outline"
              disabled={!!busy || loading}
              onClick={() => void resolve(action, true)}
            >
              Mark suggestion done
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!!busy || loading}
              onClick={() => void resolve(action, false)}
            >
              Dismiss
            </Button>
          </div>
        </article>
      ))}
    </section>
  );
}
