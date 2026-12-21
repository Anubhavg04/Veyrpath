import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";
import type { Purpose } from "./account-email";

export const lifetimeMs = 600000;
const devKey =
  process.env.NODE_ENV === "development" && !process.env.VERCEL
    ? randomBytes(32)
    : undefined;
export function otpKey() {
  const key = process.env.VEYRPATH_OTP_SECRET;
  if (key === undefined) return devKey;
  if (!/^[a-f0-9]{64}$/i.test(key) || new Set(key.toLowerCase()).size < 8)
    return undefined;
  return Buffer.from(key, "hex");
}
export function clientIP(request: NextRequest) {
  // Only Vercel's edge may supply an IP. Local servers share one bucket.
  if (!process.env.VERCEL) return "local";
  const ip = request.headers.get("x-vercel-forwarded-for")?.trim();
  if (!ip || !isIP(ip)) return null;
  return isIP(ip) === 6 ? new URL("http://[" + ip + "]").hostname : ip;
}
function mac(
  key: Buffer,
  id: string,
  purpose: Purpose,
  nonce: string,
  code: string,
) {
  return createHmac("sha256", key)
    .update(JSON.stringify(["vp:otp:3", id, purpose, nonce, code]))
    .digest("hex");
}
// PasswordReset.tokenHash is TEXT. The nonce and failure counter are public metadata.
export function checkChallenge(
  key: Buffer,
  id: string,
  purpose: Purpose,
  stored: string,
  code: string,
) {
  const parts =
    /^otp3:(verify|recover):([a-f0-9]{32}):([0-4]):([a-f0-9]{64})$/.exec(
      stored,
    );
  if (!parts || parts[1] !== purpose) return null;
  const [, , nonce, failures, expected] = parts;
  const valid = timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(mac(key, id, purpose, nonce, code), "hex"),
  );
  const next = Number(failures) + 1;
  return {
    valid,
    retry:
      next === 5 ? null : ["otp3", purpose, nonce, next, expected].join(":"),
  };
}
export function challenge(
  key: Buffer,
  id: string,
  purpose: Purpose,
  previous?: string,
) {
  const nonce = randomBytes(16).toString("hex");
  let code: string;
  do {
    code = randomInt(1000000).toString().padStart(6, "0");
  } while (previous && checkChallenge(key, id, purpose, previous, code)?.valid);
  return {
    code,
    tokenHash: [
      "otp3",
      purpose,
      nonce,
      0,
      mac(key, id, purpose, nonce, code),
    ].join(":"),
  };
}
