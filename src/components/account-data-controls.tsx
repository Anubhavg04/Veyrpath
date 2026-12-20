"use client";
import { formatDateTime } from "@/components/workspace-format";
import Loading from "@/app/loading";
import Link from "next/link";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  useWorkspaceData,
  workspaceMutation,
} from "@/components/workspace-data";

type Usage = {
  limits: {
    dailyRequests: number;
    dailyTokens: number;
    perMinute: number;
    concurrency: number;
  };
  used: { requests: number; reservedTokens: number; reportedTokens: number };
  resetsAt: string;
};
export function AccountDataControls() {
  const { data, error, loading, refresh } =
    useWorkspaceData<Usage>("/api/usage");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !window.confirm(
        "Permanently delete your Veyrpath account and workspace data?",
      )
    )
      return;
    setBusy(true);
    try {
      await workspaceMutation(
        "/api/account/data",
        "DELETE",
        Object.fromEntries(new FormData(event.currentTarget)),
      );
      window.location.replace("/auth/login");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to delete account.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 border-t pt-4">
      <h2 className="text-lg font-semibold">AI usage & limits</h2>
      {loading && <Loading label="Loading AI usage…" />}
      {error && (
        <p role="alert">
          {error} <Button onClick={refresh}>Retry</Button>
        </p>
      )}
      {data && (
        <>
          <div className="usage-line">
            Model calls today
            <progress
              aria-label="Daily model calls"
              max={data.limits.dailyRequests || 1}
              value={data.used.requests}
            />
            <span>
              {data.used.requests} / {data.limits.dailyRequests}
            </span>
          </div>
          <div className="usage-line">
            Tokens reserved today
            <progress
              aria-label="Daily reserved tokens"
              max={data.limits.dailyTokens || 1}
              value={data.used.reservedTokens}
            />
            <span>
              {data.used.reservedTokens.toLocaleString()} /{" "}
              {data.limits.dailyTokens.toLocaleString()}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Up to {data.limits.perMinute} calls per minute and{" "}
            {data.limits.concurrency} at once. Next reset:{" "}
            {formatDateTime(data.resetsAt)}. Saved records and resume
            comparisons remain available.
          </p>
        </>
      )}
      <h2 className="text-lg font-semibold">Data & privacy</h2>
      <Link
        href="/api/history/export"
        className="underline"
        prefetch={false}
        download
      >
        Export application history (CSV)
      </Link>
      <details className="danger rounded border p-3">
        <summary>Delete account and workspace</summary>
        <p className="py-2 text-sm">
          This permanently removes your account, workspace, uploaded resumes,
          feedback, and usage history. Exports and drafts in Gmail stay with
          you. Disconnect Gmail first.
        </p>
        <form className="space-y-2" onSubmit={deleteAccount}>
          <label className="grid">
            Current password
            <input
              className="rounded border bg-background p-2"
              autoComplete="current-password"
              type="password"
              name="password"
              required
            />
          </label>
          <label className="grid">
            Type DELETE
            <input
              className="rounded border bg-background p-2"
              name="confirm"
              required
              pattern="DELETE"
            />
          </label>
          <Button type="submit" variant="destructive" disabled={busy}>
            Delete account
          </Button>
        </form>
        {status && <p role="alert">{status}</p>}
      </details>
    </section>
  );
}
