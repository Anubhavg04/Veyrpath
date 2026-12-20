"use client";
import { formatDate,statusLabel as getStatusLabel } from "@/components/workspace-format";
import { useRouter } from "next/navigation";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Mail,
  MapPin,
  Phone,
  ExternalLink,
  BriefcaseBusiness,
  CalendarDays,
  Pencil,
  Trash2,
  Plus,
  UserRound,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

type Application = {
  id: string;
  jobTitle: string;
  status: string;
  matchScore?: number | null;
  location?: string | null;
  company?: {
    id: string;
    name: string;
  } | null;
};

type Activity = {
  id: string;
  title: string;
  description?: string | null;
  activityDate: string;
};

type Contact = {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  title?: string | null;
  linkedinUrl?: string | null;
  location?: string | null;
  notes?: string | null;

  company?: {
    id: string;
    name: string;
    location?: string | null;
    website?: string | null;
  } | null;

  applications?: Application[];
  activities?: Activity[];
};



export default function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [contact, setContact] = useState<Contact | null>(null);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editingNotes, setEditingNotes] = useState(false);
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const loadContact = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`/api/crm/contacts/${id}`, {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error || "Failed to load contact"
          );
        }

        setContact(data.contact);
        setNotes(data.contact.notes || "");
      } catch (err) {
        console.error("Load contact error:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Failed to load contact"
        );
      } finally {
        setLoading(false);
      }
    };

    loadContact();
  }, [id]);

  const handleSaveNotes = async () => {
    if (!contact) return;

    setSavingNotes(true);

    try {
      const response = await fetch(
        `/api/crm/contacts/${contact.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            notes,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Failed to save notes"
        );
      }

      setContact(data.contact);
      setNotes(data.contact.notes || "");
      setEditingNotes(false);
    } catch (err) {
      console.error("Save notes error:", err);

      alert(
        err instanceof Error
          ? err.message
          : "Failed to save notes"
      );
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDelete = async () => {
    if (!contact) return;

    const confirmed = window.confirm(
      `Delete ${contact.name}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeleting(true);

    try {
      const response = await fetch(
        `/api/crm/contacts/${contact.id}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Failed to delete contact"
        );
      }

      router.push("/crm/contacts");
    } catch (err) {
      console.error("Delete contact error:", err);

      alert(
        err instanceof Error
          ? err.message
          : "Failed to delete contact"
      );

      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <main className="mx-auto max-w-6xl px-6 py-8">
          <div className="h-5 w-36 animate-pulse rounded bg-muted" />

          <div className="mt-6 h-40 animate-pulse rounded-xl border bg-muted/40" />

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <div className="h-80 animate-pulse rounded-xl border bg-muted/40 lg:col-span-2" />
            <div className="h-80 animate-pulse rounded-xl border bg-muted/40" />
          </div>
        </main>
      </div>
    );
  }

  if (error || !contact) {
    return (
      <div className="min-h-screen bg-background">
        <main className="mx-auto max-w-6xl px-6 py-8">
          <Link
            href="/crm/contacts"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to contacts
          </Link>

          <div className="mt-8 rounded-xl border p-10 text-center">
            <UserRound className="mx-auto h-10 w-10 text-muted-foreground" />

            <h1 className="mt-4 text-xl font-semibold">
              Contact not found
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
              {error ||
                "The requested contact could not be found."}
            </p>

            <Link
              href="/crm/contacts"
              className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Back to contacts
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const applications = contact.applications || [];
  const activities = contact.activities || [];

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-6xl px-6 py-8">

        {/* Back */}
        <Link
          href="/crm/contacts"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to contacts
        </Link>

        {/* Header */}
        <Card className="mt-6">
          <CardContent className="p-6">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">

              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-muted">
                  <UserRound className="h-8 w-8 text-muted-foreground" />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl font-bold tracking-tight">
                      {contact.name}
                    </h1>

                    {contact.title && (
                      <Badge variant="secondary">
                        {contact.title}
                      </Badge>
                    )}
                  </div>

                  {contact.company && (
                    <Link
                      href={`/crm/companies/${contact.company.id}`}
                      className="mt-2 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                    >
                      <Building2 className="h-4 w-4" />
                      {contact.company.name}
                    </Link>
                  )}

                  {contact.location && (
                    <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin className="h-4 w-4" />
                      {contact.location}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">

                {contact.email && (
                  <a
                    href={`mailto:${contact.email}`}
                    className="inline-flex h-10 items-center justify-center rounded-md border bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
                  >
                    <Mail className="mr-2 h-4 w-4" />
                    Email
                  </a>
                )}

                {contact.linkedinUrl && (
                  <a
                    href={contact.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center justify-center rounded-md border bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
                  >
                    <ExternalLink className="mr-2 h-4 w-4" />
                    LinkedIn
                  </a>
                )}

                {contact.phone && (
                  <a
                    href={`tel:${contact.phone}`}
                    className="inline-flex h-10 items-center justify-center rounded-md border bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
                  >
                    <Phone className="mr-2 h-4 w-4" />
                    Call
                  </a>
                )}

                <Link
                  href={`/crm/contacts/${contact.id}/edit`}
                  className="inline-flex h-10 items-center justify-center rounded-md border bg-background px-4 text-sm font-medium shadow-sm hover:bg-accent"
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit
                </Link>

              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main */}
        <div className="mt-6 grid gap-6 lg:grid-cols-3">

          {/* LEFT */}
          <div className="space-y-6 lg:col-span-2">

            {/* Contact Information */}
            <Card>
              <CardHeader>
                <CardTitle>
                  Contact Information
                </CardTitle>
              </CardHeader>

              <CardContent>
                <div className="grid gap-5 sm:grid-cols-2">

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Full Name
                    </p>
                    <p className="mt-1 font-medium">
                      {contact.name}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Role
                    </p>
                    <p className="mt-1 font-medium">
                      {contact.title || "Not available"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Email
                    </p>

                    {contact.email ? (
                      <a
                        href={`mailto:${contact.email}`}
                        className="mt-1 block break-all text-sm hover:underline"
                      >
                        {contact.email}
                      </a>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Not available
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Phone
                    </p>

                    {contact.phone ? (
                      <a
                        href={`tel:${contact.phone}`}
                        className="mt-1 block text-sm hover:underline"
                      >
                        {contact.phone}
                      </a>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Not available
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Location
                    </p>

                    <p className="mt-1 text-sm">
                      {contact.location ||
                        "Not available"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Company
                    </p>

                    {contact.company ? (
                      <Link
                        href={`/crm/companies/${contact.company.id}`}
                        className="mt-1 block text-sm hover:underline"
                      >
                        {contact.company.name}
                      </Link>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Not associated
                      </p>
                    )}
                  </div>

                </div>
              </CardContent>
            </Card>

            {/* Applications */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>
                      Applications
                    </CardTitle>

                    <p className="mt-1 text-sm text-muted-foreground">
                      Jobs associated with this contact.
                    </p>
                  </div>

                  <Badge variant="secondary">
                    {applications.length}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent>
                {applications.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center">
                    <BriefcaseBusiness className="mx-auto h-8 w-8 text-muted-foreground" />

                    <p className="mt-3 font-medium">
                      No applications yet
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                      Applications connected to this recruiter will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {applications.map(
                      (application) => (
                        <div
                          key={application.id}
                          className="flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-medium">
                                {application.jobTitle}
                              </h3>

                              <Badge variant="secondary">
                                {getStatusLabel(
                                  application.status
                                )}
                              </Badge>

                              {application.matchScore !==
                                null &&
                                application.matchScore !==
                                  undefined && (
                                  <Badge variant="outline">
                                    {
                                      application.matchScore
                                    }
                                    % Match
                                  </Badge>
                                )}
                            </div>

                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">

                              {application.company?.name && (
                                <span className="inline-flex items-center gap-1">
                                  <Building2 className="h-3.5 w-3.5" />
                                  {application.company.name}
                                </span>
                              )}

                              {application.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {application.location}
                                </span>
                              )}

                            </div>
                          </div>

                          <Link
                            href={`/crm/${application.id}`}
                            className="inline-flex h-9 items-center justify-center rounded-md border px-3 text-sm font-medium hover:bg-accent"
                          >
                            View application
                            <ExternalLink className="ml-2 h-4 w-4" />
                          </Link>
                        </div>
                      )
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Activity */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>
                      Activity timeline
                    </CardTitle>

                    <p className="mt-1 text-sm text-muted-foreground">
                      Recent activity involving this contact.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add activity
                  </Button>
                </div>
              </CardHeader>

              <CardContent>
                {activities.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center">
                    <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground" />

                    <p className="mt-3 font-medium">
                      No activity yet
                    </p>

                    <p className="mt-1 text-sm text-muted-foreground">
                      Calls, emails and messages will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {activities.map(
                      (activity) => (
                        <div
                          key={activity.id}
                          className="flex gap-4"
                        >
                          <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                            <CalendarDays className="h-4 w-4" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-3">
                              <p className="font-medium">
                                {activity.title}
                              </p>

                              <span className="text-xs text-muted-foreground">
                                {formatDate(
                                  activity.activityDate
                                )}
                              </span>
                            </div>

                            {activity.description && (
                              <p className="mt-1 text-sm text-muted-foreground">
                                {activity.description}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* RIGHT */}
          <div className="space-y-6">

            {/* Company */}
            <Card>
              <CardHeader>
                <CardTitle>
                  Company
                </CardTitle>
              </CardHeader>

              <CardContent>
                {contact.company ? (
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                        <Building2 className="h-5 w-5" />
                      </div>

                      <div>
                        <Link
                          href={`/crm/companies/${contact.company.id}`}
                          className="font-medium hover:underline"
                        >
                          {contact.company.name}
                        </Link>

                        {contact.company.location && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {contact.company.location}
                          </p>
                        )}
                      </div>
                    </div>

                    {contact.company.website && (
                      <a
                        href={contact.company.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
                      >
                        Visit company website
                        <ExternalLink className="ml-1 h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No company associated.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Notes */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>
                    Notes
                  </CardTitle>

                  {!editingNotes && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setEditingNotes(true)
                      }
                    >
                      <Pencil className="mr-2 h-4 w-4" />
                      Edit
                    </Button>
                  )}
                </div>
              </CardHeader>

              <CardContent>
                {editingNotes ? (
                  <div className="space-y-3">
                    <Input
                      value={notes}
                      onChange={(event) =>
                        setNotes(event.target.value)
                      }
                      placeholder="Add notes about this contact..."
                    />

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setNotes(
                            contact.notes || ""
                          );
                          setEditingNotes(false);
                        }}
                        disabled={savingNotes}
                      >
                        Cancel
                      </Button>

                      <Button
                        type="button"
                        onClick={handleSaveNotes}
                        disabled={savingNotes}
                      >
                        {savingNotes
                          ? "Saving…"
                          : "Save Notes"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {contact.notes ||
                      "No notes added."}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Actions */}
            <Card>
              <CardHeader>
                <CardTitle>
                  Contact Actions
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-3">

                {contact.email && (
                  <a
                    href={`mailto:${contact.email}`}
                    className="inline-flex h-10 w-full items-center justify-start rounded-md border px-4 text-sm font-medium hover:bg-accent"
                  >
                    <Mail className="mr-3 h-4 w-4" />
                    Send email
                  </a>
                )}

                {contact.linkedinUrl && (
                  <a
                    href={contact.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 w-full items-center justify-start rounded-md border px-4 text-sm font-medium hover:bg-accent"
                  >
                    <ExternalLink className="mr-3 h-4 w-4" />
                    Open LinkedIn
                  </a>
                )}

                {contact.phone && (
                  <a
                    href={`tel:${contact.phone}`}
                    className="inline-flex h-10 w-full items-center justify-start rounded-md border px-4 text-sm font-medium hover:bg-accent"
                  >
                    <Phone className="mr-3 h-4 w-4" />
                    Call contact
                  </a>
                )}

                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start text-destructive hover:text-destructive"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  <Trash2 className="mr-3 h-4 w-4" />
                  {deleting
                    ? "Deleting..."
                    : "Delete Contact"}
                </Button>

              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}