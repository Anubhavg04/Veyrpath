"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useWorkspaceData } from "@/components/workspace-data";

import Loading from "../loading";
type Counts = {
  tracked: number;
  submitted: number;
  sent: number;
  replies: number;
  interviewed: number;
  offered: number;
  submittedInterview: number;
  sentReplies: number;
};
type Row = Counts & { group: string | null; label: string | null };
type Analytics = {
  summary: Counts;
  status: Row[];
  timeline: Row[];
  versions: Row[];
  sources: Row[];
  outreach: Row[];
  drafts: number;
  followUps: { status: string; count: number }[];
};

function rate(n: number, d: number) {
  return d >= 5
    ? `${Math.round((n / d) * 100)}% (${n}/${d})`
    : d
      ? `${n}/${d} · small sample`
      : "No records";
}

function Metrics({
  title,
  rows,
  kind,
}: {
  title: string;
  rows: Row[];
  kind?: "outreach" | "resume";
}) {
  return (
    <section className="breakdown space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {!rows.length ? (
        <p>No records in this period.</p>
      ) : kind === "outreach" ? (
        rows.map((row, i) => (
          <p key={i}>
            {[row.group, row.label]
              .filter(Boolean)
              .join(" · ")
              .replaceAll("_", " ") || "Unspecified"}{" "}
            — {rate(row.sentReplies, row.sent)} replies
          </p>
        ))
      ) : (
        <div className="bars">
          {rows.slice(0, 6).map((row, i) => (
            <div key={i}>
              <span>
                {(kind === "resume" ? row.label : row.group)?.replaceAll(
                  "_",
                  " ",
                ) || "Unknown"}
              </span>
              <div>
                <i
                  style={{
                    width:
                      (100 * row.tracked) /
                        Math.max(1, ...rows.map((r) => r.tracked)) +
                      "%",
                  }}
                />
                <b
                  style={{
                    width:
                      (100 * row.submitted) /
                        Math.max(1, ...rows.map((r) => r.tracked)) +
                      "%",
                  }}
                />
              </div>
              <span>
                {row.submitted} of {row.tracked} submitted
              </span>
            </div>
          ))}
        </div>
      )}
      <details>
        <summary>All counts and conversion rates</summary>
        {!rows.length ? (
          <p className="text-muted-foreground">No records for this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className="p-2">
                    Group
                  </th>
                  <th scope="col" className="p-2">
                    Tracked
                  </th>
                  <th scope="col" className="p-2">
                    Submitted
                  </th>
                  <th scope="col" className="p-2">
                    Sent outreach
                  </th>
                  <th scope="col" className="p-2">
                    Interviews
                  </th>
                  <th scope="col" className="p-2">
                    {kind === "outreach"
                      ? "Reply rate"
                      : "Interview conversion"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index} className="border-t">
                    <th scope="row" className="p-2 font-medium">
                      {(kind === "outreach"
                        ? [row.group, row.label].filter(Boolean).join(" / ")
                        : kind === "resume"
                          ? row.label
                          : row.group
                      )?.replaceAll("_", " ") || "Not recorded"}
                    </th>
                    {[
                      row.tracked,
                      row.submitted,
                      row.sent,
                      row.interviewed,
                    ].map((value, column) => (
                      <td key={column} className="p-2">
                        {value}
                      </td>
                    ))}
                    <td className="p-2">
                      {kind === "outreach"
                        ? rate(row.sentReplies, row.sent)
                        : rate(row.submittedInterview, row.submitted)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </section>
  );
}

export default function AnalyticsPage() {
  const [days, setDays] = useState("90");
  const [source, setSource] = useState("");
  const params = new URLSearchParams({ days, ...(source ? { source } : {}) });
  const { data, error, loading, refresh } = useWorkspaceData<Analytics>(
    "/api/analytics?" + params,
  );
  return (
    <main className="mx-auto max-w-6xl space-y-6 pb-10">
      <h1 className="text-3xl font-bold">Insights</h1>
      <p className="text-muted-foreground">
        Results describe applications tracked in the selected UTC period.
        Conversion uses confirmed submissions. Reply rate uses confirmed sends.
        Drafts count as neither.
      </p>
      <div className="flex flex-wrap gap-4">
        <label>
          Period{" "}
          <select
            className="m-2 rounded border bg-background p-2"
            value={days}
            onChange={(event) => setDays(event.target.value)}
          >
            {["30", "90", "180", "365"].map((day) => (
              <option key={day} value={day}>
                Last {day} days
              </option>
            ))}
          </select>
        </label>
        <label>
          Source{" "}
          <select
            className="m-2 rounded border bg-background p-2"
            value={source}
            onChange={(event) => setSource(event.target.value)}
          >
            <option value="">All sources</option>
            {[
              "LINKEDIN",
              "COMPANY_SITE",
              "JOB_BOARD",
              "REFERRAL",
              "DIRECT",
              "OTHER",
            ].map((item) => (
              <option key={item} value={item}>
                {item.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loading && <Loading label="Loading insights…" />}
      {error && (
        <p role="alert">
          {error}{" "}
          <Button onClick={refresh} variant="outline">
            Retry
          </Button>
        </p>
      )}
      {data && (
        <>
          {data.summary.tracked === 0 && (
            <p className="rounded border p-3">
              No tracked applications in this period. Metrics will appear as you
              confirm outcomes.
            </p>
          )}
          <dl className="strip">
            {[
              ["Tracked", data.summary.tracked],
              ["Submitted", data.summary.submitted],
              ["Interviews", data.summary.interviewed],
              ["Offers", data.summary.offered],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="insight-grid">
            <section>
              <h2>Application funnel</h2>
              {(
                [
                  ["Tracked", data.summary.tracked],
                  ["Submitted", data.summary.submitted],
                  [
                    "Interview after submission",
                    data.summary.submittedInterview,
                  ],
                ] as const
              ).map(([k, n]) => (
                <div key={k}>
                  {k}
                  <strong className="float-right">{n}</strong>
                  <meter
                    aria-label={k}
                    max={data.summary.tracked || 1}
                    value={n}
                  />
                </div>
              ))}
              <p>
                Submitted to interview ·{" "}
                {rate(data.summary.submittedInterview, data.summary.submitted)}
              </p>
            </section>
            <section>
              <h2>Activity by tracking week</h2>
              <p>Weeks with activity · Monday UTC</p>
              <div className="weeks">
                {data.timeline.map((row) => (
                  <div key={row.group}>
                    <strong>{row.tracked}</strong>
                    <i
                      style={{
                        height:
                          (85 * row.tracked) /
                          Math.max(1, ...data.timeline.map((r) => r.tracked)),
                      }}
                    />
                    <small>{row.group?.slice(5)}</small>
                  </div>
                ))}
              </div>
              <details>
                <summary>Weekly breakdown</summary>
                {data.timeline.map((row) => (
                  <p key={row.group}>
                    {row.group} · {row.submitted} of {row.tracked} submitted
                  </p>
                ))}
              </details>
            </section>
            <Metrics
              title="Resume version performance"
              rows={data.versions}
              kind="resume"
            />
            <Metrics
              title="Application source performance"
              rows={data.sources}
            />
            <section>
              <h2>Outreach & follow-ups</h2>
              <p>
                {data.drafts} drafted · {data.summary.sent} sent ·{" "}
                {data.summary.replies} recorded replies
              </p>
              <p>
                Reply after send ·{" "}
                {rate(data.summary.sentReplies, data.summary.sent)}
              </p>
              <p>
                Follow-ups completed ·{" "}
                {rate(
                  data.followUps.find((r) => r.status === "COMPLETED")?.count ??
                    0,
                  data.followUps
                    .filter((r) => r.status !== "CANCELLED")
                    .reduce((n, r) => n + r.count, 0),
                )}
              </p>
              <details>
                <summary>Application statuses</summary>
                {data.status.map((r) => (
                  <p key={r.group}>
                    {r.group?.replaceAll("_", " ")} · {r.tracked}
                  </p>
                ))}
              </details>
            </section>
            <Metrics
              title="Reply rate by channel & recipient"
              rows={data.outreach}
              kind="outreach"
            />
          </div>
        </>
      )}
    </main>
  );
}
