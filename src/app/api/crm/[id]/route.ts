import {signal} from "@/lib/product/telemetry";
import { parseInput, applicationUpdate } from "@/lib/security/crm-input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";
import { Prisma } from "@prisma/client";

// GET /api/crm/[id]
async function GETHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const application = await workspaceDb().cRMApplication.findUnique({
            where: {
                id,
            },
            include: {
                company: true,
                contact: true,
                resume: { select: { id: true, name: true, isDefault: true, createdAt: true } },
                outreach: true,
                activities: {
                    include: {
                        contact: true,
                    },
                    orderBy: {
                        activityDate: "desc",
                    },
                },
                followUps: {
                    orderBy: {
                        dueDate: "asc",
                    },
                },
            },
        });

        if (!application) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Application not found",
                },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            application,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch application",
            },
            { status: 500 }
        );
    }
}

// PATCH /api/crm/[id]
async function PATCHHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await parseInput(req, applicationUpdate);
        if (!body) return privateJson({ error: "Invalid request fields." }, 400);

        const {
            status,
            notes,
            priority,
            jobTitle,
            jobUrl,
            location,
            workMode,
            experienceRequirement,
            requiredSkills,
            preferredSkills,
        } = body;

        const existingApplication =
            await workspaceDb().cRMApplication.findUnique({
                where: { id },
            });

        if (!existingApplication) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Application not found",
                },
                { status: 404 }
            );
        }

        const updateData: Prisma.CRMApplicationUncheckedUpdateInput = {};
        if (status && status !== existingApplication.status) {
            signal("application_status_changed");
            const now = new Date();
            updateData.status = status;
            if (status === "APPLIED" && !existingApplication.appliedAt) updateData.appliedAt = now;
            if (status === "REPLIED" && !existingApplication.repliedAt) updateData.repliedAt = now;
            if (status === "INTERVIEW" && !existingApplication.interviewAt) updateData.interviewAt = now;
            if (status === "OFFER" && !existingApplication.offerAt) updateData.offerAt = now;
            updateData.closedAt = ["REJECTED", "WITHDRAWN", "NO_RESPONSE"].includes(status)
              ? existingApplication.closedAt ?? now : null;
            await workspaceDb().cRMActivity.create({ data: { type: "STATUS_CHANGE",
              title: "Status changed to " + status, description: existingApplication.status + " → " + status, applicationId: id } });
        }

        if (notes !== undefined) {
            updateData.notes = notes;
        }

        if (priority !== undefined) {
            updateData.priority = Number(priority) || 0;
        }

        if (jobTitle != null && jobTitle.length > 0) {
            updateData.jobTitle = jobTitle;
        }

        if (jobUrl !== undefined) {
            updateData.jobUrl = jobUrl || null;
        }

        if (location !== undefined) {
            updateData.location = location || null;
        }

        if (workMode !== undefined) {
            updateData.workMode = workMode || null;
        }

        if (experienceRequirement !== undefined) {
            updateData.experienceRequirement =
                experienceRequirement || null;
        }

        if (requiredSkills !== undefined) {
            updateData.requiredSkills =
                requiredSkills || null;
        }

        if (preferredSkills !== undefined) {
            updateData.preferredSkills =
                preferredSkills || null;
        }

        const application =
            await workspaceDb().cRMApplication.update({
                where: {
                    id,
                },
                data: updateData,
                include: {
                    company: true,
                    contact: true,
                    resume: { select: { id: true, name: true, isDefault: true, createdAt: true } },
                    outreach: true,
                    activities: {
                        include: {
                            contact: true,
                        },
                        orderBy: {
                            activityDate: "desc",
                        },
                    },
                    followUps: {
                        orderBy: {
                            dueDate: "asc",
                        },
                    },
                },
            });

        return NextResponse.json({
            success: true,
            application,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to update application",
            },
            { status: 500 }
        );
    }
}

// DELETE /api/crm/[id]
async function DELETEHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const application =
            await workspaceDb().cRMApplication.findUnique({
                where: { id },
            });

        if (!application) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Application not found",
                },
                { status: 404 }
            );
        }

        await workspaceDb().cRMApplication.delete({
            where: {
                id,
            },
        });

        return NextResponse.json({
            success: true,
            message: "Application deleted successfully",
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to delete application",
            },
            { status: 500 }
        );
    }
}
export const GET = protectedRoute(GETHandler);
export const PATCH = protectedRoute(PATCHHandler);
export const DELETE = protectedRoute(DELETEHandler);
