"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Loading from "../loading";
import { Mail, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<{
    connected: boolean;
    email?: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/gmail/connection", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setConnection(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          toast.error("Failed to fetch connection status");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/gmail/connection", { method: "DELETE" });
      if (!res.ok) throw new Error();
      const result = await res.json();
      setConnection({ connected: false });
      if (result.warning) toast.warning(result.warning);
      else toast.success("Disconnected from Gmail");
    } catch {
      toast.error("Failed to disconnect");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Gmail</h1>
        <p className="text-muted-foreground mt-2">
          Manage the account used to create email drafts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Draft connection</CardTitle>
          <CardDescription>
            Connect your Gmail account to allow Veyrpath to create drafts.
            Emails will never be sent automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Loading label="Checking Gmail connection…" />
          ) : connection?.connected ? (
            <div className="flex items-center justify-between p-4 border rounded-lg bg-muted/20">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-6 w-6 text-green-500" />
                <div>
                  <p className="font-medium">Gmail Connected</p>
                  <p className="text-sm text-muted-foreground">
                    {connection.email}
                  </p>
                </div>
              </div>
              <Button variant="outline" onClick={handleDisconnect}>
                Disconnect
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-8 border border-dashed rounded-lg space-y-4">
              <AlertCircle className="h-8 w-8 text-muted-foreground" />
              <p className="text-center text-muted-foreground max-w-sm">
                No Gmail account connected. Connect one to generate email drafts
                directly in your inbox.
              </p>
              <Button
                nativeButton={false}
                render={<a href="/api/auth/google" />}
              >
                <Mail className="mr-2 h-4 w-4" /> Connect Gmail
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
