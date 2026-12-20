"use client";
import Loading from "../../loading";
import { PageControls, usePaged } from "@/components/paged-records";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Briefcase,
  MapPin,
  Search,
  Users,
  ExternalLink,
  Globe,
} from "lucide-react";

type Company = {
  id: string;
  name: string;
  website?: string | null;
  industry?: string | null;
  location?: string | null;
};

type Contact = {
  id: string;
  name: string;
  email?: string | null;
  designation?: string | null;
};

type Application = {
  id: string;
  jobTitle: string;
  status: string;
  matchScore?: number | null;
  createdAt: string;
  updatedAt: string;
  location?: string | null;
  company?: Company | null;
  contact?: Contact | null;
};

const statusLabels: Record<string, string> = {
  NEW: "New",
  SHORTLISTED: "Shortlisted",
  CONTACTED: "Contacted",
  APPLIED: "Applied",
  REPLIED: "Replied",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  NO_RESPONSE: "No response",
};

export default function CompaniesPage() {
  const [search, setSearch] = useState("");
  const pageData = usePaged<
    Company & {
      applications: Application[];
      contacts: Contact[];
      _count: { applications: number; contacts: number };
    }
  >("/api/crm/companies", "companies", { q: search });
  const { rows, loading, error } = pageData;
  const filteredCompanies = rows.map(
    ({ applications, contacts, _count, ...company }) => ({
      company,
      applications,
      contacts,
      totals: _count,
    }),
  );
  const totalCompanies = pageData.total ?? rows.length;
  const totalApplications = rows.reduce(
    (sum, row) => sum + row._count.applications,
    0,
  );
  const totalContacts = rows.reduce((sum, row) => sum + row._count.contacts, 0);

  if (error) {
    return (
      <main className="min-h-screen bg-background p-6 md:p-8">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/crm"
            className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Applications
          </Link>

          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center">
            <Building2 className="mx-auto mb-4 h-10 w-10 text-destructive" />

            <h1 className="text-lg font-semibold">Unable to load companies</h1>

            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          </div>
        </div>
      </main>
    );
  }

  // --------------------------------------------------
  // Page
  // --------------------------------------------------

  return (
    <main className="min-h-screen bg-background p-6 md:p-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Companies</h1>

            <p className="mt-1 text-muted-foreground">
              Track companies, opportunities, and recruiter relationships in one
              place.
            </p>
          </div>

          <Link href="/opportunity" className="cta">
            <Briefcase className="h-4 w-4" />
            New opportunity
          </Link>
        </div>

        {/* Stats */}
        {!loading && (
          <div className="totals mb-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Total Companies
                  </p>

                  <p className="mt-1 text-2xl font-semibold">
                    {totalCompanies}
                  </p>
                </div>

                <div className="rounded-lg bg-muted p-3">
                  <Building2 className="h-5 w-5" />
                </div>
              </div>
            </div>

            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Jobs on page</p>

                  <p className="mt-1 text-2xl font-semibold">
                    {totalApplications}
                  </p>
                </div>

                <div className="rounded-lg bg-muted p-3">
                  <Briefcase className="h-5 w-5" />
                </div>
              </div>
            </div>

            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Contacts on page
                  </p>

                  <p className="mt-1 text-2xl font-semibold">{totalContacts}</p>
                </div>

                <div className="rounded-lg bg-muted p-3">
                  <Users className="h-5 w-5" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="mb-6 rounded-xl border bg-card p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

            <input
              aria-label="Search companies"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search companies, jobs, recruiters, or locations..."
              className="h-11 w-full rounded-md border bg-background pl-10 pr-4 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground"
            />
          </div>
        </div>

        {/* Company count */}
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Your Companies</h2>

          <p className="text-sm text-muted-foreground">
            {loading ? "Loading…" : filteredCompanies.length}{" "}
            {filteredCompanies.length === 1 ? "company" : "companies"} found
          </p>
        </div>

        {/* Empty State */}
        {loading && <Loading label="Loading companies…" />}
        {!loading && filteredCompanies.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card p-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Building2 className="h-6 w-6 text-muted-foreground" />
            </div>

            {search ? (
              <>
                <h3 className="font-semibold">No companies found</h3>

                <p className="mt-1 text-sm text-muted-foreground">
                  Try searching with a different company, job, recruiter, or
                  location.
                </p>
              </>
            ) : (
              <>
                <h3 className="font-semibold">No companies yet</h3>

                <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                  Companies will automatically appear here when you add analyzed
                  jobs to your Applications.
                </p>

                <Link
                  href="/opportunity"
                  className="mt-5 inline-flex items-center gap-2 rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:opacity-90"
                >
                  <Briefcase className="h-4 w-4" />
                  Analyze Your First Job
                </Link>
              </>
            )}
          </div>
        )}

        {/* Company List */}
        {filteredCompanies.length > 0 && (
          <div className="records space-y-4">
            {filteredCompanies.map(
              ({ company, applications, contacts, totals }) => {
                const latestApplication = [...applications].sort(
                  (a, b) =>
                    new Date(b.updatedAt).getTime() -
                    new Date(a.updatedAt).getTime(),
                )[0];

                const activeApplications = applications.filter(
                  (application) =>
                    !["REJECTED", "WITHDRAWN"].includes(application.status),
                ).length;

                return (
                  <div
                    key={company.id}
                    className="rounded-xl border bg-card p-5 transition-shadow hover:shadow-sm"
                  >
                    <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                      {/* Company information */}
                      <div className="min-w-0">
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-muted">
                            <Building2 className="h-5 w-5" />
                          </div>

                          <div className="min-w-0">
                            <h3 className="wrap-anywhere text-lg font-semibold">
                              {company.name}
                            </h3>

                            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                              {company.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {company.location}
                                </span>
                              )}

                              {company.industry && (
                                <span>{company.industry}</span>
                              )}

                              {company.website && (
                                <a
                                  href={
                                    company.website.startsWith("http")
                                      ? company.website
                                      : `https://${company.website}`
                                  }
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
                                >
                                  <Globe className="h-3.5 w-3.5" />
                                  Website
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Metadata */}
                        <div className="mt-4 flex flex-wrap gap-2">
                          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                            {totals.applications}{" "}
                            {applications.length === 1
                              ? "Application"
                              : "Applications"}
                          </span>

                          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                            {totals.contacts}{" "}
                            {contacts.length === 1 ? "Contact" : "Contacts"}
                          </span>

                          {activeApplications > 0 && (
                            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                              {activeApplications} Active
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right side */}
                      <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
                        {latestApplication && (
                          <div className="text-left md:text-right">
                            <p className="text-xs text-muted-foreground">
                              Latest opportunity
                            </p>

                            <p className="mt-1 max-w-[280px] wrap-anywhere text-sm font-medium">
                              {latestApplication.jobTitle}
                            </p>

                            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground md:justify-end">
                              <span>
                                {statusLabels[latestApplication.status] ||
                                  latestApplication.status}
                              </span>

                              {latestApplication.matchScore !== null &&
                                latestApplication.matchScore !== undefined && (
                                  <>
                                    <span>•</span>

                                    <span>
                                      {latestApplication.matchScore}% Match
                                    </span>
                                  </>
                                )}
                            </div>
                          </div>
                        )}

                        <Link
                          href={`/crm/companies/${company.id}`}
                          className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
                        >
                          View company
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              },
            )}
          </div>
        )}
        <PageControls data={pageData} />
      </div>
    </main>
  );
}
