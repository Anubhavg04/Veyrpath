import { notFound } from "next/navigation";
import { AccountForm } from "@/components/account-form";

export default async function AuthenticationPage({ params, searchParams }: {
  params: Promise<{ mode: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { mode } = await params;
  if (mode !== "login" && mode !== "register" && mode !== "recover" && mode !== "reset") notFound();
  const token = mode === "reset" ? (await searchParams).token : undefined;
  return <AccountForm mode={mode} token={token} />;
}
