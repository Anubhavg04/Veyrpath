"use client";
import Loading from "../../loading";
import { PageControls, usePaged } from "@/components/paged-records";

import Link from "next/link";
import { useState } from "react";
import {
  BriefcaseBusiness,
  Building2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Users,
  UserRound,
  ExternalLink,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

type Contact = {
  id: string;
  name: string;
  designation?: string | null;
  email?: string | null;
  phone?: string | null;
  linkedinUrl?: string | null;

  company?: {
    id: string;
    name: string;
    location?: string | null;
  } | null;

  _count?: {
    applications?: number;
  };
};

export default function ContactsPage() {
  const [search, setSearch] = useState("");
  const pageData = usePaged<Contact>("/api/crm/contacts", "contacts", {
    q: search,
  });
  const { rows: contacts, loading } = pageData;
  const filteredContacts = contacts;

  const recruiterCount = contacts.filter((contact) => {
    const title = contact.designation?.toLowerCase() || "";

    return (
      title.includes("recruit") ||
      title.includes("talent") ||
      title.includes("hr") ||
      title.includes("human resource") ||
      title.includes("hiring")
    );
  }).length;

  const companiesCount = new Set(
    contacts.map((contact) => contact.company?.id).filter(Boolean),
  ).size;

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* ==================================================
            Header
        ================================================== */}

        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Contacts</h1>

            <p className="mt-1 text-muted-foreground">
              Manage recruiters, HR contacts, and hiring managers.
            </p>
          </div>

          <Link href="/crm/contacts/new" className="cta">
            <Plus className="mr-2 h-4 w-4" />
            Add contact
          </Link>
        </div>

        {/* ==================================================
            Stats
        ================================================== */}

        {!loading && !pageData.error && (
          <div className="totals mb-6 grid gap-4 md:grid-cols-3">
            {/* Total Contacts */}
            <Card>
              <CardContent className="flex items-center justify-between p-6">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Total Contacts
                  </p>

                  <p className="mt-1 text-2xl font-semibold">
                    {pageData.total ?? contacts.length}
                  </p>
                </div>

                <div className="rounded-lg bg-muted p-3">
                  <Users className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            {/* Recruiters / HR */}
            <Card>
              <CardContent className="flex items-center justify-between p-6">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Recruiters on page
                  </p>

                  <p className="mt-1 text-2xl font-semibold">
                    {recruiterCount}
                  </p>
                </div>

                <div className="rounded-lg bg-muted p-3">
                  <UserRound className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            {/* Companies */}
            <Card>
              <CardContent className="flex items-center justify-between p-6">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Companies on page
                  </p>

                  <p className="mt-1 text-2xl font-semibold">
                    {companiesCount}
                  </p>
                </div>

                <div className="rounded-lg bg-muted p-3">
                  <Building2 className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ==================================================
            Search
        ================================================== */}

        <Card className="mb-8">
          <CardContent className="p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

              <Input
                aria-label="Search contacts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contacts, companies, emails, or titles..."
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* ==================================================
            Contact List
        ================================================== */}

        <div>
          <div className="mb-4">
            <h2 className="text-xl font-semibold">Your Contacts</h2>

            <p className="text-sm text-muted-foreground">
              {loading
                ? "Loading contacts…"
                : `${filteredContacts.length} contact${
                    filteredContacts.length === 1 ? "" : "s"
                  } on this page`}
            </p>
          </div>

          {/* ==================================================
              Loading
          ================================================== */}

          {loading ? (
            <Loading label="Loading contacts…" />
          ) : pageData.error ? null : filteredContacts.length === 0 ? (
            /* ==================================================
               Empty State
            ================================================== */
            <Card>
              <CardContent className="flex min-h-[350px] flex-col items-center justify-center text-center">
                <div className="mb-4 rounded-full bg-muted p-4">
                  <Users className="h-7 w-7 text-muted-foreground" />
                </div>

                <h3 className="text-lg font-semibold">
                  {search ? "No contacts found" : "No contacts yet"}
                </h3>

                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  {search
                    ? "Try searching with a different name, company, email, or designation."
                    : "Recruiters and HR contacts will appear here when they are added to your Applications."}
                </p>

                {!search && (
                  <Link
                    href="/crm/contacts/new"
                    className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Your First Contact
                  </Link>
                )}
              </CardContent>
            </Card>
          ) : (
            /* ==================================================
               Contacts
            ================================================== */
            <div className="records space-y-4">
              {filteredContacts.map((contact) => (
                <Card
                  key={contact.id}
                  className="transition-shadow hover:shadow-sm"
                >
                  <CardContent className="p-6">
                    <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                      {/* ==================================================
                          Contact Identity
                      ================================================== */}

                      <div className="flex min-w-0 items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <UserRound className="h-6 w-6" />
                        </div>

                        <div className="min-w-0">
                          {/* Name + designation */}
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">{contact.name}</h3>

                            {contact.designation && (
                              <Badge variant="secondary">
                                {contact.designation}
                              </Badge>
                            )}
                          </div>

                          {/* Company */}
                          {contact.company && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                              <span className="inline-flex items-center gap-1.5">
                                <Building2 className="h-3.5 w-3.5" />
                                {contact.company.name}
                              </span>

                              {contact.company.location && (
                                <span className="inline-flex items-center gap-1.5">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {contact.company.location}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Email + Phone */}
                          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                            {contact.email && (
                              <a
                                href={`mailto:${contact.email}`}
                                className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                              >
                                <Mail className="h-3.5 w-3.5" />
                                {contact.email}
                              </a>
                            )}

                            {contact.phone && (
                              <a
                                href={`tel:${contact.phone}`}
                                className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                {contact.phone}
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* ==================================================
                          Actions
                      ================================================== */}

                      <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
                        {/* Applications count */}
                        {contact._count?.applications !== undefined && (
                          <Badge variant="outline">
                            <BriefcaseBusiness className="mr-1 h-3.5 w-3.5" />
                            {contact._count.applications} Application
                            {contact._count.applications === 1 ? "" : "s"}
                          </Badge>
                        )}

                        {/* Email */}
                        {contact.email && (
                          <a
                            href={`mailto:${contact.email}`}
                            className="inline-flex h-9 items-center justify-center rounded-md border bg-background px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                          >
                            <Mail className="mr-2 h-4 w-4" />
                            Email
                          </a>
                        )}

                        {/* LinkedIn */}
                        {contact.linkedinUrl && (
                          <a
                            href={contact.linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-9 items-center justify-center rounded-md border bg-background px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                          >
                            <ExternalLink className="mr-2 h-4 w-4" />
                            LinkedIn
                          </a>
                        )}

                        {/* View contact */}
                        <Link
                          href={`/crm/contacts/${contact.id}`}
                          className="inline-flex h-9 items-center justify-center rounded-md border bg-background px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                        >
                          View contact
                          <ExternalLink className="ml-2 h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
        <PageControls data={pageData} />
      </div>
    </main>
  );
}
