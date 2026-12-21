import { randomUUID } from "node:crypto";
import logo from "./mail-logo.json";

export type Purpose = "verify" | "recover";
export function accountMail(origin: string, purpose: Purpose, code: string) {
  const verify = purpose === "verify";
  const subject = verify
    ? "Verify your Veyrpath email"
    : "Reset your Veyrpath password";
  const url = new URL(verify ? "/auth/verify" : "/auth/reset", origin).href;
  const title = verify ? "Your journey starts here." : "Let’s get you back in.";
  const action = verify ? "Verify email" : "Reset password";
  const instruction = verify
    ? "Enter this six-digit code to confirm your email and create your password."
    : "Enter this six-digit code to choose a new password. All current sessions will end when you save it.";
  const notice =
    "This code expires in 10 minutes. Only your latest code works. Never share it. If you didn’t request this, ignore this email.";

  const text = `Veyrpath\n\n${subject}\n${instruction}\n\n${code}\n\n${action}: ${url}\n\n${notice}`;
  const html = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><style>@media(prefers-color-scheme:dark){.paper{background:#201e27!important;color:#faf9f6!important}.code{color:#c7baff!important}}</style></head>
 <body class="paper" style="margin:0;background:#faf9f6;color:#24212c;font:16px/1.55 Arial,sans-serif"><table role="presentation" width="100%" style="max-width:520px;margin:auto"><tr><td style="padding:40px 22px">
 <div style="font-size:23px;letter-spacing:-1px;font-weight:bold"><img src="cid:mark" width="29" height="29" style="vertical-align:middle" alt=""> Veyrpath</div>
 <h1 style="font:normal 36px/1.15 Georgia,serif;margin:40px 0 16px">${title}</h1>
 <p>${instruction}</p><p class="code" style="font:bold 20px/1.6 monospace;color:#5535c9">${code}</p>
 <p><a href="${url}" style="display:inline-block;padding:14px 24px;background:#6041db;border-radius:10px;color:white;text-decoration:none;font-weight:bold">${action} &rarr;</a></p>
 <p style="margin-top:32px;border-top:1px solid #999;padding-top:20px;font-size:14px">${notice}</p></td></tr></table></body></html>`;
  return {
    subject,
    text,
    html,
    attachments: [
      { filename: "veyrpath.png", content: logo, content_id: "mark" },
    ],
  };
}
export async function sendCode(
  email: string,
  origin: string,
  purpose: Purpose,
  code: string,
) {
  const endpoint = process.env.JOBPILOT_RESET_WEBHOOK;
  const key = endpoint
    ? process.env.JOBPILOT_RESET_WEBHOOK_SECRET
    : process.env.RESEND_API_KEY;
  if (
    !key ||
    process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS === "1" ||
    (endpoint && new URL(endpoint).protocol !== "https:")
  )
    throw Error();
  const result = await fetch(endpoint || "https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify(
      endpoint
        ? {
            email,
            code,
            purpose: purpose === "verify" ? "verify" : "reset",
            resetUrl:
              origin + (purpose === "verify" ? "/auth/verify" : "/auth/reset"),
          }
        : {
            from: process.env.VEYRPATH_EMAIL_FROM,
            to: [email],
            ...accountMail(origin, purpose, code),
          },
    ),
  });
  if (!result.ok) throw Error();
}
