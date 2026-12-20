import { recordProductEvent } from "@/lib/product/events";
import { createApplication, parseInput } from "@/lib/security/crm-input";
import { paging } from "@/lib/security/input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb, workspaceSession } from "@/lib/security/workspace";
import {
    CRMApplicationStatus,
    Prisma,
} from "@prisma/client";

// ==================================================
// GET — Fetch CRM applications
// Optimized list query
// ==================================================

async function GETHandler(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);

        const search = searchParams.get("q")?.trim().slice(0, 200);
        const status = searchParams.get("status");

        // --------------------------------------------------
        // Pagination
        // --------------------------------------------------

        const { page, limit, skip } = paging(new URL(req.url));

        // --------------------------------------------------
        // Validate status
        // --------------------------------------------------

        const validStatus =
            status &&
            Object.values(CRMApplicationStatus).includes(
                status as CRMApplicationStatus
            )
                ? (status as CRMApplicationStatus)
                : undefined;

        // --------------------------------------------------
        // Build WHERE
        // --------------------------------------------------

        const conditions: Prisma.Sql[] = [];

        if (validStatus) {
            conditions.push(
                Prisma.sql`a."status" = ${validStatus}::"CRMApplicationStatus"`
            );
        }

        if (search) {
            const searchPattern = `%${search.replace(/[\\%_]/g, "\\const searchPattern = `%${search}%`;")}%`;

            conditions.push(
                Prisma.sql`(
                    a."jobTitle" ILIKE ${searchPattern}
                    OR c."name" ILIKE ${searchPattern}
                    OR ct."name" ILIKE ${searchPattern}
                    OR a."location" ILIKE ${searchPattern}
                )`
            );
        }

        const whereClause =
            conditions.length > 0
                ? Prisma.sql`WHERE ${Prisma.join(
                      conditions,
                      " AND "
                  )}`
                : Prisma.empty;

        // ==================================================
        // FETCH APPLICATIONS
        //
        // IMPORTANT:
        // - No COUNT(*) OVER()
        // - No large text fields
        // - Only fields required by list UI
        // ==================================================

        type CRMRow = {
            id: string;
            jobTitle: string;
            jobUrl: string | null;
            location: string | null;
            workMode: string | null;
            experienceRequirement: string | null;

            status: CRMApplicationStatus;
            matchScore: number | null;
            priority: number;

            companyId: string | null;
            contactId: string | null;
            outreachId: string | null;
            resumeId: string | null;

            outreachSentAt: Date | null;
            appliedAt: Date | null;
            repliedAt: Date | null;
            interviewAt: Date | null;
            offerAt: Date | null;
            closedAt: Date | null;

            createdAt: Date;
            updatedAt: Date;

            company: {
                id: string;
                name: string;
                website: string | null;
                industry: string | null;
                location: string | null;
            } | null;

            contact: {
                id: string;
                name: string;
                designation: string | null;
                email: string | null;
                linkedinUrl: string | null;
            } | null;

            resume: {
                id: string;
                name: string;
            } | null;

            outreach: {
                id: string;
                recruiterEmail: string | null;
                emailSubject: string | null;
                gmailDraftCreated: boolean;
            } | null;
        };
        
        // const pingStart = performance.now();

        // await workspaceDb().$queryRaw`SELECT 1`;

        //

        const tx = workspaceDb();
        const sort = searchParams.get("sort");
        const ordering = sort === "score" ? Prisma.sql`a."matchScore" DESC NULLS LAST`
          : sort === "saved" ? Prisma.sql`a."createdAt" DESC`
          : sort === "updated" ? Prisma.sql`a."updatedAt" DESC`
          : Prisma.sql`a."priority" DESC, a."updatedAt" DESC`;
        const rows = await tx.$queryRaw<CRMRow[]>(Prisma.sql`
            SELECT
                a."id",
                a."jobTitle",
                a."jobUrl",
                a."location",
                a."workMode",
                a."experienceRequirement",

                a."status",
                a."matchScore",
                a."priority",

                a."companyId",
                a."contactId",
                a."outreachId",
                a."resumeId",

                a."outreachSentAt", a."appliedAt",
                a."repliedAt",
                a."interviewAt",
                a."offerAt",
                a."closedAt",

                a."createdAt",
                a."updatedAt",

                CASE
                    WHEN c."id" IS NOT NULL THEN
                        jsonb_build_object(
                            'id', c."id",
                            'name', c."name",
                            'website', c."website",
                            'industry', c."industry",
                            'location', c."location"
                        )
                    ELSE NULL
                END AS "company",

                CASE
                    WHEN ct."id" IS NOT NULL THEN
                        jsonb_build_object(
                            'id', ct."id",
                            'name', ct."name",
                            'designation', ct."designation",
                            'email', ct."email",
                            'linkedinUrl', ct."linkedinUrl"
                        )
                    ELSE NULL
                END AS "contact",

                CASE
                    WHEN r."id" IS NOT NULL THEN
                        jsonb_build_object(
                            'id', r."id",
                            'name', r."name"
                        )
                    ELSE NULL
                END AS "resume",

                CASE
                    WHEN o."id" IS NOT NULL THEN
                        jsonb_build_object(
                            'id', o."id",
                            'recruiterEmail', o."recruiterEmail",
                            'emailSubject', o."emailSubject",
                            'gmailDraftCreated', o."gmailDraftCreated"
                        )
                    ELSE NULL
                END AS "outreach"

            FROM "CRMApplication" a

            LEFT JOIN "CRMCompany" c
                ON c."id" = a."companyId"

            LEFT JOIN "CRMContact" ct
                ON ct."id" = a."contactId"

            LEFT JOIN "Resume" r
                ON r."id" = a."resumeId"

            LEFT JOIN "Outreach" o
                ON o."id" = a."outreachId"

            ${whereClause}

            ORDER BY
                ${ordering},
                a."id" DESC

            LIMIT ${limit + 1}
            OFFSET ${skip}
        `);

        

        // --------------------------------------------------
        // hasNextPage
        // --------------------------------------------------

        const hasNextPage = rows.length > limit;

        if (hasNextPage) {
            rows.pop();
        }

        // --------------------------------------------------
        // Response
        // --------------------------------------------------

        return NextResponse.json({
            success: true,

            applications: rows,

            pagination: {
                page,
                total: Number((await tx.$queryRaw<{ total: bigint }[]>(Prisma.sql`SELECT count(*) AS total FROM "CRMApplication" a LEFT JOIN "CRMCompany" c ON c.id = a."companyId" LEFT JOIN "CRMContact" ct ON ct.id = a."contactId" ${whereClause}`))[0].total),
                limit,
                hasNextPage,
                hasPreviousPage: page > 1,
            },
        });

    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch CRM applications",
                
            },
            {
                status: 500,
            }
        );
    }
}


async function POSTHandler(req: NextRequest) {
    const input = await parseInput(req, createApplication);
    if (!input) return privateJson({ error: "Invalid application fields." }, 400);
    const job = input.jobInfo ?? input;
    const jobTitle = job.jobTitle || job.title || input.jobTitle;
    if (!jobTitle || jobTitle.toLowerCase() === "unknown") return privateJson({ error: "Job title is required." }, 400);
    const tx = workspaceDb();
    const outreachId = input.outreachId || null;
    const outreach = outreachId ? await tx.outreach.findUnique({ where: { id: outreachId },
      select: { id: true, resumeId: true, recipientType: true } }) : null;
    if (outreachId) {
        if (!outreach) return privateJson({ error: "Outreach not found." }, 404);
        const existing = await tx.cRMApplication.findUnique({ where: { outreachId } });
        if (existing) return privateJson({ success: true, application: existing, alreadyExists: true });
    }
    const resumeId = outreach?.resumeId ?? (input.resumeId || null);
    const resume = resumeId ? await tx.resume.findUnique({ where: { id: resumeId }, select: { id: true, name: true } }) : null;
    if (resumeId && !resume) return privateJson({ error: "Resume not found." }, 404);
    const jobUrl = job.jobUrl || job.url || input.jobUrl || null;
    const organization = input.company || job.company || job.companyName || job.organization || job.employer || input.companyName;
    const company = typeof organization === "string" ? { name: organization } : organization;
    const companyName = company?.name;
    let companyId: string | null = null;
    if (companyName) {
        const existing = await tx.cRMCompany.findFirst({
            where: { name: { equals: companyName, mode: "insensitive" } }, select: { id: true },
        });
        companyId = existing?.id ?? (await tx.cRMCompany.create({ data: { ...company, name: companyName }, select: { id: true } })).id;
    }
    if (jobUrl && !outreachId) {
        const existing = await tx.cRMApplication.findFirst({ where: { jobUrl, companyId } });
        if (existing) return privateJson({ success: true, application: existing, alreadyExists: true });
    }
    const contact = input.contact ?? {
        name: job.recruiterName || job.contactName || job.recruiter || job.recruiterFullName || (typeof job.contact === "string" ? job.contact : null),
        email: job.recruiterEmail || job.contactEmail || job.email,
        linkedinUrl: job.recruiterLinkedin || job.linkedin || job.linkedinProfile
            || (job.linkedinUrl?.includes("/in/") ? job.linkedinUrl : null),
        phone: job.phone || job.recruiterPhone || job.contactPhone,
        designation: job.recruiterDesignation || job.designation || job.contactDesignation,
    };
    let contactId: string | null = null;
    if (contact.name || contact.email || contact.linkedinUrl || contact.phone) {
        const email = contact.email || null;
        const name = contact.name || email || "Recruiter";
        const existing = email ? await tx.cRMContact.findFirst({ where: { email: { equals: email, mode: "insensitive" } } })
          : await tx.cRMContact.findFirst({ where: contact.linkedinUrl
            ? { linkedinUrl: contact.linkedinUrl } : { name: { equals: name, mode: "insensitive" }, companyId } });
        contactId = existing?.id ?? (await tx.cRMContact.create({
            data: { name, email, linkedinUrl: contact.linkedinUrl, phone: contact.phone, designation: contact.designation, companyId },
            select: { id: true },
        })).id;
    }
    const status = input.status ?? CRMApplicationStatus.NEW;
    const now = new Date();
    const application = await tx.cRMApplication.create({ data: {
        jobTitle, jobUrl, jobDescription: job.jobDescription || job.description || input.jobDescription || input.originalPost,
        location: job.location || input.location, workMode: job.workMode || job.workType || input.workMode,
        experienceRequirement: job.experienceRequirement || job.experience || input.experienceRequirement,
        requiredSkills: job.requiredSkills || job.skills || input.requiredSkills, preferredSkills: job.preferredSkills || input.preferredSkills,
        status, matchScore: input.matchScore, notes: input.notes, priority: input.priority,
        outreachId, resumeId, contactId, companyId, source: input.source, recipientType: outreach?.recipientType,
        resumeVersionId: resume?.id, resumeVersionName: resume?.name,
        appliedAt: status === "APPLIED" ? now : null,
        repliedAt: status === "REPLIED" ? now : null,
        interviewAt: status === "INTERVIEW" ? now : null,
        offerAt: status === "OFFER" ? now : null,
        closedAt: ["REJECTED", "WITHDRAWN", "NO_RESPONSE"].includes(status) ? now : null,
    } });
    await tx.cRMActivity.create({ data: { type: "APPLICATION", title: "Application added", applicationId: application.id, contactId } });
    await recordProductEvent(tx, workspaceSession().userId, "APPLICATION_TRACKED");
    return privateJson({ success: true, application }, 201);
}

export const GET = protectedRoute(GETHandler);
export const POST = protectedRoute(POSTHandler);
