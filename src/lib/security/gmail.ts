import { gmailEnabled } from "@/lib/beta";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { google } from "googleapis";
import { z } from "zod";
import { withWorkspace, workspaceSession } from "@/lib/security/workspace";

export const storedCredentials = z.object({
  access_token: z.string().nullable().optional(),
  refresh_token: z.string().nullable().optional(),
  expiry_date: z.number().nullable().optional(),
  token_type: z.string().nullable().optional(),
  scope: z.string().optional(),
});

function key() {
  const configured = process.env.JOBPILOT_GMAIL_ENCRYPTION_KEY ?? "";
  const bytes = Buffer.from(configured, "base64");
  if (bytes.length !== 32)
    throw new Error("Gmail encryption is not configured.");
  return bytes;
}

export function seal(value: string, owner: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    body.toString("base64url"),
  ].join(".");
}

export function unseal(value: string, owner: string) {
  const [version, iv, tag, body] = value.split(".");
  if (version !== "v1" || !iv || !tag || !body)
    throw new Error("Invalid encrypted data.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function googleFixtureOrigin() {
  const origin =
    process.env.NODE_ENV !== "production"
      ? process.env.JOBPILOT_GMAIL_FIXTURE_ORIGIN
      : undefined;
  if (!origin) return undefined;
  const url = new URL(origin);
  if (
    process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS !== "1" ||
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    url.username ||
    url.password
  )
    throw new Error("Invalid Gmail fixture configuration.");
  return url.origin;
}

export function googleClient() {
  const fixture = googleFixtureOrigin();
  if (fixture)
    return new google.auth.OAuth2({
      clientId: "fixture-client",
      clientSecret: "fixture-secret",
      redirectUri: "http://127.0.0.1/api/auth/callback/google",
      transporterOptions: { timeout: 10000, retry: false },
      endpoints: {
        oauth2TokenUrl: fixture + "/token",
        oauth2AuthBaseUrl: fixture + "/consent",
        oauth2RevokeUrl: fixture + "/revoke",
      },
    });
  if (!gmailEnabled()) throw new Error("Gmail integration is disabled.");
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } =
    process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET)
    throw new Error("Gmail integration is not configured.");
  if (
    process.env.NODE_ENV === "production" &&
    (!GOOGLE_REDIRECT_URI ||
      !process.env.JOBPILOT_ORIGIN?.startsWith("https://") ||
      GOOGLE_REDIRECT_URI !==
        new URL("/api/auth/callback/google", process.env.JOBPILOT_ORIGIN).href)
  )
    throw Error("Invalid OAuth origin.");
  return new google.auth.OAuth2({
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    redirectUri:
      GOOGLE_REDIRECT_URI ?? "http://127.0.0.1:3000/api/auth/callback/google",
    transporterOptions: { timeout: 10000, retry: false },
  });
}

export async function gmailClient() {
  const { userId } = workspaceSession();
  const connection = await withWorkspace((tx) =>
    tx.gmailConnection.findUnique({ where: { userId } }),
  );
  if (!connection) return null;
  const client = googleClient();
  const previous = storedCredentials.parse(
    JSON.parse(unseal(connection.encryptedTokens, userId)),
  );
  client.setCredentials(previous);
  await client.getAccessToken();
  const updated = storedCredentials.parse({
    ...previous,
    ...client.credentials,
    refresh_token: client.credentials.refresh_token ?? previous.refresh_token,
  });
  if (JSON.stringify(updated) !== JSON.stringify(previous)) {
    await withWorkspace((tx) =>
      tx.gmailConnection.updateMany({
        where: {
          id: connection.id,
          encryptedTokens: connection.encryptedTokens,
        },
        data: { encryptedTokens: seal(JSON.stringify(updated), userId) },
      }),
    );
  }
  return google.gmail({
    version: "v1",
    auth: client,
    rootUrl: googleFixtureOrigin(),
  });
}

export const providerOptions = { timeout: 10000, retry: false };
