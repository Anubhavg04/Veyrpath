import { notFound } from "next/navigation";
import { AccountForm } from "@/components/account-form";

export default async function AuthenticationPage({
  params,
}: {
  params: Promise<{ mode: string }>;
}) {
  const { mode } = await params;
  if (
    mode !== "login" &&
    mode !== "register" &&
    mode !== "recover" &&
    mode !== "reset" &&
    mode !== "verify"
  )
    notFound();
  return <AccountForm mode={mode} key={mode} />;
}
