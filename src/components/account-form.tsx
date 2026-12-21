"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

import {
  ArrowRight,
  Check,
  Circle,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  LoaderCircle,
} from "lucide-react";
import { requirements, strength, validPassword } from "@/lib/password-policy";
import { OtpInput } from "./otp-input";
import "./account-form.css";

const copy = {
  login: [
    "Welcome",
    "back.",
    "Sign in to pick up where you left off.",
    "Sign in",
  ],
  register: [
    "Start your",
    "journey.",
    "Create a free workspace for your job search. We’ll verify your email first.",
    "Continue with email",
  ],
  recover: [
    "Forgot your",
    "password?",
    "Enter your account email to request a recovery code.",
    "Send recovery code",
  ],
  verify: [
    "Verify your",
    "email.",
    "Paste the code from your verification email below.",
    "Verify email",
  ],
  reset: [
    "Confirm it’s",
    "you.",
    "Paste the recovery code from your email below.",
    "Verify recovery code",
  ],
  activate: [
    "Create a",
    "password.",
    "Email verified. Choose a password for",
    "Activate account",
  ],
  replace: [
    "Reset your",
    "password.",
    "Choose a new password for",
    "Save new password",
  ],
  "change-password": ["Change", "password", "", "Change password"],
  active: [
    "You’re",
    "in.",
    "Your account is active. Let’s set up your workspace.",
    "Set up my workspace",
  ],
  done: [
    "Password",
    "updated.",
    "You’ve been signed out on all devices. Sign in with your new password.",
    "Sign in",
  ],
  expired: [
    "Code",
    "unavailable.",
    "This code or link is invalid, expired or already used. Request a new code to continue.",
    "Request a new code",
  ],
} as const;
type Mode =
  "login" | "register" | "recover" | "verify" | "reset" | "change-password";
type Step = keyof typeof copy;

function Password({
  current = false,
  login = false,
}: {
  current?: boolean;
  login?: boolean;
}) {
  const [show, toggle] = useState(false);
  const [value, set] = useState("");
  const id = current ? "current" : "password";
  const fresh = !current && !login;
  const score = strength(value);
  const label = current
    ? "Current password"
    : login
      ? "Password"
      : "New password";
  return (
    <div>
      <div className="vp-label">
        <label htmlFor={id}>{label}</label>
        {login && <Link href="/auth/recover">Forgot password?</Link>}
      </div>
      <div className="vp-input">
        <LockKeyhole aria-hidden size={18} />
        <input
          id={id}
          name={id}
          required
          type={show ? "text" : "password"}
          placeholder={fresh ? "Choose a password" : "Enter your password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={fresh ? "policy" : undefined}
          onInput={(e) => set(e.currentTarget.value)}
        />
        <button
          type="button"
          aria-label={(show ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {fresh && (
        <div id="policy">
          <div className="vp-strength" aria-live="polite">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} data-lit={score >= i} />
            ))}
            {["Strength", "Weak", "Fair", "Good", "Strong"][score]}
          </div>
          <ul>
            {requirements.map(([title, test]) => (
              <li key={title} data-met={test(value)}>
                {test(value) ? <Check size={15} /> : <Circle size={10} />}
                <span className="sr-only">
                  {test(value) ? "Met" : "Required"}
                </span>
                {title}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function AccountForm({ mode }: { mode: Mode }) {
  const [step, go] = useState<Step>(mode);
  const [email, setEmail] = useState("");
  const [error, fail] = useState("");
  const [status, notify] = useState("");
  const [busy, setBusy] = useState("");
  const [wait, count] = useState(0);
  const pending = useRef(false);
  const [generation, bump] = useState(0);
  const [local, setLocal] = useState("");
  const intent = useRef("");
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef<Step>(mode);
  const recovery = mode === "reset" || mode === "recover";
  const start = recovery ? "recover" : "register";
  const change = mode === "change-password";
  const inbox = step === "verify" || step === "reset";
  const address = step === "login" || step === "register" || step === "recover";
  const fresh = step === "activate" || step === "replace" || change;
  const [first, last, detail, submit] =
    inbox && email
      ? ["Check your", "inbox.", copy[step][2], copy[step][3]]
      : copy[step];
  useEffect(() => {
    if (
      (mode === "verify" || mode === "reset") &&
      (location.hash || new URLSearchParams(location.search).has("token"))
    ) {
      history.replaceState(history.state, "", location.pathname);
      queueMicrotask(() => go("expired"));
    }
  }, [mode]);
  useEffect(() => {
    if (previous.current !== step) {
      previous.current = step;
      heading.current?.focus();
    }
  }, [step]);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => count(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  async function send(
    action: string,
    data: Record<string, string>,
    resend = false,
  ) {
    if (pending.current) return;
    pending.current = true;
    fail("");
    notify("");
    setBusy(resend ? "resend" : "submit");
    try {
      if (data.password && fresh && !validPassword(data.password)) {
        fail("Please meet all five password requirements.");
        return;
      }
      const response = await fetch("/api/account/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (response.status === 410) {
        go("expired");
        return;
      }
      if (!response.ok) {
        fail(result.error || "Please try again.");
        if (inbox)
          requestAnimationFrame(() => {
            const input = document.querySelector<HTMLInputElement>("#code");
            input?.focus();
            input?.select();
          });
        return;
      }
      if (action === "login" || action === "change-password") {
        window.location.replace(action === "login" ? "/today" : "/auth/login");
        return;
      }
      if (action === "register" || action === "recover") {
        setEmail(data.email.trim());
        count(60);
        setLocal(result.developmentCode || (resend ? local : ""));
        bump((n) => n + 1);
        notify(
          result.local
            ? "Local preview only. No email sent."
            : resend
              ? "Request received. Check your inbox and spam folder."
              : "",
        );
        go(recovery ? "reset" : "verify");
      } else if (action === "verify") {
        intent.current = result.intent;
        setLocal("");
        setEmail(result.email);
        go(recovery ? "replace" : "activate");
      } else {
        intent.current = "";
        if (action === "activate") {
          try {
            localStorage.removeItem("veyrpath-setup");
          } catch {}
        }
        go(action === "activate" ? "active" : "done");
      }
    } catch {
      fail(
        "We couldn’t confirm the request. Check your inbox or try signing in before retrying.",
      );
    } finally {
      pending.current = false;
      setBusy("");
    }
  }
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    if (inbox) {
      if (!/^[0-9]{6}$/.test(data.code)) {
        fail("Enter all six digits.");
        document.getElementById("code")?.focus();
        return;
      }
      void send("verify", {
        purpose: recovery ? "recover" : "verify",
        code: data.code,
        email: email || data.email,
      });
      return;
    }
    if (fresh && !change) {
      void send(recovery ? "reset" : "activate", {
        password: data.password,
        intent: intent.current,
      });
      return;
    }
    void send(step, data);
  }
  const H = change ? "h2" : "h1";
  return (
    <section className={change ? "account-panel vp-form" : "vp-form"}>
      <div key={step} className="vp-page">
        <H tabIndex={-1} ref={heading}>
          {first} <em>{last}</em>
        </H>
        {!change && (
          <p>
            {inbox && email ? (
              <>
                If eligible, <strong>{email}</strong> will receive a{" "}
                {recovery ? "recovery" : "verification"} code.{" "}
              </>
            ) : (
              detail
            )}
            {fresh && (
              <>
                {" "}
                <strong>{email}</strong>.
              </>
            )}
            {inbox && " Codes expire in 10 minutes."}
            {step === "replace" && " This signs you out everywhere."}
          </p>
        )}
        {step === "active" || step === "done" || step === "expired" ? (
          <>
            <a
              className="vp-submit"
              href={
                step === "active"
                  ? "/today"
                  : step === "done"
                    ? "/auth/login"
                    : "/auth/" + start
              }
            >
              {submit}
              <ArrowRight size={18} />
            </a>
            {step === "expired" && (
              <div className="vp-foot">
                <Link href={recovery ? "/auth/register" : "/auth/recover"}>
                  {recovery
                    ? "Still setting up? Verify your email"
                    : "Recover a password instead"}
                </Link>
              </div>
            )}
          </>
        ) : (
          <>
            <form onSubmit={onSubmit} method="post" aria-busy={!!busy}>
              <fieldset disabled={!!busy}>
                {(address || (inbox && !email)) && (
                  <div>
                    <label className="vp-label" htmlFor="email">
                      Email address
                    </label>
                    <div className="vp-input">
                      <Mail size={18} aria-hidden />
                      <input
                        type="email"
                        id="email"
                        name="email"
                        placeholder="you@example.com"
                        autoComplete="username"
                        required
                        maxLength={254}
                        defaultValue={email}
                      />
                    </div>
                  </div>
                )}
                {inbox && (
                  <div>
                    <label className="vp-label" htmlFor="code">
                      {recovery ? "Recovery" : "Verification"} code
                    </label>
                    <OtpInput
                      key={generation}
                      error={!!error}
                      clear={() => fail("")}
                    />
                  </div>
                )}
                {fresh && !change && (
                  <input
                    hidden
                    readOnly
                    name="username"
                    autoComplete="username"
                    value={email}
                  />
                )}
                {change && <Password current />}
                {(step === "login" || fresh) && (
                  <Password login={step === "login"} />
                )}
                {error && (
                  <div id="otp-error" role="alert">
                    {error}
                  </div>
                )}
                <button className="vp-submit" type="submit">
                  {busy === "submit" ? (
                    <>
                      Just a moment…
                      <LoaderCircle className="vp-spin" size={19} />
                    </>
                  ) : (
                    <>
                      {submit}
                      <ArrowRight size={19} />
                    </>
                  )}
                </button>
              </fieldset>
            </form>
            <div role="status">{status}</div>
            {inbox && (
              <div className="vp-resend">
                {local && (
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      send("verify", {
                        purpose: recovery ? "recover" : "verify",
                        code: local,
                        email,
                      })
                    }
                  >
                    Use local code
                  </button>
                )}
                {email ? (
                  <>
                    <button
                      disabled={!!busy || wait > 0}
                      onClick={() => send(start, { email }, true)}
                    >
                      {busy === "resend"
                        ? "Requesting…"
                        : wait
                          ? "Resend in " + wait + "s"
                          : "Resend code"}
                    </button>
                    <button
                      disabled={!!busy}
                      onClick={() => {
                        go(start);
                        fail("");
                        notify("");
                        setLocal("");
                      }}
                    >
                      Change email
                    </button>
                  </>
                ) : (
                  <Link href={"/auth/" + start}>Request another code</Link>
                )}
              </div>
            )}
            {!change && (
              <div className="vp-foot">
                {step === "login" ? (
                  <>
                    New to Veyrpath?{" "}
                    <Link href="/auth/register">Create an account</Link>
                  </>
                ) : (
                  <>
                    {step === "register" ? "Already have an account? " : ""}
                    <Link href="/auth/login">Sign in</Link>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {!change && (
        <div className="vp-sky" aria-hidden="true">
          <svg viewBox="0 0 900 600">
            <path
              d="M5 490 C143 480 287 391 238 356 C180 310 139 437 357 349"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="6 7"
              strokeLinecap="round"
            />
            <circle cx="9" cy="490" r="6" fill="currentColor" />
          </svg>
        </div>
      )}
    </section>
  );
}
export function LogoutButton() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  return (
    <div>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            const response = await fetch("/api/account/logout", {
              method: "POST",
            });
            if (!response.ok) throw Error();
            router.replace("/auth/login");
            router.refresh();
          } catch {
            setFailed(true);
          }
        }}
      >
        Sign out
      </Button>
      {failed && <p role="alert">Could not sign out. Try again.</p>}
    </div>
  );
}
