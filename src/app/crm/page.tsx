"use client";
import { formatDate, formatDateTime } from "@/components/workspace-format";
import { useState } from "react";
import Link from "next/link";
import { usePaged, PageControls } from "@/components/paged-records";
import { workspaceMutation } from "@/components/workspace-data";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
} from "@/components/ui/sheet";
import Loading from "../loading";
type Status =
  | "NEW"
  | "SHORTLISTED"
  | "CONTACTED"
  | "APPLIED"
  | "REPLIED"
  | "INTERVIEW"
  | "OFFER"
  | "REJECTED"
  | "WITHDRAWN"
  | "NO_RESPONSE";

type Application = {
  id: string;
  jobTitle: string;
  jobUrl?: string | null;
  jobDescription?: string | null;

  location?: string | null;
  workMode?: string | null;
  experienceRequirement?: string | null;

  requiredSkills?: string | null;
  preferredSkills?: string | null;

  status: Status;
  matchScore?: number | null;
  priority?: number;

  outreachSentAt?: string | null;
  appliedAt?: string | null;
  repliedAt?: string | null;
  interviewAt?: string | null;
  offerAt?: string | null;

  notes?: string | null;

  createdAt: string;
  updatedAt: string;

  company?: {
    id: string;
    name: string;
    website?: string | null;
    industry?: string | null;
    location?: string | null;
  } | null;

  contact?: {
    id: string;
    name: string;
    designation?: string | null;
    email?: string | null;
    linkedinUrl?: string | null;
  } | null;

  resume?: {
    id: string;
    name: string;
  } | null;
};

const statusConfig: Record<
  Status,
  {
    label: string;
    className: string;
  }
> = {
  NEW: {
    label: "New",
    className: "bg-slate-100 text-slate-700",
  },

  SHORTLISTED: {
    label: "Shortlisted",
    className: "bg-blue-100 text-blue-700",
  },

  CONTACTED: {
    label: "Contacted",
    className: "bg-purple-100 text-purple-700",
  },

  APPLIED: {
    label: "Applied",
    className: "bg-indigo-100 text-indigo-700",
  },

  REPLIED: {
    label: "Replied",
    className: "bg-cyan-100 text-cyan-700",
  },

  INTERVIEW: {
    label: "Interview",
    className: "bg-amber-100 text-amber-700",
  },

  OFFER: {
    label: "Offer",
    className: "bg-green-100 text-green-700",
  },

  REJECTED: {
    label: "Rejected",
    className: "bg-red-100 text-red-700",
  },

  WITHDRAWN: {
    label: "Withdrawn",
    className: "bg-gray-100 text-gray-700",
  },

  NO_RESPONSE: {
    label: "No response",
    className: "bg-orange-100 text-orange-700",
  },
};

export default function Applications() {
  const [q, search] = useState("");
  const [status, filter] = useState("ALL");
  const [busy, setBusy] = useState("");
  const [message, notify] = useState("");
  const [sort, order] = useState("priority");
  const data = usePaged<Application>("/api/crm", "applications", {
    q,
    status,
    sort,
  });
  async function change(row: Application, value: string) {
    if (
      ["APPLIED", "REPLIED", "INTERVIEW", "OFFER"].includes(value) &&
      !confirm("Confirm this outcome? It will be recorded in Insights.")
    )
      return;
    setBusy(row.id);
    try {
      await workspaceMutation("/api/crm/" + row.id, "PATCH", { status: value });
      notify(row.jobTitle + " updated.");
      data.refresh();
    } catch {
      notify("Status update failed. Try again.");
    } finally {
      setBusy("");
    }
  }
  return (
    <main>
      <div className="flex justify-between items-center gap-3">
        <h1>Applications</h1>
        <Link className="cta" href="/opportunity">
          New opportunity ↗
        </Link>
      </div>
      <p className="text-muted-foreground text-sm">
        Saving a job keeps it here. Confirm submissions and replies inside each
        application.
      </p>
      <div className="filters">
        <input
          type="search"
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder="Search by role or company"
          aria-label="Search applications"
        />
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="ALL">All statuses</option>
          {options}
        </select>
        <select
          aria-label="Sort applications"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="priority">Priority first</option>
          <option value="updated">Recently updated</option>
          <option value="saved">Newest saved</option>
          <option value="score">Highest match</option>
        </select>
      </div>
      {message && <p role="status">{message}</p>}
      {data.loading ? (
        <Loading />
      ) : !data.error && !data.rows.length ? (
        <p>
          {q || status !== "ALL"
            ? "No matches. Try changing your filters."
            : "Track your first job to plan your next action."}
        </p>
      ) : null}
      {!!data.rows.length && (
        <table className="jobs">
          <thead>
            <tr>
              {[
                "Role",
                "Company",
                "Match",
                "Status",
                "Updated",
                "Next action",
              ].map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => {
              const href = "/crm/" + row.id;
              const events = [
                ["Saved", row.createdAt],
                ["Applied", row.appliedAt],
                ["Outreach sent", row.outreachSentAt],
                ["Reply received", row.repliedAt],
                ["Interview", row.interviewAt],
                ["Offer", row.offerAt],
              ]
                .filter((pair): pair is string[] => !!pair[1])
                .sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]));
              return (
                <tr className="entry" key={row.id}>
                  <th scope="row">
                    <Link href={href}>{row.jobTitle}</Link>
                    <small>{row.location}</small>
                  </th>
                  <td>{row.company?.name || "Company unknown"}</td>
                  <td>
                    <span>
                      {row.matchScore == null
                        ? "Unscored"
                        : row.matchScore + "/100"}
                    </span>
                  </td>
                  <td>
                    <select
                      value={row.status}
                      disabled={!!busy}
                      aria-label={"Status for " + row.jobTitle}
                      onChange={(e) => void change(row, e.target.value)}
                    >
                      {options}
                    </select>
                  </td>
                  <td>
                    <time dateTime={row.updatedAt}>
                      {formatDate(row.updatedAt)}
                    </time>
                  </td>
                  <td>
                    <Sheet>
                      <SheetTrigger
                        aria-label={next[row.status] + " · " + row.jobTitle}
                      >
                        {next[row.status]} ↗
                      </SheetTrigger>
                      <SheetContent className="peek overflow-auto p-6 sm:max-w-md">
                        <small>
                          {row.company?.name} · {statusConfig[row.status].label}
                        </small>
                        <SheetTitle>{row.jobTitle}</SheetTitle>
                        {row.contact && (
                          <Link
                            className="underline"
                            href={"/crm/contacts/" + row.contact.id}
                          >
                            {row.contact.name}
                          </Link>
                        )}
                        {row.resume && <p>Resume · {row.resume.name}</p>}
                        <h3>Recorded progress</h3>
                        <ol>
                          {events.map(([label, date]) => (
                            <li key={label}>
                              {label}
                              <small>{formatDateTime(date)}</small>
                            </li>
                          ))}
                        </ol>
                        <Link className="cta" href={href}>
                          Open application
                        </Link>
                        <Link className="underline" href={href + "#schedule"}>
                          Schedule follow-up
                        </Link>
                      </SheetContent>
                    </Sheet>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <PageControls data={data} />
    </main>
  );
}
const next: Record<Status, string> = {
  NEW: "Review",
  SHORTLISTED: "Plan outreach",
  APPLIED: "Check in",
  CONTACTED: "Follow up",
  REPLIED: "Review reply",
  INTERVIEW: "Prepare",
  OFFER: "Review offer",
  NO_RESPONSE: "Check in",
  REJECTED: "View history",
  WITHDRAWN: "View history",
};
const options = Object.entries(statusConfig).map(([key, value]) => (
  <option key={key} value={key}>
    {value.label}
  </option>
));
