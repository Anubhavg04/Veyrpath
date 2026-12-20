"use client";
import { formatDateTime } from "@/components/workspace-format";
import Loading from "../../loading";
import { PageControls, usePaged } from "@/components/paged-records";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Calendar,
  Check,
  Clock,
  MapPin,
  Building2,
  ExternalLink,
  AlertCircle,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

type FilterType = "all" | "today" | "upcoming" | "overdue" | "completed";

type FollowUp = {
  id: string;
  title: string;
  description?: string | null;
  dueDate: string;
  status: "PENDING" | "COMPLETED" | "CANCELLED";

  application: {
    id: string;
    jobTitle: string;
    location?: string | null;
    workMode?: string | null;

    company?: {
      id: string;
      name: string;
    } | null;

    contact?: {
      id: string;
      name: string;
      designation?: string | null;
      email?: string | null;
    } | null;
  };
};

function FollowUpsContent() {
  const searchParams = useSearchParams();

  const [filter, setFilter] = useState<FilterType>(() => {
    const urlFilter = searchParams.get("filter");

    if (
      urlFilter === "today" ||
      urlFilter === "upcoming" ||
      urlFilter === "overdue" ||
      urlFilter === "completed"
    ) {
      return urlFilter;
    }

    return "all";
  });

  const pageData = usePaged<FollowUp>("/api/crm/follow-ups", "followUps", {
    filter,
    start: String(new Date().setHours(0, 0, 0, 0)),
    end: String(new Date().setHours(24, 0, 0, 0)),
  });
  const { rows: followUps, loading } = pageData;

  async function completeFollowUp(id: string) {
    try {
      const followUp = followUps.find((item) => item.id === id);

      if (!followUp) return;

      const response = await fetch(
        `/api/crm/${followUp.application.id}/follow-ups`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            followUpId: id,
            status: "COMPLETED",
          }),
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to complete follow-up.");
      }

      toast.success("Follow-up completed.");
      pageData.refresh();
    } catch (error) {
      console.error("Complete follow-up error:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to complete follow-up.",
      );
    }
  }

  function isOverdue(followUp: FollowUp) {
    return (
      followUp.status === "PENDING" &&
      new Date(followUp.dueDate).getTime() < new Date().setHours(0, 0, 0, 0)
    );
  }

  const filterOptions: {
    id: FilterType;
    label: string;
  }[] = [
    { id: "all", label: "All" },
    { id: "today", label: "Today" },
    { id: "upcoming", label: "Upcoming" },
    { id: "overdue", label: "Overdue" },
    { id: "completed", label: "Completed" },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Follow-ups</h1>

          <p className="mt-2 text-muted-foreground">
            Keep track of recruiter follow-ups and application reminders.
          </p>
        </div>

        <Link href="/opportunity" className="cta">
          <ExternalLink className="mr-2 h-4 w-4" />
          New opportunity
        </Link>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-wrap gap-2">
            {filterOptions.map((item) => (
              <Button
                key={item.id}
                variant={filter === item.id ? "default" : "outline"}
                size="sm"
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      {loading ? (
        <Loading label="Loading follow-ups…" />
      ) : pageData.error ? null : followUps.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-20 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
              <Calendar className="h-6 w-6 text-muted-foreground" />
            </div>

            <h2 className="mt-4 text-lg font-semibold">No follow-ups found</h2>

            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {filter === "all"
                ? "You don't have any follow-ups yet. Add one from an application."
                : `There are no ${filter} follow-ups right now.`}
            </p>

            <Link
              href="/crm"
              className="mt-5 inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-sm hover:bg-accent hover:text-accent-foreground"
            >
              View applications
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="records space-y-4">
          {followUps.map((followUp) => {
            const overdue = isOverdue(followUp);

            return (
              <Card
                key={followUp.id}
                className={overdue ? "border-destructive/40" : ""}
              >
                <CardContent className="p-5">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    {/* Left */}
                    <div className="min-w-0 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold">
                          {followUp.title}
                        </h2>

                        {followUp.status === "COMPLETED" && (
                          <Badge>Completed</Badge>
                        )}

                        {followUp.status === "PENDING" && overdue && (
                          <Badge variant="destructive">Overdue</Badge>
                        )}

                        {followUp.status === "PENDING" && !overdue && (
                          <Badge variant="outline">Pending</Badge>
                        )}

                        {followUp.status === "CANCELLED" && (
                          <Badge variant="secondary">Cancelled</Badge>
                        )}
                      </div>

                      {/* Application */}
                      <div>
                        <Link
                          href={`/crm/${followUp.application.id}`}
                          className="font-medium hover:underline"
                        >
                          {followUp.application.jobTitle}
                        </Link>
                      </div>

                      {/* Company / location */}
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="h-4 w-4" />
                          {followUp.application.company?.name ||
                            "Unknown Company"}
                        </span>

                        {followUp.application.location && (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-4 w-4" />
                            {followUp.application.location}
                          </span>
                        )}
                      </div>

                      {/* Contact */}
                      {followUp.application.contact && (
                        <div className="text-sm text-muted-foreground">
                          Recruiter:{" "}
                          <span className="font-medium text-foreground">
                            {followUp.application.contact.name}
                          </span>
                          {followUp.application.contact.designation && (
                            <> · {followUp.application.contact.designation}</>
                          )}
                        </div>
                      )}

                      {/* Description */}
                      {followUp.description && (
                        <p className="max-w-3xl text-sm text-muted-foreground">
                          {followUp.description}
                        </p>
                      )}

                      {/* Due */}
                      <div
                        className={`inline-flex items-center gap-2 text-sm ${
                          overdue
                            ? "font-medium text-destructive"
                            : "text-muted-foreground"
                        }`}
                      >
                        {overdue ? (
                          <AlertCircle className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}

                        <span>Due {formatDateTime(followUp.dueDate)}</span>
                      </div>
                    </div>

                    {/* Right */}
                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
                      <Link
                        href={`/crm/${followUp.application.id}`}
                        className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-sm hover:bg-accent hover:text-accent-foreground"
                      >
                        View application
                      </Link>

                      {followUp.status === "PENDING" && (
                        <Button onClick={() => completeFollowUp(followUp.id)}>
                          <Check className="mr-2 h-4 w-4" />
                          Complete
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <PageControls data={pageData} />
    </div>
  );
}
export default function FollowUpsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <FollowUpsContent />
    </Suspense>
  );
}
