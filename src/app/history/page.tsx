"use client";
import { formatDate } from "@/components/workspace-format";
import Link from "next/link";
import { PageControls, usePaged } from "@/components/paged-records";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import Loading from "../loading";
import {
  Search,
  ExternalLink,
  Calendar,
  Building2,
  UserCircle2,
} from "lucide-react";

export default function HistoryPage() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const pageData = usePaged<{
    id: string;
    jobTitle: string | null;
    company: string | null;
    recruiterName: string | null;
    recruiterEmail: string | null;
    matchScore: number | null;
    createdAt: string;
    emailSubject: string | null;
    emailBody: string | null;
    linkedinDm: string | null;
    gmailDraftCreated: boolean;
  }>("/api/history", "history", { q: submitted });
  const { rows: history, loading } = pageData;
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(query.trim());
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Outreach history</h1>
        <Link
          className="underline"
          href="/api/history/export"
          prefetch={false}
          download
        >
          Export applications (CSV)
        </Link>
        <p className="text-muted-foreground mt-2">
          View your past job analyses and generated outreach.
        </p>
      </div>

      <div className="flex items-center gap-2 max-w-md">
        <form onSubmit={handleSearch} className="flex-1 flex gap-2">
          <Input
            aria-label="Search records"
            placeholder="Search by role, company, or recruiter..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            aria-label="Search outreach"
            type="submit"
            variant="secondary"
          >
            <Search className="h-4 w-4" />
          </Button>
        </form>
      </div>

      {loading ? (
        <Loading label="Loading outreach…" />
      ) : pageData.error ? null : history.length === 0 ? (
        <div className="text-center p-12 border border-dashed rounded-lg text-muted-foreground">
          No history found. Try generating a new outreach!
        </div>
      ) : (
        <div className="grid gap-4">
          {history.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4 sm:p-6 flex flex-col sm:flex-row gap-4 justify-between sm:items-center">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-lg">
                      <Link href={"/history/" + item.id}>
                        {item.jobTitle || "Unknown Role"}
                      </Link>
                    </h3>
                    <Badge
                      variant={
                        (item.matchScore ?? 0) >= 70 ? "default" : "secondary"
                      }
                    >
                      {item.matchScore}% Match
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Building2 className="h-4 w-4" />{" "}
                      {item.company || "Unknown Company"}
                    </span>
                    <span className="flex items-center gap-1">
                      <UserCircle2 className="h-4 w-4" />{" "}
                      {item.recruiterName || "Unknown Recruiter"}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-4 w-4" />{" "}
                      {formatDate(item.createdAt)}
                    </span>
                  </div>
                </div>

                <Dialog>
                  <DialogTrigger render={<Button variant="outline" />}>
                    <ExternalLink className="mr-2 h-4 w-4" /> View details
                  </DialogTrigger>
                  <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Outreach Details</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-6 py-4">
                      <div className="space-y-2">
                        <h4 className="font-semibold text-sm">
                          Recruiter Email
                        </h4>
                        <div className="p-2 bg-muted rounded text-sm">
                          {item.recruiterEmail || "Not provided"}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <h4 className="font-semibold text-sm">
                          Generated Email Subject
                        </h4>
                        <div className="p-2 bg-muted rounded text-sm">
                          {item.emailSubject}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <h4 className="font-semibold text-sm">
                          Generated Email Body
                        </h4>
                        <div className="p-3 bg-muted rounded text-sm whitespace-pre-wrap font-mono">
                          {item.emailBody}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <h4 className="font-semibold text-sm">
                          Generated LinkedIn DM
                        </h4>
                        <div className="p-3 bg-muted rounded text-sm whitespace-pre-wrap font-mono">
                          {item.linkedinDm}
                        </div>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <PageControls data={pageData} />
    </div>
  );
}
