import { privateJson } from "@/lib/security/auth";
import { googleClient, storedCredentials, unseal } from "@/lib/security/gmail";
import { protectedRoute, withWorkspace, workspaceDb, workspaceSession } from "@/lib/security/workspace";

export const GET = protectedRoute(async () => {
  const connection = await workspaceDb().gmailConnection.findUnique({
    where: { userId: workspaceSession().userId }, select: { googleEmail: true },
  });
  return privateJson(connection ? { connected: true, email: connection.googleEmail } : { connected: false });
});

export const DELETE = protectedRoute(async () => {
  const { userId } = workspaceSession();
  const connection = await withWorkspace(async (tx) => {
    const row = await tx.gmailConnection.findUnique({ where: { userId } });
    if (row) await tx.gmailConnection.delete({ where: { id: row.id } });
    return row;
  }, true);
  if (!connection) return privateJson({ success: true });
  try {
    const tokens = storedCredentials.parse(JSON.parse(unseal(connection.encryptedTokens, userId)));
    const token = tokens.refresh_token ?? tokens.access_token;
    if (token) await googleClient().revokeToken(token);
    return privateJson({ success: true });
  } catch {
    return privateJson({ success: true, warning: "Disconnected locally. Revoke Veyrpath access in your Google Account." });
  }
}, { transaction: false });
