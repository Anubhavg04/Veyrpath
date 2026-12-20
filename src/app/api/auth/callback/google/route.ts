import { google } from "googleapis";
import { NextRequest } from "next/server";
import { digest, emailSchema, privateJson } from "@/lib/security/auth";
import { googleClient, googleFixtureOrigin, providerOptions, seal, storedCredentials, unseal } from "@/lib/security/gmail";
import { protectedRoute, withWorkspace, workspaceSession } from "@/lib/security/workspace";

export const GET = protectedRoute(async (request: NextRequest) => {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (!code || code.length > 2048 || !state || !/^[\w-]{43}$/.test(state)) {
    return privateJson({ error: "Invalid OAuth response." }, 400);
  }
  const { userId, tokenHash: sessionHash } = workspaceSession();
  const tokenHash = digest(state);
  const verifier = await withWorkspace(async (tx) => {
    const row = await tx.oAuthState.findFirst({ where: { tokenHash, sessionHash, expiresAt: { gt: new Date() } } });
    if (!row) return null;
    const consumed = await tx.oAuthState.deleteMany({ where: { tokenHash, sessionHash } });
    return consumed.count === 1 ? row.verifier : null;
  }, true);
  if (!verifier) return privateJson({ error: "OAuth request expired or already used." }, 400);
  try {
    const client = googleClient();
    const { tokens } = await client.getToken({ code, codeVerifier: unseal(verifier, userId) });
    const credentials = storedCredentials.parse(tokens);
    if (!credentials.refresh_token) return privateJson({ error: "Google did not grant offline access." }, 409);
    client.setCredentials(credentials);
    const info = await google.oauth2({ version: "v2", auth: client, rootUrl: googleFixtureOrigin() }).userinfo.get({}, providerOptions);
    const email = emailSchema.parse(info.data.email);
    const data = { googleEmail: email, encryptedTokens: seal(JSON.stringify(credentials), userId) };
    await withWorkspace((tx) => tx.gmailConnection.upsert({
      where: { userId }, create: { ...data, userId }, update: data,
    }), true);
    return new Response(null, { status: 303, headers: { Location: "/settings" } });
  } catch {
    return privateJson({ error: "Google authorization failed. Try connecting again." }, 502);
  }
}, { transaction: false });
