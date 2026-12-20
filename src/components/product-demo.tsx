"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { demoCandidate, demoJob, demoPost, demoResumes, demoTracking } from "@/lib/product/demo";
import { compareResumes, evidenceBreakdown } from "@/lib/product/match";
import { createOutreachDrafts, recipients, type OutreachPreferences } from "@/lib/product/outreach";
import { MatchDetails } from "@/components/outreach-intelligence";

const ranking = compareResumes(demoJob, [...demoResumes]);

export function ProductDemo() {
  const [step, setStep] = useState(0);
  const [resumeId, setResumeId] = useState(ranking[0].id);
  const [recipient, setRecipient] = useState<OutreachPreferences["recipient"]>("RECRUITER");
  const resume = demoResumes.find(item => item.id === resumeId) ?? demoResumes[0];
  const score = ranking.find(item => item.id === resume.id)?.score ?? 0;
  const matching = evidenceBreakdown(demoJob, {}, resume.extractedText, score);
  const drafts = createOutreachDrafts({
    title: demoJob.jobTitle, company: demoJob.company, candidateName: demoCandidate.name,
    emailEvidence: matching.evidence.find(item => item.source === "Resume")?.requirement,
    preferences: { recipient, tone: "WARM", length: "SHORT", priorContact: false },
  });

  return <main className="mx-auto max-w-4xl space-y-5 py-8">
    <h1 className="text-3xl font-bold">Try Veyrpath</h1>
    <p className="text-muted-foreground">Interactive demo using fictional sample data. Everything runs locally in the page without AI calls or saved records.</p>
    <nav aria-label="Demo steps" className="flex flex-wrap gap-2">
      {["Sample job", "Compare resumes", "Review match", "Try outreach", "Track applications"].map((label, index) =>
        <Button onClick={() => setStep(index)} variant={step === index ? "default" : "outline"} key={label} aria-pressed={step === index}>{label}</Button>)}
    </nav>
    {step === 0 && <section className="space-y-3 rounded border p-4">
      <h2 className="font-semibold">Synthetic job post and candidate</h2>
      <blockquote>{demoPost}</blockquote><p>{demoCandidate.name} · {demoCandidate.experience}</p>
      <p>Sample skills: {demoCandidate.skills}</p>
    </section>}
    {step === 1 && <section className="space-y-3"><h2 className="font-semibold">Deterministic resume comparison</h2>
      {ranking.map(item => <article className="rounded border p-3" key={item.id}>
        <h3>{item.name} · {item.score}% alignment {item.id === ranking[0].id ? "· Recommended" : ""}</h3>
        <p>Required evidence: {item.requiredMatched.join(", ") || "None found"}</p>
        <p>Missing evidence: {item.requiredMissing.join(", ") || "None identified"}</p>
        <Button variant="outline" size="sm" aria-pressed={resumeId === item.id} onClick={() => setResumeId(item.id)}>Select {item.name}</Button>
      </article>)}
      <details><summary>Read the selected sample resume</summary><pre className="whitespace-pre-wrap">{resume.extractedText}</pre></details>
    </section>}
    {step === 2 && <section className="space-y-3">
      <h2 className="font-semibold">{matching.result.adjustedScore}% estimated fit · {matching.result.recommendation}</h2>
      <p>Based on the selected sample resume, {resume.name}.</p>
      <p>Documented experience is {matching.result.candidateExperience}. The role asks for {matching.result.experienceRequired}.</p>
      {!!matching.result.hardMismatches.length && <ul className="list-disc pl-5">
        {matching.result.hardMismatches.map(blocker => <li key={blocker}>{blocker}</li>)}
      </ul>}
      <MatchDetails value={matching} />
    </section>}
    {step === 3 && <section className="space-y-3 rounded border p-4">
      <h2 className="font-semibold">Synthetic outreach draft</h2>
      <label>Recipient <select className="ml-2 rounded border bg-background p-2" value={recipient}
        onChange={event => setRecipient(event.target.value as OutreachPreferences["recipient"])}>
        {Object.entries(recipients).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <p className="font-medium">{drafts.email.subject}</p><p className="whitespace-pre-wrap">{drafts.email.body}</p>
    </section>}
    {step === 4 && <section className="space-y-3"><h2 className="font-semibold">Synthetic tracking preview</h2>
      {demoTracking.map(item => <article key={item.company} className="rounded border p-3"><h3>{item.role} · {item.company}</h3><p>{item.status}</p><p>{item.next}</p></article>)}
    </section>}
    <Link className="underline" href="/auth/register">Create a free Veyrpath account</Link>
  </main>;
}
