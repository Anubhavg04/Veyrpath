"use client";
import {BusyMark} from "@/components/busy-mark";
import Loading from "@/app/loading";
import { formatDate,formatDateTime,statusLabel } from "@/components/workspace-format";
import { ApplicationOutcomes } from "@/components/application-outcomes";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
    ArrowLeft,
    BriefcaseBusiness,
    Building2,
    Calendar,
    Check,
    Clock3,
    ExternalLink,
    FileText,
    Mail,
    MapPin,
    MessageSquare,
    Pencil,
    Plus,
    UserRound,
    LinkIcon,
    Phone,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

type Status =
    | "NEW"
    | "SHORTLISTED"
    | "CONTACTED"
    | "APPLIED"
    | "REPLIED"
    | "INTERVIEW"
    | "OFFER"
    | "REJECTED"
    | "WITHDRAWN"
    | "NO_RESPONSE";

type Activity = {
    id: string;
    type: string;
    title: string;
    description?: string | null;
    activityDate: string;
    createdAt: string;

    contact?: {
        name: string;
        designation?: string | null;
    } | null;
};

type FollowUp = {
    id: string;
    title: string;
    description?: string | null;
    dueDate: string;
    status: "PENDING" | "COMPLETED" | "CANCELLED";
    completedAt?: string | null;
};

type Application = {
    id: string;

    jobTitle: string;
    jobUrl?: string | null;
    jobDescription?: string | null;

    location?: string | null;
    workMode?: string | null;
    experienceRequirement?: string | null;

    requiredSkills?: string | null;
    preferredSkills?: string | null;

    status: Status;
    matchScore?: number | null;
    priority?: number;

    outreachSentAt?:string|null;
    appliedAt?: string | null;
    repliedAt?: string | null;
    interviewAt?: string | null;
    offerAt?: string | null;
    closedAt?: string | null;

    notes?: string | null;

    createdAt: string;
    updatedAt: string;

    company?: {
        id: string;
        name: string;
        website?: string | null;
        industry?: string | null;
        location?: string | null;
        description?: string | null;
        notes?: string | null;
    } | null;

    contact?: {
        id: string;
        name: string;
        designation?: string | null;
        email?: string | null;
        linkedinUrl?: string | null;
        phone?: string | null;
        notes?: string | null;
    } | null;

    resume?: {
        id: string;
        name: string;
    } | null;

    activities?: Activity[];
    followUps?: FollowUp[];
    outreachId?: string | null;
    resumeVersionName?: string | null;
};

const statusConfig: Record<
    Status,
    {
        label: string;
        className: string;
    }
> = {
    NEW: {
        label: "New",
        className: "bg-slate-100 text-slate-700",
    },
    SHORTLISTED: {
        label: "Shortlisted",
        className: "bg-blue-100 text-blue-700",
    },
    CONTACTED: {
        label: "Contacted",
        className: "bg-purple-100 text-purple-700",
    },
    APPLIED: {
        label: "Applied",
        className: "bg-indigo-100 text-indigo-700",
    },
    REPLIED: {
        label: "Replied",
        className: "bg-cyan-100 text-cyan-700",
    },
    INTERVIEW: {
        label: "Interview",
        className: "bg-amber-100 text-amber-700",
    },
    OFFER: {
        label: "Offer",
        className: "bg-green-100 text-green-700",
    },
    REJECTED: {
        label: "Rejected",
        className: "bg-red-100 text-red-700",
    },
    WITHDRAWN: {
        label: "Withdrawn",
        className: "bg-gray-100 text-gray-700",
    },
    NO_RESPONSE: {
        label: "No response",
        className: "bg-orange-100 text-orange-700",
    },
};

const activityIcons: Record<string, React.ReactNode> = {
    NOTE: <MessageSquare className="h-4 w-4" />,
    EMAIL: <Mail className="h-4 w-4" />,
    LINKEDIN: <LinkIcon className="h-4 w-4" />,
    APPLICATION: <BriefcaseBusiness className="h-4 w-4" />,
    FOLLOW_UP: <Clock3 className="h-4 w-4" />,
    REPLY: <MessageSquare className="h-4 w-4" />,
    INTERVIEW: <Calendar className="h-4 w-4" />,
    OFFER: <Check className="h-4 w-4" />,
    REJECTION: <MessageSquare className="h-4 w-4" />,
    STATUS_CHANGE: <Pencil className="h-4 w-4" />,
};

export default function ApplicationDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const [application, setApplication] =
        useState<Application | null>(null);

    const [loading, setLoading] = useState(true);
    const [savingStatus, setSavingStatus] = useState(false);
    const [savingNote, setSavingNote] = useState(false);
    const [savingFollowUp, setSavingFollowUp] = useState(false);
    const [showActivityForm, setShowActivityForm] = useState(false);
    const [savingActivity, setSavingActivity] = useState(false);

    const [activityType, setActivityType] = useState("NOTE");
    const [activityTitle, setActivityTitle] = useState("");
    const [activityDescription, setActivityDescription] = useState("");
    const [activityDate, setActivityDate] = useState("");

    const [note, setNote] = useState("");
    const [showNoteBox, setShowNoteBox] =
        useState(false);

    const [showFollowUpForm, setShowFollowUpForm] =
        useState(false);
    const [followUpTitle, setFollowUpTitle] = useState("");
    const [followUpDescription, setFollowUpDescription] = useState("");
    const [followUpDueDate, setFollowUpDueDate] = useState("");

    const [applicationId, setApplicationId] =
        useState<string>("");

    const [inspectOutcomes, inspect] = useState(false);
    useEffect(() => {
        let active=true;
        params.then(({ id }) => {
            if(!active)return;
            if(!window.location.hash)window.scrollTo({top:0,behavior:"instant"});
            if(window.location.hash==="#schedule")setShowFollowUpForm(true);
            setApplicationId(id);
            fetchApplication(id);
        });
        return ()=>{active=false};
    }, [params]);

    useEffect(()=>{
        if(!loading && window.location.hash==="#schedule"){
            document.getElementById("schedule")?.scrollIntoView({block:"start"});
        }
    },[loading]);

    async function fetchApplication(id: string) {
        try {


            const response = await fetch(
                `/api/crm/${id}`
            );

            if (!response.ok) {
                throw new Error(
                    "Failed to fetch application"
                );
            }

            const data = await response.json();

            if (data.success) {
                setApplication(
                    data.application
                );

                setNote(
                    data.application?.notes || ""
                );
            } else {
                throw new Error(
                    data.error ||
                    "Application not found"
                );
            }
        } catch (error) {
            console.error(
                "Application detail error:",
                error
            );

            toast.error(
                "Failed to load application."
            );
        } finally {
            setLoading(false);
        }
    }

    async function updateStatus(
        newStatus: string
    ) {
        if (!application || !applicationId)
            return;

        setSavingStatus(true);

        try {
            const response = await fetch(
                `/api/crm/${applicationId}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type":
                            "application/json",
                    },
                    body: JSON.stringify({
                        status: newStatus,
                    }),
                }
            );

            const data =
                await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error ||
                    "Failed to update status"
                );
            }

            setApplication(
                (current) =>
                    current
                        ? {
                            ...current,
                            status:
                                newStatus as Status,
                        }
                        : current
            );

            toast.success(
                "Application status updated."
            );

            await fetchApplication(
                applicationId
            );
        } catch (error) {
            console.error(
                "Status update error:",
                error
            );

            toast.error(
                "Failed to update status."
            );
        } finally {
            setSavingStatus(false);
        }
    }

    async function saveNote() {
        if (!application || !applicationId)
            return;

        setSavingNote(true);

        try {
            const response = await fetch(
                `/api/crm/${applicationId}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type":
                            "application/json",
                    },
                    body: JSON.stringify({
                        notes: note,
                    }),
                }
            );

            const data =
                await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error ||
                    "Failed to save note"
                );
            }

            setApplication(
                (current) =>
                    current
                        ? {
                            ...current,
                            notes: note,
                        }
                        : current
            );

            setShowNoteBox(false);

            toast.success(
                "Note saved successfully."
            );

            await fetchApplication(
                applicationId
            );
        } catch (error) {
            console.error(
                "Save note error:",
                error
            );

            toast.error(
                "Failed to save note."
            );
        } finally {
            setSavingNote(false);
        }
    }

    async function createFollowUp() {
        if (!applicationId) return;

        if (!followUpTitle.trim()) {
            toast.error("Follow-up title is required.");
            return;
        }

        if (!followUpDueDate) {
            toast.error("Please select a due date.");
            return;
        }

        setSavingFollowUp(true);

        try {
            const response = await fetch(
                `/api/crm/${applicationId}/follow-ups`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        title: followUpTitle.trim(),
                        description:
                            followUpDescription.trim() || null,
                        dueDate: new Date(
                            followUpDueDate
                        ).toISOString(),
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error || "Failed to create follow-up."
                );
            }

            setFollowUpTitle("");
            setFollowUpDescription("");
            setFollowUpDueDate("");
            setShowFollowUpForm(false);

            toast.success("Follow-up added.");
            await fetchApplication(applicationId);
        } catch (error) {
            console.error("Create follow-up error:", error);
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Failed to create follow-up."
            );
        } finally {
            setSavingFollowUp(false);
        }
    }

    async function createActivity() {
    if (!applicationId) return;

    if (!activityTitle.trim()) {
        toast.error("Activity title is required.");
        return;
    }

    setSavingActivity(true);

    try {
        const response = await fetch(
            `/api/crm/${applicationId}/activities`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    type: activityType,
                    title: activityTitle.trim(),
                    description:
                        activityDescription.trim() || null,
                    activityDate: activityDate
                        ? new Date(activityDate).toISOString()
                        : new Date().toISOString(),
                }),
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(
                data.error || "Failed to add activity."
            );
        }

        setActivityTitle("");
        setActivityDescription("");
        setActivityDate("");
        setActivityType("NOTE");
        setShowActivityForm(false);

        toast.success("Activity added successfully.");

        await fetchApplication(applicationId);
    } catch (error) {
        console.error("Create activity error:", error);

        toast.error(
            error instanceof Error
                ? error.message
                : "Failed to add activity."
        );
    } finally {
        setSavingActivity(false);
    }
    }

    async function updateFollowUpStatus(
        followUpId: string,
        status: "COMPLETED" | "CANCELLED"
    ) {
        if (!applicationId) return;

        try {
            const response = await fetch(
                `/api/crm/${applicationId}/follow-ups`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        followUpId,
                        status,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error || "Failed to update follow-up."
                );
            }

            toast.success(
                status === "COMPLETED"
                    ? "Follow-up completed."
                    : "Follow-up cancelled."
            );

            await fetchApplication(applicationId);
        } catch (error) {
            console.error("Update follow-up error:", error);
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Failed to update follow-up."
            );
        }
    }

    if (loading) {
        return (
            <div className="flex min-h-[60vh] items-center justify-center">
                <Loading label="Loading application…"/>
            </div>
        );
    }

    if (!application) {
        return (
            <div className="mx-auto max-w-4xl py-16 text-center">
                <div className="mx-auto mb-4 w-fit rounded-full bg-muted p-4">
                    <BriefcaseBusiness className="h-7 w-7 text-muted-foreground" />
                </div>

                <h1 className="text-xl font-semibold">
                    Application not found
                </h1>

                <p className="mt-2 text-sm text-muted-foreground">
                    This application may have been
                    removed or does not exist.
                </p>

                <Link
                    href="/crm"
                    className="mt-6 inline-block"
                >
                    <Button variant="outline">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to applications
                    </Button>
                </Link>
            </div>
        );
    }

    const status =
        statusConfig[
        application.status
        ];

    const activities =
        application.activities || [];

    const followUps =
        application.followUps || [];
const pending = followUps.filter(x=>x.status==="PENDING").sort((a,b)=>Date.parse(a.dueDate)-Date.parse(b.dueDate))[0];
    return (
        <div className="application-detail mx-auto max-w-6xl space-y-3 pb-12">

            <Link
                href="/crm"
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="h-4 w-4" />
                Back to Applications
            </Link>

            {/* ========================================= HEADER ========================================= */}

            <Card>
                <CardContent className="detail-title">
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-2xl font-bold">
                                    {application.jobTitle}
                                </h1>

                                <Badge
                                    className={`${status.className} border-0`}
                                >
                                    {status.label}
                                </Badge>

                                {application.matchScore !=
                                    null && (
                                        <Badge variant="outline">
                                            {
                                                application.matchScore
                                            }
                                            % Match
                                        </Badge>
                                    )}
                            </div>

                            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1.5">
                                    <Building2 className="h-4 w-4" />

                                    {application.company
                                        ?.name ||
                                        "Unknown Company"}
                                </span>

                                {application.location && (
                                    <span className="flex items-center gap-1.5">
                                        <MapPin className="h-4 w-4" />
                                        {
                                            application.location
                                        }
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
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {application.jobUrl && (
                                <a
                                    href={
                                        application.jobUrl
                                    }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <Button
                                        variant="outline"
                                        className="gap-2"
                                    >
                                        <ExternalLink className="h-4 w-4" />
                                        Job posting
                                    </Button>
                                </a>
                            )}

                            <Select
                                value={
                                    application.status
                                }
                                onValueChange={(
                                    value
                                ) =>
                                    value &&
                                    updateStatus(value)
                                }
                                disabled={
                                    savingStatus
                                }
                            >
                                <SelectTrigger className="w-44">
                                    <SelectValue>{status.label}</SelectValue>
                                </SelectTrigger>

                                <SelectContent>
                                    {Object.entries(
                                        statusConfig
                                    ).map(
                                        ([value, config]) => (
                                            <SelectItem
                                                key={value}
                                                value={value}
                                            >
                                                {config.label}
                                            </SelectItem>
                                        )
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardContent>
            </Card>

<div className="briefline"><span>{application.contact?.name || "No contact"}</span><span>{application.resume?.name || application.resumeVersionName || "No resume"}</span>
{application.outreachId&&<Link href={"/history/"+application.outreachId}>Outreach history ↗</Link>}
<a href="#schedule">{pending ? pending.title+" · "+formatDateTime(pending.dueDate):"Schedule follow-up →"}</a></div>
            {/* =========================================
          MAIN GRID
      ========================================= */}

            <details onToggle={e=>{if(e.currentTarget.open)inspect(true)}}><summary>Record a submission, reply or interview</summary>{inspectOutcomes&&<ApplicationOutcomes id={application.id} />}</details>
            <div className="grid gap-4 lg:grid-cols-3">
                {/* =======================================
            LEFT / MAIN
        ======================================= */}

                <div className="space-y-3 lg:col-span-2">
                    {/* JOB DETAILS */}

<details><summary>Job requirements</summary>
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                Job Details
                            </CardTitle>
                        </CardHeader>

                        <CardContent className="space-y-5">
                            <DetailGrid>
                                <DetailItem
                                    label="Position"
                                    value={
                                        application.jobTitle
                                    }
                                />

                                <DetailItem
                                    label="Company"
                                    value={
                                        application.company
                                            ?.name ||
                                        "Unknown Company"
                                    }
                                />

                                <DetailItem
                                    label="Location"
                                    value={
                                        application.location
                                    }
                                />

                                <DetailItem
                                    label="Work mode"
                                    value={
                                        application.workMode
                                    }
                                />

                                <DetailItem
                                    label="Experience"
                                    value={
                                        application.experienceRequirement
                                    }
                                />

                                <DetailItem
                                    label="Added"
                                    value={formatDate(
                                        application.createdAt
                                    )}
                                />
                            </DetailGrid>

                            {application.jobDescription && (
                                <div>
                                    <h3 className="mb-2 text-sm font-medium">
                                        Job Description
                                    </h3>

                                    <div className="rounded-lg bg-muted/50 p-4 text-sm leading-6 whitespace-pre-wrap">
                                        {
                                            application.jobDescription
                                        }
                                    </div>
                                </div>
                            )}

                            {application.requiredSkills && (
                                <div>
                                    <h3 className="mb-2 text-sm font-medium">
                                        Required Skills
                                    </h3>

                                    <p className="text-sm text-muted-foreground">
                                        {
                                            application.requiredSkills
                                        }
                                    </p>
                                </div>
                            )}

                            {application.preferredSkills && (
                                <div>
                                    <h3 className="mb-2 text-sm font-medium">
                                        Preferred Skills
                                    </h3>

                                    <p className="text-sm text-muted-foreground">
                                        {
                                            application.preferredSkills
                                        }
                                    </p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
</details>

                    {/* APPLICATION DATES */}

<section aria-label="Application progress" className="milestones"><h2>Application progress</h2>
<ol>{[["Saved",application.createdAt],["Applied",application.appliedAt],["Outreach sent",application.outreachSentAt],["Replied",application.repliedAt],["Interview",application.interviewAt],["Offer",application.offerAt]].filter((pair):pair is string[]=>!!pair[1]).sort((a,b)=>Date.parse(a[1])-Date.parse(b[1])).map(([label,date])=><li key={label}>{label}<time dateTime={date}>{formatDateTime(date).split(" · ").map(part=><span key={part}>{part}</span>)}</time></li>)}</ol></section>

                    {/* ACTIVITY TIMELINE */}

                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle>
                                    Activity timeline
                                </CardTitle>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-2"
                                    onClick={() => setShowActivityForm(true)}
                                >
                                    <Plus className="h-4 w-4" />
                                    Add activity
                                </Button>
                            </div>
                        </CardHeader>

                    <CardContent>
                        {/* ADD ACTIVITY FORM */}
                        {showActivityForm && (
                            <div className="mb-6 rounded-lg border bg-muted/30 p-4">
                                <div className="mb-4">
                                    <h3 className="font-medium">
                                        Add activity
                                    </h3>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Record an interaction, note, email, call, or follow-up.
                                    </p>
                                </div>

                                <div className="space-y-4">
                                    {/* Activity Type */}
                                    <div>
                                        <label className="text-sm font-medium">
                                            Activity Type
                                        </label>

                                        <Select
                                            value={activityType}
                                            onValueChange={(value)=>{
                                                if(value){
                                                    setActivityType(value);
                                                }
                                            }}
                                        >
                                            <SelectTrigger className="mt-1">
                                                <SelectValue placeholder="Select activity type" />
                                            </SelectTrigger>

                                            <SelectContent>
                                                <SelectItem value="NOTE">
                                                    Note
                                                </SelectItem>

                                                <SelectItem value="EMAIL">
                                                    Email
                                                </SelectItem>

                                                <SelectItem value="LINKEDIN">
                                                    LinkedIn
                                                </SelectItem>

                                                <SelectItem value="APPLICATION">
                                                    Application
                                                </SelectItem>

                                                <SelectItem value="FOLLOW_UP">
                                                    Follow-up
                                                </SelectItem>

                                                <SelectItem value="REPLY">
                                                    Reply
                                                </SelectItem>

                                                <SelectItem value="INTERVIEW">
                                                    Interview
                                                </SelectItem>

                                                <SelectItem value="OFFER">
                                                    Offer
                                                </SelectItem>

                                                <SelectItem value="REJECTION">
                                                    Rejection
                                                </SelectItem>

                                                <SelectItem value="STATUS_CHANGE">
                                                    Status Change
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {/* Activity Title */}
                                    <div>
                                        <label className="text-sm font-medium">
                                            Activity Title
                                        </label>

                                        <Input
                                            className="mt-1"
                                            placeholder="e.g. Followed up with recruiter"
                                            value={activityTitle}
                                            onChange={(event) =>
                                                setActivityTitle(event.target.value)
                                            }
                                        />
                                    </div>

                                    {/* Description */}
                                    <div>
                                        <label className="text-sm font-medium">
                                            Description
                                        </label>

                                        <Textarea
                                            className="mt-1"
                                            placeholder="Add details about this activity..."
                                            value={activityDescription}
                                            onChange={(event) =>
                                                setActivityDescription(
                                                    event.target.value
                                                )
                                            }
                                            rows={3}
                                        />
                                    </div>

                                    {/* Activity Date */}
                                    <div>
                                        <label className="text-sm font-medium">
                                            Activity Date
                                        </label>

                                        <Input
                                            className="mt-1"
                                            type="datetime-local"
                                            value={activityDate}
                                            onChange={(event) =>
                                                setActivityDate(event.target.value)
                                            }
                                        />
                                    </div>

                                    {/* Buttons */}
                                    <div className="flex justify-end gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setShowActivityForm(false);
                                                setActivityTitle("");
                                                setActivityDescription("");
                                                setActivityDate("");
                                                setActivityType("NOTE");
                                            }}
                                            disabled={savingActivity}
                                        >
                                            Cancel
                                        </Button>

                                        <Button
                                            size="sm"
                                            onClick={createActivity}
                                            disabled={
                                                savingActivity ||
                                                !activityTitle.trim()
                                            }
                                        >
                                            {savingActivity && (
                                                <BusyMark/>
                                            )}

                                            Add activity
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ACTIVITY TIMELINE */}
                        {activities.length === 0 ? (
                            <div className="rounded-lg border border-dashed p-8 text-center">
                                <Clock3 className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />

                                <p className="text-sm font-medium">
                                    No activity yet
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Activities such as emails, replies,
                                    interviews and notes will appear here.
                                </p>
                            </div>
                        ) : (
                            <div className="relative space-y-3">
                                {activities.map((activity, index) => (
                                    <div
                                        key={activity.id}
                                        className="relative flex gap-4"
                                    >
                                        {index < activities.length - 1 && (
                                            <div className="absolute left-4 top-9 h-full w-px bg-border" />
                                        )}

                                        <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-background">
                                            {activityIcons[activity.type] || (
                                                <MessageSquare className="h-4 w-4" />
                                            )}
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-col justify-between gap-1 sm:flex-row">
                                                <h3 className="text-sm font-medium">
                                                    {activity.title}
                                                </h3>

                                                <span className="text-xs text-muted-foreground">
                                                    {formatDateTime(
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
                                ))}
                            </div>
                        )}
                    </CardContent>
                    </Card>
                </div>

                {/* =======================================
            RIGHT SIDEBAR
        ======================================= */}

                <div className="space-y-3">
                    {/* CONTACT */}

<details><summary>Contact</summary>
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                Recruiter / Contact
                            </CardTitle>
                        </CardHeader>

                        <CardContent>
                            {application.contact ? (
                                <div className="space-y-4">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                                            <UserRound className="h-5 w-5" />
                                        </div>

                                        <div>
                                            <p className="font-medium">
                                                {
                                                    application
                                                        .contact
                                                        .name
                                                }
                                            </p>

                                            {application
                                                .contact
                                                .designation && (
                                                    <p className="text-sm text-muted-foreground">
                                                        {
                                                            application
                                                                .contact
                                                                .designation
                                                        }
                                                    </p>
                                                )}
                                        </div>
                                    </div>

                                    {application
                                        .contact
                                        .email && (
                                            <a
                                                href={`mailto:${application.contact.email}`}
                                                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                                            >
                                                <Mail className="h-4 w-4" />
                                                {
                                                    application
                                                        .contact
                                                        .email
                                                }
                                            </a>
                                        )}

                                    {application
                                        .contact
                                        .phone && (
                                            <a
                                                href={`tel:${application.contact.phone}`}
                                                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                                            >
                                                <Phone className="h-4 w-4" />
                                                {
                                                    application
                                                        .contact
                                                        .phone
                                                }
                                            </a>
                                        )}

                                    {application
                                        .contact
                                        .linkedinUrl && (
                                            <a
                                                href={
                                                    application
                                                        .contact
                                                        .linkedinUrl
                                                }
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                                            >
                                                <LinkIcon className="h-4 w-4" />
                                                LinkedIn
                                            </a>
                                        )}
                                </div>
                            ) : (
                                <div className="rounded-lg border border-dashed p-5 text-center">
                                    <UserRound className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />

                                    <p className="text-sm font-medium">
                                        No recruiter added
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Add a recruiter or
                                        HR contact later.
                                    </p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
</details>

                    {/* COMPANY */}

<details><summary>Company</summary>
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                Company
                            </CardTitle>
                        </CardHeader>

                        <CardContent>
                            {application.company ? (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                                            <Building2 className="h-5 w-5" />
                                        </div>

                                        <div>
                                            <p className="font-medium">
                                                {
                                                    application
                                                        .company
                                                        .name
                                                }
                                            </p>

                                            {application
                                                .company
                                                .industry && (
                                                    <p className="text-sm text-muted-foreground">
                                                        {
                                                            application
                                                                .company
                                                                .industry
                                                        }
                                                    </p>
                                                )}
                                        </div>
                                    </div>

                                    {application
                                        .company
                                        .location && (
                                            <p className="flex items-center gap-2 text-sm text-muted-foreground">
                                                <MapPin className="h-4 w-4" />
                                                {
                                                    application
                                                        .company
                                                        .location
                                                }
                                            </p>
                                        )}

                                    {application
                                        .company
                                        .website && (
                                            <a
                                                href={
                                                    application
                                                        .company
                                                        .website
                                                }
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                                            >
                                                <ExternalLink className="h-4 w-4" />
                                                Company Website
                                            </a>
                                        )}
                                </div>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    Company information not
                                    available.
                                </p>
                            )}
                        </CardContent>
                    </Card>
</details>

                    {/* RESUME */}

<details><summary>Resume</summary>
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                Resume Used
                            </CardTitle>
                        </CardHeader>

                        <CardContent>
                            {application.resume ? (
                                <div className="flex items-center gap-3">
                                    <div className="rounded-lg bg-muted p-2">
                                        <FileText className="h-5 w-5" />
                                    </div>

                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium">
                                            {
                                                application
                                                    .resume
                                                    .name
                                            }
                                        </p>

                                        <p className="text-xs text-muted-foreground">
                                            Resume selected for
                                            this opportunity
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    No resume linked.
                                </p>
                            )}
                        </CardContent>
                    </Card>
</details>

                    {/* NOTES */}

<details><summary>Notes</summary>
                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle>
                                    Notes
                                </CardTitle>

                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() =>
                                        setShowNoteBox(
                                            (value) =>
                                                !value
                                        )
                                    }
                                >
                                    <Pencil className="h-4 w-4" />
                                </Button>
                            </div>
                        </CardHeader>

                        <CardContent>
                            {showNoteBox ? (
                                <div className="space-y-3">
                                    <Textarea
                                        value={note}
                                        onChange={(e) =>
                                            setNote(
                                                e.target.value
                                            )
                                        }
                                        placeholder="Add notes about this application..."
                                        rows={5}
                                    />

                                    <div className="flex justify-end gap-2">
                                        <Button
                                            variant="ghost"
                                            onClick={() =>
                                                setShowNoteBox(
                                                    false
                                                )
                                            }
                                        >
                                            Cancel
                                        </Button>

                                        <Button
                                            onClick={
                                                saveNote
                                            }
                                            disabled={
                                                savingNote
                                            }
                                        >
                                            {savingNote && (
                                                <BusyMark/>
                                            )}
                                            Save note
                                        </Button>
                                    </div>
                                </div>
                            ) : application.notes ? (
                                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                                    {
                                        application.notes
                                    }
                                </p>
                            ) : (
                                <div className="text-center">
                                    <p className="text-sm text-muted-foreground">
                                        No notes added.
                                    </p>

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="mt-3 gap-2"
                                        onClick={() =>
                                            setShowNoteBox(
                                                true
                                            )
                                        }
                                    >
                                        <Plus className="h-4 w-4" />
                                        Add note
                                    </Button>
                                </div>
                            )}
                        </CardContent>
                    </Card>
</details>

                    {/* FOLLOW UPS */}

<Card id="schedule">
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <CardTitle>Follow-ups</CardTitle>

                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() =>
                                        setShowFollowUpForm(
                                            (value) => !value
                                        )
                                    }
                                    aria-label="Schedule a follow-up" title="Add follow-up"
                                >
                                    <Plus className="h-4 w-4" />
                                </Button>
                            </div>
                        </CardHeader>

                        <CardContent className="space-y-4">
                            {showFollowUpForm && (
                                <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
                                    <div>
                                        <label className="text-sm font-medium">
                                            Follow-up title
                                        </label>
                                        <Input
                                            className="mt-1"
                                            aria-label="Follow-up title" placeholder="e.g. Follow up with recruiter"
                                            value={followUpTitle}
                                            onChange={(event) =>
                                                setFollowUpTitle(
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </div>

                                    <div>
                                        <label className="text-sm font-medium">
                                            Due date & time (local)
                                        </label>
                                        <Input
                                            className="mt-1"
                                            type="datetime-local"
                                            aria-label="Due date and time, local" value={followUpDueDate}
                                            onChange={(event) =>
                                                setFollowUpDueDate(
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </div>

                                    <div>
                                        <label className="text-sm font-medium">
                                            Description
                                        </label>
                                        <Textarea
                                            className="mt-1"
                                            placeholder="What do you want to follow up about?"
                                            value={followUpDescription}
                                            onChange={(event) =>
                                                setFollowUpDescription(
                                                    event.target.value
                                                )
                                            }
                                            rows={3}
                                        />
                                    </div>

                                    <div className="flex justify-end gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setShowFollowUpForm(false);
                                                setFollowUpTitle("");
                                                setFollowUpDescription("");
                                                setFollowUpDueDate("");
                                            }}
                                            disabled={savingFollowUp}
                                        >
                                            Cancel
                                        </Button>

                                        <Button
                                            size="sm"
                                            onClick={createFollowUp}
                                            disabled={savingFollowUp}
                                        >
                                            {savingFollowUp && (
                                                <BusyMark/>
                                            )}
                                            Add follow-up
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {followUps.length === 0 ? (
                                <div className="rounded-lg border border-dashed p-5 text-center">
                                    <Clock3 className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />

                                    <p className="text-sm font-medium">
                                        No follow-ups
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Add a follow-up when you need
                                        to contact the recruiter again.
                                    </p>

                                    {!showFollowUpForm && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="mt-3 gap-2"
                                            onClick={() =>
                                                setShowFollowUpForm(true)
                                            }
                                        >
                                            <Plus className="h-4 w-4" />
                                            Add follow-up
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {followUps.map((followUp) => (
                                        <div
                                            key={followUp.id}
                                            className="rounded-lg border p-3"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium">
                                                        {followUp.title}
                                                    </p>

                                                    {followUp.description && (
                                                        <p className="mt-1 text-xs text-muted-foreground whitespace-pre-wrap">
                                                            {
                                                                followUp.description
                                                            }
                                                        </p>
                                                    )}

                                                    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                                                        <Calendar className="h-3.5 w-3.5" />
                                                        Due{" "}
                                                        {formatDateTime(
                                                            followUp.dueDate
                                                        )}
                                                    </p>
                                                </div>

                                                <Badge
                                                    variant={
                                                        followUp.status ===
                                                        "COMPLETED"
                                                            ? "default"
                                                            : "outline"
                                                    }
                                                >
                                                    {statusLabel(followUp.status)}
                                                </Badge>
                                            </div>

                                            {followUp.status === "PENDING" && (
                                                <div className="mt-3 flex gap-2">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="gap-1.5"
                                                        onClick={() =>
                                                            updateFollowUpStatus(
                                                                followUp.id,
                                                                "COMPLETED"
                                                            )
                                                        }
                                                    >
                                                        <Check className="h-3.5 w-3.5" />
                                                        Complete
                                                    </Button>

                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() =>
                                                            updateFollowUpStatus(
                                                                followUp.id,
                                                                "CANCELLED"
                                                            )
                                                        }
                                                    >
                                                        Cancel
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}

/* =====================================================
   DETAIL GRID
===================================================== */

function DetailGrid({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <div className="grid gap-5 sm:grid-cols-2">
            {children}
        </div>
    );
}

/* =====================================================
   DETAIL ITEM
===================================================== */

function DetailItem({
    label,
    value,
}: {
    label: string;
    value?: string | null;
}) {
    return (
        <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {label}
            </p>

            <p className="mt-1 text-sm font-medium">
                {value || "Not available"}
            </p>
        </div>
    );
}

