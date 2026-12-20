"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { useWorkspaceData, workspaceMutation } from "@/components/workspace-data";

const dates = {
  appliedAt: "Application submitted", outreachSentAt: "Outreach sent", repliedAt: "Recruiter response received",
  interviewAt: "Interview confirmed", offerAt: "Offer confirmed", interviewScheduledAt: "Upcoming interview scheduled",
} as const;
const choices = {
  source: ["LINKEDIN","COMPANY_SITE","JOB_BOARD","REFERRAL","DIRECT","OTHER"],
  outreachChannel: ["EMAIL","LINKEDIN_CONNECTION","LINKEDIN_DM","OTHER"],
  recipientType: ["RECRUITER","FOUNDER","HIRING_MANAGER","EMPLOYEE_REFERRAL"],
} as const;
type Item = Record<keyof typeof dates | keyof typeof choices | "resumeVersionName", string | null>;

function localTime(value:string|null) {
  if(!value)return "";
  const date=new Date(value);
  return new Date(date.getTime()-60000*date.getTimezoneOffset()).toISOString().slice(0,16);
}
import Loading from "@/app/loading";
export function ApplicationOutcomes({ id }: { id: string }) {
  const url = "/api/crm/" + id + "/outcomes";
  const { data, loading, error, refresh } = useWorkspaceData<{ item: Item }>(url);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const payload = Object.fromEntries(Object.entries(values).map(([key, value]) =>
      [key, value ? key in dates ? localTime(data?.item[key as keyof Item]??null)===value ? data?.item[key as keyof Item] : new Date(String(value)).toISOString() : value : null]));
    setBusy(true);
    try { await workspaceMutation(url, "PATCH", payload); setStatus("Outcomes saved."); refresh(); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Unable to save outcomes."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-3 rounded-lg border p-4">
    <h2 className="font-semibold">Confirmed outcomes</h2>
    <p className="text-sm text-muted-foreground">Only record confirmed events. Dates use your local time.</p>
    {status && <p role="status">{status}</p>}
    {loading && <Loading label="Loading outcomes…"/>}
    {error && <p role="alert">{error} <Button variant="outline" onClick={refresh}>Retry</Button></p>}
    {data && <form onSubmit={submit} className="space-y-3">
      <p>Resume used: {data.item.resumeVersionName ?? "Not recorded"}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {Object.entries(choices).map(([key, options]) => <label className="grid gap-1" key={key}>
          {{ source: "Application source", outreachChannel: "Outreach channel", recipientType: "Recipient type" }[key]}
          <select className="rounded border bg-background p-2" name={key} defaultValue={data.item[key as keyof Item] ?? ""}>
            <option value="">Not recorded</option>{options.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </select>
        </label>)}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {Object.entries(dates).map(([key, label]) => <label className="grid gap-1" key={key}>{label}
          <input className="rounded border bg-background p-2" name={key} type="datetime-local" defaultValue={localTime(data.item[key as keyof Item])} />
        </label>)}
      </div>
      <Button size="sm" disabled={busy} type="submit">{busy ? "Saving…" : "Save outcomes"}</Button>
    </form>}
  </section>;
}
