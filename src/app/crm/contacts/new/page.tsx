"use client";
import {BusyMark} from "@/components/busy-mark";
import { useRouter } from "next/navigation";
import { companyOptions } from "@/components/paged-records";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  Save,
  UserRound,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Company = {
  id: string;
  name: string;
  location?: string | null;
};

export default function NewContactPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const router = useRouter();
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    designation: "",
    email: "",
    phone: "",
    linkedinUrl: "",
    companyId: "",
  });

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        setCompanies(await companyOptions());
      } catch (error) {
        console.error("Failed to load companies:", error);
      } finally {
        setLoadingCompanies(false);
      }
    };

    loadCompanies();
  }, []);

  const updateField = (
    field: keyof typeof form,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setError("");

    if (!form.name.trim()) {
      setError("Contact name is required.");
      return;
    }

    if (!form.email.trim() && !form.linkedinUrl.trim()) {
      setError(
        "Please provide at least an email or LinkedIn profile."
      );
      return;
    }

    setSaving(true);

    try {
      const res = await fetch("/api/crm/contacts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: form.name.trim(),
          designation:
            form.designation.trim() || null,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          linkedinUrl:
            form.linkedinUrl.trim() || null,
          companyId:
            form.companyId || null,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(
          data.error || "Failed to create contact."
        );
        return;
      }

      if (data.contact?.id) {
        router.push(`/crm/contacts/${data.contact.id}`);
      } else {
        router.push("/crm/contacts");
      }
    } catch (error) {
      console.error("Create contact error:", error);

      setError(
        "Something went wrong while creating the contact."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-6 py-8">
        <Link
          href="/crm/contacts"
          className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Contacts
        </Link>

        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight">
            Add Contact
          </h1>

          <p className="mt-1 text-muted-foreground">
            Add a recruiter, HR contact, or hiring manager.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <Card>
            <CardHeader>
              <CardTitle>Contact Information</CardTitle>
            </CardHeader>

            <CardContent className="space-y-6">
              {error && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              {/* Name */}
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Full Name *
                </label>

                <div className="relative">
                  <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                  <Input
                    value={form.name}
                    onChange={(e) =>
                      updateField(
                        "name",
                        e.target.value
                      )
                    }
                    placeholder="e.g. Priya Sharma"
                    className="pl-10"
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
                      placeholder="recruiter@company.com"
                      className="pl-10"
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
                      placeholder="+91 9876543210"
                      className="pl-10"
                    />
                  </div>
                </div>
              </div>

              {/* LinkedIn */}
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  LinkedIn Profile
                </label>

                <Input
                  value={form.linkedinUrl}
                  onChange={(e) =>
                    updateField(
                      "linkedinUrl",
                      e.target.value
                    )
                  }
                  placeholder="https://linkedin.com/in/..."
                />
              </div>

              {/* Company */}
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Company
                </label>

                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />

                  <select
                    value={form.companyId}
                    onChange={(e) =>
                      updateField(
                        "companyId",
                        e.target.value
                      )
                    }
                    disabled={loadingCompanies}
                    className="flex h-10 w-full rounded-md border border-input bg-background pl-10 pr-3 text-sm"
                  >
                    <option value="">
                      {loadingCompanies
                        ? "Loading companies…"
                        : "Select company"}
                    </option>

                    {companies.map((company) => (
                      <option
                        key={company.id}
                        value={company.id}
                      >
                        {company.name}
                        {company.location
                          ? ` — ${company.location}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {!loadingCompanies &&
                  companies.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No companies available yet. You can
                      add the company from an analyzed job.
                    </p>
                  )}
              </div>

              <div className="flex justify-end gap-3 border-t pt-6">
                <Button nativeButton={false} render={<Link href="/crm/contacts" />}
                    type="button"
                    variant="outline"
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
                      Save contact
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </div>
    </main>
  );
}