"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { workspaceMutation } from "@/components/workspace-data";
import type { compareResumes, evidenceBreakdown } from "@/lib/product/match";
import { recipients, type OutreachPreferences } from "@/lib/product/outreach";

type Ranked = ReturnType<typeof compareResumes>;
type Match = Pick<
  ReturnType<typeof evidenceBreakdown>,
  | "evidence"
  | "reason"
  | "actions"
  | "uncertainty"
  | "technicalAlignment"
  | "preferredSkillsMissing"
  | "related"
  | "qualification"
>;

export function ResumeComparison({
  job,
  selected,
  recommend,
}: {
  job: Record<string, string | null | undefined>;
  selected: string;
  recommend: (id: string, automatic: boolean) => void;
}) {
  const [result, setResult] = useState<{
    ranked: Ranked;
    recommendedId: string | null;
  }>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function compare() {
    setStatus("");
    setBusy(true);
    try {
      setResult(await workspaceMutation("/api/resumes/compare", "POST", job));
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not compare resumes.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-2 rounded border p-3">
      <h3 className="font-semibold">Compare your resumes</h3>
      <p>No AI credits used. Choose the strongest documented fit.</p>
      <details>
        <summary>How ranking works</summary>Eligibility conflicts rank last.
        Available weights are normalized to 100. Required skills 55, preferred
        15, experience 15, education 10 and role terms 5. Related evidence needs
        review and earns no technical credit.
      </details>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => void compare()}
      >
        {busy ? "Comparing…" : "Compare resumes"}
      </Button>
      {status && <p role="alert">{status}</p>}
      {result?.ranked.length === 0 && (
        <p>No resumes uploaded. You can analyze the role using your profile.</p>
      )}
      {result?.ranked.map((row) => (
        <div className="rank" data-selected={row.id === selected} key={row.id}>
          <div>
            <strong>{row.name}</strong>
            <p>
              {row.id === result.recommendedId ? "Recommended · " : ""}
              {row.score ?? "—"}
              {row.score != null ? "%" : ""} · {row.requiredMatched.length}{" "}
              required matches
            </p>
            <p>{row.requiredMatched.slice(0, 3).join(" · ")}</p>
            {!!row.requiredMissing.length && (
              <p>Review {row.requiredMissing.slice(0, 3).join(", ")}</p>
            )}
          </div>
          <Button
            variant="outline"
            aria-pressed={selected === row.id}
            onClick={() => recommend(row.id, row.id === result.recommendedId)}
          >
            {selected === row.id ? "✓ Selected" : "Select"}
          </Button>
          <details>
            <summary>Supporting evidence</summary>
            {!!row.related.length && (
              <p>Related only · {row.related.join(", ")}</p>
            )}
            <div className="mt-2 space-y-1 text-sm">
              <p>
                Required evidence:{" "}
                {row.requiredMatched.join(", ") || "None found"}
              </p>
              <p>
                Unverified ·{" "}
                {row.requiredMissing
                  .filter((s) => !row.related.includes(s))
                  .join(", ") || "None"}
              </p>
              <p>
                Preferred evidence:{" "}
                {row.preferredMatched.join(", ") || "None found"}
              </p>
              <p>
                Preferred gaps:{" "}
                {row.preferredMissing.join(", ") || "None identified"}
              </p>
              {row.experienceYears !== null && (
                <p>
                  Documented professional experience: {row.experienceYears}{" "}
                  {row.experienceYears === 1 ? "year" : "years"}
                </p>
              )}
              {row.qualification && (
                <p>Qualification mention: {row.qualification}</p>
              )}
              {row.titleHits.length > 0 && (
                <p>Role terms present: {row.titleHits.join(", ")}</p>
              )}
              {[...row.blockers, ...row.uncertainty].map((value) => (
                <p key={value}>{value}</p>
              ))}
              {row.evidence.map((item) => (
                <p key={item.requirement}>
                  {item.requirement} · {item.basis} · “{item.excerpt}”
                </p>
              ))}
            </div>
          </details>
        </div>
      ))}
    </section>
  );
}

export function MatchDetails({ value }: { value: Partial<Match> }) {
  return (
    <section className="space-y-3 rounded border p-4">
      <h3 className="font-semibold">Evidence and next steps</h3>
      <p className="text-sm text-muted-foreground">
        {value.reason ? "Documented job alignment" : "Estimated fit"} is not an
        ATS score or a hiring probability. Excerpts are candidate-provided and
        have not been independently verified.
      </p>
      <p>
        Required technical alignment:{" "}
        {value.technicalAlignment == null
          ? "Insufficient stated requirements"
          : value.technicalAlignment + "%"}
      </p>
      <p>
        Technical alignment counts supported required skills.{" "}
        {value.reason ?? "Review the evidence from your profile and resume."}
      </p>
      {!!value.related?.length && (
        <p>Related only · {value.related.join(", ")}</p>
      )}
      <details>
        <summary>Review excerpts and uncertainties</summary>
        <p>
          Qualification evidence:{" "}
          {value.qualification ?? "No matching qualification documented"}
        </p>
        {!!value.preferredSkillsMissing?.length && (
          <p>Preferred gaps: {value.preferredSkillsMissing.join(", ")}</p>
        )}
        {!!value.evidence?.length && (
          <ul className="list-disc pl-5">
            {value.evidence.map((row) => (
              <li key={row.requirement}>
                {row.requirement} · {row.basis ? row.basis + " · " : ""}
                {row.source}: “{row.excerpt}”
              </li>
            ))}
          </ul>
        )}
        {!!value.uncertainty?.length && (
          <div>
            <h4 className="font-medium">Uncertainty</h4>
            <ul className="list-disc pl-5">
              {value.uncertainty.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </details>
      {!!value.actions?.length && (
        <div>
          <h4 className="font-medium">Suggested actions</h4>
          <ul className="list-disc pl-5">
            {value.actions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function OutreachSettings({
  value,
  update,
}: {
  value: OutreachPreferences;
  update: (value: OutreachPreferences) => void;
}) {
  return (
    <fieldset className="space-y-3 rounded border p-3">
      <legend>Outreach preferences</legend>
      <div className="flex flex-wrap gap-4">
        <label>
          Recipient{" "}
          <select
            className="ml-1 rounded border bg-background p-1"
            value={value.recipient}
            onChange={(event) =>
              update({
                ...value,
                recipient: event.target
                  .value as OutreachPreferences["recipient"],
              })
            }
          >
            {Object.entries(recipients).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tone{" "}
          <select
            className="ml-1 rounded border bg-background p-1"
            value={value.tone}
            onChange={(event) =>
              update({
                ...value,
                tone: event.target.value as OutreachPreferences["tone"],
              })
            }
          >
            <option value="WARM">Warm</option>
            <option value="DIRECT">Direct</option>
          </select>
        </label>
        <label>
          Length{" "}
          <select
            className="ml-1 rounded border bg-background p-1"
            value={value.length}
            onChange={(event) =>
              update({
                ...value,
                length: event.target.value as OutreachPreferences["length"],
              })
            }
          >
            <option value="STANDARD">Standard</option>
            <option value="SHORT">Short</option>
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={value.priorContact}
          onChange={(event) =>
            update({ ...value, priorContact: event.target.checked })
          }
        />{" "}
        I already contacted this recipient about this role
      </label>
    </fieldset>
  );
}
