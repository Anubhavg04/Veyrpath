"use client";
import { formatDate } from "@/components/workspace-format";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  useWorkspaceData,
  workspaceMutation,
} from "@/components/workspace-data";

const categories = {
  FEATURE: "Feature suggestion",
  USABILITY: "Usability issue",
  EXTRACTION_OR_MATCH: "Incorrect extraction or match",
  GENERAL: "General feedback",
};
type Data = {
  canReview: boolean;
  items: {
    id: string;
    category: keyof typeof categories;
    message: string;
    createdAt: string;
  }[];
  pagination: { hasNextPage: boolean };
};

import Loading from "../loading";
export default function FeedbackPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, loading, error, refresh } = useWorkspaceData<Data>(
    "/api/feedback?page=" + page,
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      await workspaceMutation("/api/feedback", "POST", values);
      form.reset();
      setPage(1);
      refresh();
      setStatus("Feedback submitted.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not submit feedback.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-3xl space-y-5 pb-10">
      <h1 className="text-3xl font-bold">Feedback</h1>
      <p className="text-muted-foreground">
        Feedback is private to you and the configured product reviewer. Leave
        out personal details, credentials, and resume or job-post text.
      </p>
      <form onSubmit={submit} className="space-y-4 rounded border p-4">
        <label className="block">
          Category{" "}
          <select
            name="category"
            className="ml-2 rounded border bg-background p-2"
          >
            {Object.entries(categories).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="feedback-message" className="block">
          Message
        </label>
        <Textarea
          id="feedback-message"
          name="message"
          required
          minLength={5}
          maxLength={2000}
        />
        <Button type="submit" disabled={busy}>
          {busy ? "Submitting…" : "Submit feedback"}
        </Button>
        {status && <p role="status">{status}</p>}
      </form>
      <h2 className="text-lg font-semibold">
        {data?.canReview ? "Feedback inbox" : "Your feedback"}
      </h2>
      {loading && <Loading label="Loading feedback…" />}
      {error && (
        <p role="alert">
          {error}{" "}
          <Button onClick={refresh} variant="outline">
            Retry
          </Button>
        </p>
      )}
      {data?.items.length === 0 && <p>No feedback yet.</p>}
      {data?.items.map((item) => (
        <article key={item.id} className="rounded border p-4">
          <h3 className="font-semibold">{categories[item.category]}</h3>
          <p className="whitespace-pre-wrap break-words">{item.message}</p>
          <time
            dateTime={item.createdAt}
            className="text-sm text-muted-foreground"
          >
            {formatDate(item.createdAt)}
          </time>
        </article>
      ))}
      {(page > 1 || data?.pagination.hasNextPage) && (
        <nav className="flex gap-2" aria-label="Feedback pages">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={!data?.pagination.hasNextPage}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </main>
  );
}
