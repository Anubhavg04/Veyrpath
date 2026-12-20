import {aiEnabled} from "@/lib/beta";
import { AccountDataControls } from "@/components/account-data-controls";
import { redirect } from "next/navigation";
import { AccountForm, LogoutButton } from "@/components/account-form";
import { currentSession } from "@/lib/security/auth";

export default async function AccountPage() {
  const session = await currentSession();
  if (!session) redirect("/auth/login");
  return (
    <section className="mx-auto max-w-3xl preferences space-y-4">
      <h1 className="text-2xl font-semibold">Account settings</h1>
      <p>{session.user.email}</p>
      <details>
        <summary>Password & security</summary>
        <AccountForm mode="change-password" />
      </details>
      <LogoutButton />
      <p>
        AI access ·{" "}
        {!aiEnabled()
          ? "External requests disabled"
          : process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY
            ? "Provider configured. Availability depends on quota."
            : "No provider key configured."}
      </p>
      <AccountDataControls />
    </section>
  );
}
