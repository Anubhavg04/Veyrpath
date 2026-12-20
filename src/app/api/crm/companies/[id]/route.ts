import { parseInput, companyNotes } from "@/lib/security/crm-input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

// ==================================================
// GET /api/crm/companies/[id]
// Fetch company with applications and contacts
// ==================================================

async function GETHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const company = await workspaceDb().cRMCompany.findUnique({
            where: {
                id,
            },

            include: {
                contacts: {
                    orderBy: {
                        createdAt: "desc",
                    },
                },

                applications: {
                    include: {
                        contact: true,
                        resume: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                        activities: {
                            orderBy: {
                                activityDate: "desc",
                            },
                            take: 5,
                        },
                        followUps: {
                            orderBy: {
                                dueDate: "asc",
                            },
                            take: 5,
                        },
                    },

                    orderBy: {
                        updatedAt: "desc",
                    },
                },
            },
        });

        if (!company) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Company not found",
                },
                {
                    status: 404,
                }
            );
        }

        return NextResponse.json({
            success: true,
            company,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch company",
            },
            {
                status: 500,
            }
        );
    }
}

// ==================================================
// PATCH /api/crm/companies/[id]
// Update company notes
// ==================================================

async function PATCHHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await parseInput(req, companyNotes);
        if (!body) return privateJson({ error: "Invalid request fields." }, 400);

        const notes =
            typeof body.notes === "string"
                ? body.notes.trim()
                : "";

        const existingCompany =
            await workspaceDb().cRMCompany.findUnique({
                where: {
                    id,
                },
            });

        if (!existingCompany) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Company not found",
                },
                {
                    status: 404,
                }
            );
        }

        const company = await workspaceDb().cRMCompany.update({
            where: {
                id,
            },
            data: {
                notes: notes || null,
            },
        });

        return NextResponse.json({
            success: true,
            company,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to update company notes",
            },
            {
                status: 500,
            }
        );
    }
}

export const GET = protectedRoute(GETHandler);
export const PATCH = protectedRoute(PATCHHandler);
