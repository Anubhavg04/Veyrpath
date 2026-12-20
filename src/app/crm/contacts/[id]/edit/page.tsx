"use client";
import {BusyMark} from "@/components/busy-mark";
import Loading from "@/app/loading";
import { companyOptions } from "@/components/paged-records";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
    ArrowLeft,
    User,
    Mail,
    Phone,
    ExternalLink,
    Building2,
    Save,
    } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Company = {
    id: string;
    name: string;
    location?: string | null;
};

type Contact = {
    id: string;
    name: string;
    designation?: string | null;
    email?: string | null;
    linkedinUrl?: string | null;
    phone?: string | null;
    notes?: string | null;
    companyId?: string | null;
    company?: Company | null;
};

export default function EditContactPage() {
    const params = useParams();
    const router = useRouter();

    const id = params.id as string;

    const [contact, setContact] = useState<Contact | null>(null);
    const [companies, setCompanies] = useState<Company[]>([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const [form, setForm] = useState({
        name: "",
        designation: "",
        email: "",
        phone: "",
        linkedinUrl: "",
        companyId: "",
        notes: "",
    });

    // ==================================================
    // Load contact
    // ==================================================

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true);

                const [contactRes, choices] =
                    await Promise.all([
                        fetch(`/api/crm/contacts/${id}`),
                        companyOptions(),
                    ]);

                const contactData = await contactRes.json();

                if (!contactRes.ok || !contactData.success) {
                    throw new Error(
                        contactData.error ||
                            "Failed to load contact"
                    );
                }

                const loadedContact =
                    contactData.contact as Contact;

                setContact(loadedContact);

                setForm({
                    name: loadedContact.name || "",
                    designation:
                        loadedContact.designation || "",
                    email: loadedContact.email || "",
                    phone: loadedContact.phone || "",
                    linkedinUrl:
                        loadedContact.linkedinUrl || "",
                    companyId:
                        loadedContact.companyId || "",
                    notes: loadedContact.notes || "",
                });

                setCompanies(choices);
            } catch (err) {
                console.error(err);

                setError(
                    err instanceof Error
                        ? err.message
                        : "Failed to load contact"
                );
            } finally {
                setLoading(false);
            }
        }

        if (id) {
            loadData();
        }
    }, [id]);

    // ==================================================
    // Form change
    // ==================================================

    function updateField(
        field: keyof typeof form,
        value: string
    ) {
        setForm((prev) => ({
            ...prev,
            [field]: value,
        }));
    }

    // ==================================================
    // Save
    // ==================================================

    async function handleSubmit(
        e: React.FormEvent<HTMLFormElement>
    ) {
        e.preventDefault();

        setError("");

        if (!form.name.trim()) {
            setError("Full name is required.");
            return;
        }

        if (
            !form.email.trim() &&
            !form.linkedinUrl.trim()
        ) {
            setError(
                "Please provide at least an email or LinkedIn profile."
            );
            return;
        }

        try {
            setSaving(true);

            const response = await fetch(
                `/api/crm/contacts/${id}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        name: form.name,
                        designation:
                            form.designation,
                        email: form.email,
                        phone: form.phone,
                        linkedinUrl:
                            form.linkedinUrl,
                        companyId:
                            form.companyId || null,
                        notes: form.notes,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error ||
                        "Failed to update contact"
                );
            }

            router.push(`/crm/contacts/${id}`);
            router.refresh();
        } catch (err) {
            console.error(err);

            setError(
                err instanceof Error
                    ? err.message
                    : "Failed to update contact"
            );
        } finally {
            setSaving(false);
        }
    }

    // ==================================================
    // Loading
    // ==================================================

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <Loading label="Loading contact…"/>
            </div>
        );
    }

    // ==================================================
    // Error
    // ==================================================

    if (!contact) {
        return (
            <div className="mx-auto max-w-3xl px-6 py-10">
                <div className="rounded-lg border p-8 text-center">
                    <h1 className="text-xl font-semibold">
                        Contact not found
                    </h1>

                    <p className="mt-2 text-sm text-muted-foreground">
                        {error ||
                            "This contact could not be loaded."}
                    </p>

                    <Button
                        className="mt-6"
                        onClick={() =>
                            router.push(
                                "/crm/contacts"
                            )
                        }
                    >
                        Back to Contacts
                    </Button>
                </div>
            </div>
        );
    }

    // ==================================================
    // UI
    // ==================================================

    return (
        <div className="mx-auto max-w-4xl px-6 py-8">
            {/* Back */}
            <button
                type="button"
                onClick={() =>
                    router.push(`/crm/contacts/${id}`)
                }
                className="mb-6 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="h-4 w-4" />
                Back to Contact
            </button>

            {/* Header */}
            <div className="mb-8">
                <h1 className="text-3xl font-semibold">
                    Edit Contact
                </h1>

                <p className="mt-1 text-muted-foreground">
                    Update recruiter, HR contact, or hiring
                    manager information.
                </p>
            </div>

            <form onSubmit={handleSubmit}>
                <Card>
                    <CardHeader>
                        <CardTitle>
                            Contact Information
                        </CardTitle>
                    </CardHeader>

                    <CardContent className="space-y-6">
                        {/* Error */}
                        {error && (
                            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                                {error}
                            </div>
                        )}

                        {/* Name */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                Full Name *
                            </label>

                            <div className="relative">
                                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                                <Input
                                    value={form.name}
                                    onChange={(e) =>
                                        updateField(
                                            "name",
                                            e.target.value
                                        )
                                    }
                                    className="pl-10"
                                    placeholder="e.g. Priya Sharma"
                                />
                            </div>
                        </div>

                        {/* Designation */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                Designation
                            </label>

                            <Input
                                value={form.designation}
                                onChange={(e) =>
                                    updateField(
                                        "designation",
                                        e.target.value
                                    )
                                }
                                placeholder="e.g. Talent Acquisition Specialist"
                            />
                        </div>

                        {/* Email + Phone */}
                        <div className="grid gap-5 md:grid-cols-2">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">
                                    Email
                                </label>

                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                                    <Input
                                        type="email"
                                        value={form.email}
                                        onChange={(e) =>
                                            updateField(
                                                "email",
                                                e.target.value
                                            )
                                        }
                                        className="pl-10"
                                        placeholder="recruiter@company.com"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium">
                                    Phone
                                </label>

                                <div className="relative">
                                    <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                                    <Input
                                        value={form.phone}
                                        onChange={(e) =>
                                            updateField(
                                                "phone",
                                                e.target.value
                                            )
                                        }
                                        className="pl-10"
                                        placeholder="+91 9876543210"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* LinkedIn */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                LinkedIn Profile
                            </label>

                            <div className="relative">
                                <ExternalLink className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                                <Input
                                    value={
                                        form.linkedinUrl
                                    }
                                    onChange={(e) =>
                                        updateField(
                                            "linkedinUrl",
                                            e.target.value
                                        )
                                    }
                                    className="pl-10"
                                    placeholder="https://linkedin.com/in/..."
                                />
                            </div>
                        </div>

                        {/* Company */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                Company
                            </label>

                            <div className="relative">
                                <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                                <select
                                    value={
                                        form.companyId
                                    }
                                    onChange={(e) =>
                                        updateField(
                                            "companyId",
                                            e.target.value
                                        )
                                    }
                                    className="h-10 w-full rounded-md border bg-background pl-10 pr-3 text-sm"
                                >
                                    <option value="">
                                        No company
                                    </option>

                                    {companies.map(
                                        (company) => (
                                            <option
                                                key={
                                                    company.id
                                                }
                                                value={
                                                    company.id
                                                }
                                            >
                                                {company.name}
                                            </option>
                                        )
                                    )}
                                </select>
                            </div>

                            {companies.length === 0 && (
                                <p className="text-xs text-muted-foreground">
                                    No companies available.
                                    You can associate a
                                    company after adding
                                    one to the CRM.
                                </p>
                            )}
                        </div>

                        {/* Notes */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">
                                Notes
                            </label>

                            <textarea
                                value={form.notes}
                                onChange={(e) =>
                                    updateField(
                                        "notes",
                                        e.target.value
                                    )
                                }
                                rows={5}
                                placeholder="Add notes about this contact..."
                                className="w-full resize-none rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                            />
                        </div>

                        {/* Actions */}
                        <div className="flex justify-end gap-3 border-t pt-6">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                    router.push(
                                        `/crm/contacts/${id}`
                                    )
                                }
                                disabled={saving}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="submit"
                                disabled={saving}
                            >
                                {saving ? (
                                    <>
                                        <BusyMark/>
                                        Saving…
                                    </>
                                ) : (
                                    <>
                                        <Save className="mr-2 h-4 w-4" />
                                        Save Changes
                                    </>
                                )}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </form>
        </div>
    );
}