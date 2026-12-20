import { digest, privateJson, randomToken } from "@/lib/security/auth";
import { protectedRoute, withWorkspace, workspaceSession } from "@/lib/security/workspace";
import { googleClient, seal } from "@/lib/security/gmail";

export const GET = protectedRoute(async () => {
  try {
    const client = googleClient();
    const session = workspaceSession();
    const state = randomToken();
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    if (!codeChallenge) throw Error();
    await withWorkspace(async (tx) => {
      await tx.oAuthState.deleteMany({ where: { sessionHash: session.tokenHash } });
      await tx.oAuthState.create({ data: {
        tokenHash: digest(state), sessionHash: session.tokenHash,
        verifier: seal(codeVerifier, session.userId), expiresAt: new Date(Date.now() + 10 * 60000),
      } });
    }, true);
    const url = client.generateAuthUrl({
      state, code_challenge: codeChallenge, code_challenge_method: "S256" as NonNullable<Parameters<typeof client.generateAuthUrl>[0]>["code_challenge_method"],
      access_type: "offline", prompt: "consent",
      scope: ["https://www.googleapis.com/auth/gmail.compose", "https://www.googleapis.com/auth/userinfo.email"],
    });
    return new Response(null, { status: 302, headers: { Location: url } });
  } catch {
    return privateJson({ error: "Gmail connection is unavailable." }, 503);
  }
}, { transaction: false, oauthNavigation: true });
