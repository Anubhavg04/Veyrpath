"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "login" | "register" | "recover" | "reset" | "change-password";
const titles: Record<Mode, string> = {
  login: "Sign in", register: "Create an account", recover: "Forgot password",
  reset: "Reset your password", "change-password": "Change password",
};

export function AccountForm({ mode, token }: { mode: Mode; token?: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [localLink, setLocalLink] = useState("");
  const [busy, setBusy] = useState(false);
  const resetToken = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (mode !== "reset") return;
    const fragment = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (fragment && /^[\w-]{43}$/.test(fragment)) {
      resetToken.current = fragment;
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, [mode]);
  const needsEmail = mode === "login" || mode === "register" || mode === "recover";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    setLocalLink("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(`/api/account/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, token: mode === "reset" ? resetToken.current ?? token : undefined }),
      });
      const result = await response.json();
      if (!response.ok) setStatus(result.error ?? "Request failed.");
      else if (mode === "login") { router.replace("/today"); router.refresh(); }
      else if (mode === "change-password" || mode === "reset") router.replace("/auth/login");
      else {
        setStatus(result.message ?? "Request completed.");
        setLocalLink(result.developmentLink ?? "");
      }
    } catch { setStatus("Unable to reach Veyrpath."); }
    finally { setBusy(false); }
  }

  return <section className="account-panel mx-auto max-w-md space-y-6">
    <h2 className="text-2xl font-semibold">{titles[mode]}</h2>
    {mode === "register" && <p>Start free. Choose a password with at least 12 characters, then verify your email.</p>}
    {mode === "login" && <p>Welcome back to your career workspace.</p>}
    {mode === "recover" && <p>Enter your account email to request a reset link.</p>}
    {mode === "reset" && <p>Use at least 12 characters to secure your account.</p>}
    <form className="space-y-4" onSubmit={submit}>
      {needsEmail && <div className="space-y-2"><Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required /></div>}
      {mode === "change-password" && <div className="space-y-2"><Label htmlFor="current">Current password</Label>
        <Input id="current" name="current" type="password" autoComplete="current-password" required /></div>}
      {mode !== "recover" && <div className="space-y-2"><Label htmlFor="password">{mode === "login" ? "Password" : "New password"}</Label>
        <Input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? undefined : 12} maxLength={128} /></div>}
      <Button disabled={busy} type="submit">{busy ? "Working…" : titles[mode]}</Button>
    </form>
    {status && <p role="status">{status}</p>}
    {localLink && <a className="underline" href={localLink}>{mode === "register" ? "Verify account locally" : "Open development reset link"}</a>}
    {mode !== "change-password" && <div className="flex flex-wrap gap-4 text-sm underline">
      {mode !== "login" && <Link href="/auth/login">Sign in</Link>}
      {mode === "login" && <><Link href="/auth/register">Create an account</Link><Link href="/auth/recover">Forgot password</Link><Link href="/demo">Try the demo</Link></>}
    </div>}
  </section>;
}

export function LogoutButton() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  return <div><Button variant="outline" onClick={async () => {
    try {
      const response = await fetch("/api/account/logout", { method: "POST" });
      if (!response.ok) throw Error();
      router.replace("/auth/login");
      router.refresh();
    } catch { setFailed(true); }
  }}>Sign out</Button>{failed && <p role="alert">Could not sign out. Try again.</p>}</div>;
}
