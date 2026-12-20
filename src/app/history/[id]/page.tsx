"use client";

import Loading from "@/app/loading";
import Link from "next/link";
import { use } from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useWorkspaceData, workspaceMutation } from "@/components/workspace-data";
import { MatchDetails } from "@/components/outreach-intelligence";
import type { evidenceBreakdown } from "@/lib/product/match";

type Saved = {
  id: string; company: string | null; jobTitle: string | null; decision: string; matchScore: number | null;
  matchAnalysis: string | null; emailSubject: string | null; emailBody: string | null;
  linkedinDm: string | null; connectionDraft: string | null; followUpDraft: string | null; crmApplication: { id: string } | null;
};

export default function SavedOpportunity({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const url = "/api/history/" + id;
  const { data, loading, error, refresh } = useWorkspaceData<{ item: Saved }>(url);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const item = data?.item;
  let analysis: (Partial<ReturnType<typeof evidenceBreakdown>> & {outreachNotes?:string[],generationContext?:{preferences?:{priorContact?:boolean}}}) | undefined;
  try { if (item?.matchAnalysis) analysis = JSON.parse(item.matchAnalysis); } catch { analysis = undefined; }
  async function save(decision: string) {
    setBusy(true);
    try { await workspaceMutation(url, "PATCH", { decision }); setStatus("Decision saved."); refresh(); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Decision could not be saved."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-4xl space-y-5 pb-10">
    <Link href="/history" className="underline">Back to outreach history</Link>
    {loading && <Loading label="Loading opportunity…"/>}
    {error && <p role="alert">{error} <Button onClick={refresh} variant="outline">Retry</Button></p>}
    {item && <><h1 className="text-3xl font-bold">{item.jobTitle || "Saved opportunity"}</h1>
      <p>{item.company} {item.matchScore !== null ? " · " + item.matchScore + "% estimated fit" : ""}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label>Decision <select value={item.decision} disabled={busy} onChange={event => void save(event.target.value)} className="ml-1 rounded border bg-background p-2">
          <option value="PENDING">Undecided</option><option value="APPLY">Apply</option><option value="CONSIDER">Consider</option><option value="SKIP">Skip</option>
        </select></label>
        <Link href={"/opportunity?outreach=" + item.id} className="underline">Resume outreach</Link>
        {item.crmApplication && <Link className="underline" href={"/crm/" + item.crmApplication.id}>Open tracked application</Link>}
      </div>
      {status && <p role="status">{status}</p>}
      {analysis?.outreachNotes?.map(note=><p key={note}>{note}</p>)}
      {analysis && <MatchDetails value={analysis} />}
      {[
        [item.emailSubject || "Email draft", item.emailBody], ["LinkedIn DM", item.linkedinDm],
        ["LinkedIn connection request", item.connectionDraft], [analysis?.generationContext?.preferences?.priorContact===false?"Alternative opener":"Follow-up draft", item.followUpDraft],
      ].filter(([, body]) => body).map(([label, body]) => <article key={label} className="rounded border p-4">
        <h2 className="font-semibold">{label}</h2><p className="whitespace-pre-wrap">{body}</p>
        <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(body ?? "").then(() => setStatus("Copied.")).catch(() => setStatus("Could not access clipboard."))}>Copy</Button>
      </article>)}
    </>}
  </main>;
}
