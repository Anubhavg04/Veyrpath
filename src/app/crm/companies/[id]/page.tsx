"use client";
import { formatDate,statusLabel as getStatusLabel } from "@/components/workspace-format";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import {
    ArrowLeft,
    Building2,
    BriefcaseBusiness,
    Users,
    MapPin,
    Globe,
    Mail,
    Phone,
    ExternalLink,
    Clock3,
    CalendarDays,
    StickyNote,
    Plus,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

// ==================================================
// Types
// ==================================================

type Contact = {
    id: string;
    name: string;
    designation?: string | null;
    email?: string | null;
    linkedinUrl?: string | null;
    phone?: string | null;
    notes?: string | null;
};

type Activity = {
    id: string;
    type: string;
    title: string;
    description?: string | null;
    activityDate: string;
};

type FollowUp = {
    id: string;
    title: string;
    description?: string | null;
    dueDate: string;
    status: string;
};

type Application = {
    id: string;
    jobTitle: string;
    jobUrl?: string | null;
    location?: string | null;
    workMode?: string | null;
    experienceRequirement?: string | null;
    requiredSkills?: string | null;
    preferredSkills?: string | null;
    status: string;
    matchScore?: number | null;
    appliedAt?: string | null;
    repliedAt?: string | null;
    interviewAt?: string | null;
    offerAt?: string | null;
    createdAt: string;
    updatedAt: string;

    contact?: Contact | null;

    resume?: {
        id: string;
        name: string;
    } | null;

    activities?: Activity[];
    followUps?: FollowUp[];
};

type Company = {
    id: string;
    name: string;
    website?: string | null;
    industry?: string | null;
    location?: string | null;
    description?: string | null;
    notes?: string | null;

    createdAt: string;
    updatedAt: string;

    contacts: Contact[];
    applications: Application[];
};

// ==================================================
// Helpers
// ==================================================



function getStatusClass(status: string) {
    switch (status) {
        case "APPLIED":
            return "bg-blue-50 text-blue-700 border-blue-200";

        case "REPLIED":
            return "bg-purple-50 text-purple-700 border-purple-200";

        case "INTERVIEW":
            return "bg-amber-50 text-amber-700 border-amber-200";

        case "OFFER":
            return "bg-green-50 text-green-700 border-green-200";

        case "REJECTED":
            return "bg-red-50 text-red-700 border-red-200";

        case "WITHDRAWN":
            return "bg-gray-100 text-gray-600 border-gray-200";

        case "CONTACTED":
            return "bg-indigo-50 text-indigo-700 border-indigo-200";

        default:
            return "bg-gray-50 text-gray-700 border-gray-200";
    }
}

// ==================================================
// Page
// ==================================================

export default function CompanyDetailPage() {
    const [company, setCompany] = useState<Company | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [showNoteForm, setShowNoteForm] = useState(false);
    const [noteText, setNoteText] = useState("");
    const [savingNote, setSavingNote] = useState(false);

    const { id: companyId } = useParams<{ id: string }>();

    // --------------------------------------------------
    // Get ID from browser URL
    // --------------------------------------------------

    useEffect(() => {
        if (!companyId) return;

        const fetchCompany = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `/api/crm/companies/${companyId}`,
                    {
                        cache: "no-store",
                    }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.error ||
                            "Failed to fetch company"
                    );
                }

                setCompany(data.company);
            } catch (err) {
                console.error(err);

                setError(
                    err instanceof Error
                        ? err.message
                        : "Failed to load company"
                );
            } finally {
                setLoading(false);
            }
        };

        fetchCompany();
    }, [companyId]);

    const saveCompanyNote = async () => {
    if (!companyId || !company) return;

    try {
        setSavingNote(true);

        const response = await fetch(
            `/api/crm/companies/${companyId}`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    notes: noteText,
                }),
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(
                data.error || "Failed to save note"
            );
        }

        setCompany((prev) =>
            prev
                ? {
                      ...prev,
                      notes: data.company.notes,
                  }
                : prev
        );
        setNoteText("");
        setShowNoteForm(false);
    } catch (error) {
        console.error("Save company note error:", error);
        alert(
            error instanceof Error
                ? error.message
                : "Failed to save note"
        );
    } finally {
        setSavingNote(false);
    }
    };

    // --------------------------------------------------
    // Stats
    // --------------------------------------------------

    const stats = useMemo(() => {
        if (!company) {
            return {
                applications: 0,
                active: 0,
                interviews: 0,
                offers: 0,
                contacts: 0,
            };
        }

        const activeStatuses = [
            "NEW",
            "SHORTLISTED",
            "CONTACTED",
            "APPLIED",
            "REPLIED",
            "INTERVIEW",
        ];

        return {
            applications: company.applications.length,

            active: company.applications.filter((app) =>
                activeStatuses.includes(app.status)
            ).length,

            interviews: company.applications.filter(
                (app) => app.status === "INTERVIEW"
            ).length,

            offers: company.applications.filter(
                (app) => app.status === "OFFER"
            ).length,

            contacts: company.contacts.length,
        };
    }, [company]);

    // ==================================================
    // Loading
    // ==================================================

    if (loading) {
        return (
            <main className="min-h-screen bg-background">
                <div className="mx-auto max-w-6xl px-6 py-8">
                    <div className="mb-8 h-5 w-40 animate-pulse rounded bg-muted" />

                    <div className="mb-6 h-32 animate-pulse rounded-xl border bg-muted/30" />

                    <div className="grid gap-6 lg:grid-cols-3">
                        <div className="h-72 animate-pulse rounded-xl border bg-muted/30 lg:col-span-2" />
                        <div className="h-72 animate-pulse rounded-xl border bg-muted/30" />
                    </div>
                </div>
            </main>
        );
    }

    // ==================================================
    // Error
    // ==================================================

    if (error || !company) {
        return (
            <main className="min-h-screen bg-background">
                <div className="mx-auto max-w-6xl px-6 py-8">
                    <Link
                        href="/crm/companies"
                        className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to companies
                    </Link>

                    <Card>
                        <CardContent className="flex min-h-60 flex-col items-center justify-center text-center">
                            <Building2 className="mb-4 h-10 w-10 text-muted-foreground" />

                            <h1 className="text-xl font-semibold">
                                Company not found
                            </h1>

                            <p className="mt-2 text-sm text-muted-foreground">
                                {error ||
                                    "This company could not be found."}
                            </p>

                            <Button className="mt-5">
                                <Link href="/crm/companies">
                                    Back to companies
                                </Link>
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </main>
        );
    }

    // ==================================================
    // Main UI
    // ==================================================

    return (
        <main className="min-h-screen bg-background">
            <div className="mx-auto max-w-6xl px-6 py-8">
                {/* Back */}
                <Link
                    href="/crm/companies"
                    className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to companies
                </Link>

                {/* ==================================================
                    Company Header
                ================================================== */}

                <Card className="mb-6">
                    <CardContent className="p-6">
                        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
                            <div className="flex gap-4">
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-muted">
                                    <Building2 className="h-7 w-7" />
                                </div>

                                <div>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <h1 className="text-2xl font-semibold">
                                            {company.name}
                                        </h1>

                                        {company.industry && (
                                            <Badge variant="outline">
                                                {company.industry}
                                            </Badge>
                                        )}
                                    </div>

                                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                                        {company.location && (
                                            <span className="flex items-center gap-1.5">
                                                <MapPin className="h-4 w-4" />
                                                {company.location}
                                            </span>
                                        )}

                                        {company.website && (
                                            <a
                                                href={
                                                    company.website.startsWith(
                                                        "http"
                                                    )
                                                        ? company.website
                                                        : `https://${company.website}`
                                                }
                                                target="_blank"
                                                rel="noreferrer"
                                                className="flex items-center gap-1.5 hover:text-foreground"
                                            >
                                                <Globe className="h-4 w-4" />
                                                Website
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        )}
                                    </div>

                                    {company.description && (
                                        <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
                                            {
                                                company.description
                                            }
                                        </p>
                                    )}
                                </div>
                            </div>

                            <Button nativeButton={false} render={<Link href="/opportunity" />}>
                                    <BriefcaseBusiness className="mr-2 h-4 w-4" />
                                    New opportunity
                                </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* ==================================================
                    Stats
                ================================================== */}

                <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <StatCard
                        label="Applications"
                        value={stats.applications}
                        icon={BriefcaseBusiness}
                    />

                    <StatCard
                        label="Active"
                        value={stats.active}
                        icon={Clock3}
                    />

                    <StatCard
                        label="Interviews"
                        value={stats.interviews}
                        icon={CalendarDays}
                    />

                    <StatCard
                        label="Contacts"
                        value={stats.contacts}
                        icon={Users}
                    />
                </div>

                {/* ==================================================
                    Main Grid
                ================================================== */}

                <div className="grid gap-6 lg:grid-cols-3">
                    {/* ==================================================
                        Applications
                    ================================================== */}

                    <Card className="lg:col-span-2">
                        <div className="border-b p-5">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="font-semibold">
                                        Applications
                                    </h2>

                                    <p className="mt-1 text-sm text-muted-foreground">
                                        Jobs you have tracked for this
                                        company.
                                    </p>
                                </div>

                                <Badge variant="secondary">
                                    {company.applications.length}
                                </Badge>
                            </div>
                        </div>

                        <CardContent className="p-4">
                            {company.applications.length === 0 ? (
                                <EmptyState
                                    icon={BriefcaseBusiness}
                                    title="No applications yet"
                                    description="Applications linked to this company will appear here."
                                />
                            ) : (
                                <div className="space-y-3">
                                    {company.applications.map(
                                        (application) => (
                                            <ApplicationCard
                                                key={
                                                    application.id
                                                }
                                                application={
                                                    application
                                                }
                                            />
                                        )
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* ==================================================
                        Contacts
                    ================================================== */}

                    <Card>
                        <div className="border-b p-5">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="font-semibold">
                                        Contacts
                                    </h2>

                                    <p className="mt-1 text-sm text-muted-foreground">
                                        Recruiters and HR contacts.
                                    </p>
                                </div>

                                <Badge variant="secondary">
                                    {company.contacts.length}
                                </Badge>
                            </div>
                        </div>

                        <CardContent className="p-4">
                            {company.contacts.length === 0 ? (
                                <EmptyState
                                    icon={Users}
                                    title="No contacts yet"
                                    description="Recruiters can be added later when their details are available."
                                />
                            ) : (
                                <div className="space-y-4">
                                    {company.contacts.map(
                                        (contact) => (
                                            <ContactCard
                                                key={contact.id}
                                                contact={contact}
                                            />
                                        )
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* ==================================================
                    Notes
                ================================================== */}

                <Card className="mt-6">
                    <div className="flex items-center justify-between border-b p-5">
                        <div className="flex items-center gap-2">
                            <StickyNote className="h-4 w-4" />
                            <div>
                                <h2 className="font-semibold">
                                    Company Notes
                                </h2>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    Keep important information about
                                    this company.
                                </p>
                            </div>
                        </div>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={()=>{
                                setNoteText(company.notes || "");
                                setShowNoteForm(true);
                            }}
                        >
                            <Plus className="mr-2 h-4 w-4" />
                            {company.notes ? "Edit Note" : "Add Note"}
                        </Button>
                    </div>

                    <CardContent className="p-5">
                        {showNoteForm ? (
                            <div className="space-y-3">
                                <textarea
                                    value={noteText}
                                    onChange={(e) =>
                                        setNoteText(e.target.value)
                                    }
                                    placeholder="Add notes about recruiters, hiring process, interview experience, etc."
                                    className="min-h-32 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                                />

                                <div className="flex justify-end gap-2">
                                    <Button
                                        variant="outline"
                                        onClick={() => {
                                            setShowNoteForm(false);
                                            setNoteText("");
                                        }}
                                        disabled={savingNote}
                                    >
                                        Cancel
                                    </Button>

                                    <Button
                                        onClick={saveCompanyNote}
                                        disabled={savingNote}
                                    >
                                        {savingNote
                                            ? "Saving…"
                                            : "Save Note"}
                                    </Button>
                                </div>
                            </div>
                        ) : company.notes ? (
                            <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                                {company.notes}
                            </p>
                        ) : (
                            <div className="py-6 text-center">
                                <StickyNote className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

                                <p className="text-sm font-medium">
                                    No company notes yet
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Add notes about recruiters, hiring process,
                                    interview experience, etc.
                                </p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* ==================================================
                    Company Metadata
                ================================================== */}

                <div className="mt-6 text-center text-xs text-muted-foreground">
                    Company added{" "}
                    {formatDate(company.createdAt)}
                </div>
            </div>
        </main>
    );
}

// ==================================================
// Stat Card
// ==================================================

function StatCard({
    label,
    value,
    icon: Icon,
}: {
    label: string;
    value: number;
    icon: React.ElementType;
}) {
    return (
        <Card>
            <CardContent className="flex items-center justify-between p-5">
                <div>
                    <p className="text-sm text-muted-foreground">
                        {label}
                    </p>

                    <p className="mt-1 text-2xl font-semibold">
                        {value}
                    </p>
                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                    <Icon className="h-5 w-5" />
                </div>
            </CardContent>
        </Card>
    );
}

// ==================================================
// Application Card
// ==================================================

function ApplicationCard({
    application,
}: {
    application: Application;
}) {
    return (
        <div className="rounded-xl border p-4 transition-colors hover:bg-muted/30">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium">
                            {application.jobTitle}
                        </h3>

                        <Badge
                            variant="outline"
                            className={getStatusClass(
                                application.status
                            )}
                        >
                            {getStatusLabel(
                                application.status
                            )}
                        </Badge>

                        {application.matchScore !==
                            null &&
                            application.matchScore !==
                                undefined && (
                                <Badge variant="secondary">
                                    {
                                        application.matchScore
                                    }
                                    % Match
                                </Badge>
                            )}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
                        {application.location && (
                            <span className="flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {application.location}
                            </span>
                        )}

                        {application.workMode && (
                            <span>
                                {application.workMode}
                            </span>
                        )}

                        {application.experienceRequirement && (
                            <span>
                                {
                                    application.experienceRequirement
                                }
                            </span>
                        )}
                    </div>

                    <div className="mt-3 text-xs text-muted-foreground">
                        Added{" "}
                        {formatDate(
                            application.createdAt
                        )}
                    </div>
                </div>

                <Link
                    href={`/crm/${application.id}`}
                    className="shrink-0"
                >
                    <Button
                        variant="outline"
                        size="sm"
                    >
                        View application
                        <ExternalLink className="ml-2 h-3.5 w-3.5" />
                    </Button>
                </Link>
            </div>

            {application.contact && (
                <div className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                    Contact:{" "}
                    <span className="font-medium text-foreground">
                        {application.contact.name}
                    </span>

                    {application.contact.email && (
                        <>
                            {" "}
                            ·{" "}
                            {
                                application.contact.email
                            }
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// ==================================================
// Contact Card
// ==================================================

function ContactCard({
    contact,
}: {
    contact: Contact;
}) {
    return (
        <div className="rounded-xl border p-4">
            <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Users className="h-4 w-4" />
                </div>

                <div className="min-w-0">
                    <h3 className="font-medium">
                        {contact.name}
                    </h3>

                    {contact.designation && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            {contact.designation}
                        </p>
                    )}
                </div>
            </div>

            <div className="mt-4 space-y-2">
                {contact.email && (
                    <a
                        href={`mailto:${contact.email}`}
                        className="flex items-center gap-2 break-all text-sm text-muted-foreground hover:text-foreground"
                    >
                        <Mail className="h-3.5 w-3.5 shrink-0" />
                        {contact.email}
                    </a>
                )}

                {contact.phone && (
                    <a
                        href={`tel:${contact.phone}`}
                        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                    >
                        <Phone className="h-3.5 w-3.5 shrink-0" />
                        {contact.phone}
                    </a>
                )}

                {contact.linkedinUrl && (
                    <a
                        href={contact.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                    >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        LinkedIn Profile
                    </a>
                )}
            </div>

            {contact.notes && (
                <div className="mt-4 border-t pt-3">
                    <p className="text-xs leading-5 text-muted-foreground">
                        {contact.notes}
                    </p>
                </div>
            )}
        </div>
    );
}

// ==================================================
// Empty State
// ==================================================

function EmptyState({
    icon: Icon,
    title,
    description,
}: {
    icon: React.ElementType;
    title: string;
    description: string;
}) {
    return (
        <div className="rounded-xl border border-dashed p-8 text-center">
            <Icon className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

            <p className="text-sm font-medium">
                {title}
            </p>

            <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                {description}
            </p>
        </div>
    );
}