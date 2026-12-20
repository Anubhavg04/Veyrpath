import { digest } from "@/lib/security/auth";

export const draftFields = {
  emailSubject: true,
  emailBody: true,
  linkedinDm: true,
  connectionDraft: true,
  followUpDraft: true,
} as const;
export function draftVersion(
  draft: Record<keyof typeof draftFields, string | null>,
) {
  return digest(
    JSON.stringify(
      Object.keys(draftFields).map((k) => draft[k as keyof typeof draftFields]),
    ),
  );
}
