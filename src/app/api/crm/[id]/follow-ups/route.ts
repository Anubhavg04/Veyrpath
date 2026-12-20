import { recordProductEvent } from "@/lib/product/events";
import { paging } from "@/lib/security/input";
import { parseInput, followUpInput } from "@/lib/security/crm-input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb, workspaceSession } from "@/lib/security/workspace";
import { CRMFollowUpStatus } from "@prisma/client";

// GET /api/crm/[id]/follow-ups
async function GETHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        if (!await workspaceDb().cRMApplication.findUnique({ where: { id }, select: { id: true } })) {
          return privateJson({ error: "Application not found." }, 404);
        }

        const { page, limit, skip } = paging(new URL(req.url), 50);
        const followUps = await workspaceDb().cRMFollowUp.findMany({
            skip, take: limit + 1,
            where: {
                applicationId: id,
            },
            orderBy: {
                dueDate: "asc",
            },
        });

        return NextResponse.json({
            success: true,
            followUps: followUps.slice(0, limit),
            pagination: { page, limit, hasNextPage: followUps.length > limit },
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch follow-ups.",
            },
            { status: 500 }
        );
    }
}

// POST /api/crm/[id]/follow-ups
async function POSTHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await parseInput(req, followUpInput);
        if (!body) return privateJson({ error: "Invalid request fields." }, 400);

        const title =
            typeof body.title === "string"
                ? body.title.trim()
                : "";

        const description =
            typeof body.description === "string"
                ? body.description.trim()
                : null;

        const dueDate =
            typeof body.dueDate === "string"
                ? new Date(body.dueDate)
                : null;

        if (!title) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Follow-up title is required.",
                },
                { status: 400 }
            );
        }

        if (
            !dueDate ||
            Number.isNaN(dueDate.getTime())
        ) {
            return NextResponse.json(
                {
                    success: false,
                    error: "A valid due date is required.",
                },
                { status: 400 }
            );
        }

        const application =
            await workspaceDb().cRMApplication.findUnique({
                where: {
                    id,
                },
            });

        if (!application) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Application not found.",
                },
                { status: 404 }
            );
        }

        const followUp =
            await workspaceDb().cRMFollowUp.create({
                data: {
                    title,
                    description: description || null,
                    dueDate,
                    applicationId: id,
                },
            });

        await workspaceDb().cRMActivity.create({
            data: {
                type: "FOLLOW_UP",
                title: "Follow-up scheduled",
                description: `${title} — due ${dueDate.toLocaleString(
                    "en-IN"
                )}`,
                applicationId: id,
            },
        });

        return NextResponse.json(
            {
                success: true,
                followUp,
            },
            { status: 201 }
        );
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to create follow-up.",
            },
            { status: 500 }
        );
    }
}

// PATCH /api/crm/[id]/follow-ups
async function PATCHHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await parseInput(req, followUpInput);
        if (!body) return privateJson({ error: "Invalid request fields." }, 400);

        const followUpId =
            typeof body.followUpId === "string"
                ? body.followUpId
                : "";

        const status = body.status as CRMFollowUpStatus;

        if (!followUpId) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Follow-up ID is required.",
                },
                { status: 400 }
            );
        }

        if (
            !Object.values(CRMFollowUpStatus).includes(
                status
            )
        ) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Invalid follow-up status.",
                },
                { status: 400 }
            );
        }

        const existingFollowUp =
            await workspaceDb().cRMFollowUp.findFirst({
                where: {
                    id: followUpId,
                    applicationId: id,
                },
            });

        if (!existingFollowUp) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Follow-up not found.",
                },
                { status: 404 }
            );
        }

        if (existingFollowUp.status === status) return privateJson({ success: true, followUp: existingFollowUp });
        const followUp =
            await workspaceDb().cRMFollowUp.update({
                where: {
                    id: followUpId,
                },
                data: {
                    status,
                    completedAt:
                        status ===
                        CRMFollowUpStatus.COMPLETED
                            ? new Date()
                            : null,
                },
            });

        await workspaceDb().cRMActivity.create({
            data: {
                type: "FOLLOW_UP",
                title:
                    status === "COMPLETED"
                        ? "Follow-up completed"
                        : "Follow-up cancelled",
                description:
                    existingFollowUp.title,
                applicationId: id,
            },
        });

        if (status === "COMPLETED") await recordProductEvent(workspaceDb(), workspaceSession().userId, "FOLLOW_UP_COMPLETED");
        return NextResponse.json({
            success: true,
            followUp,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to update follow-up.",
            },
            { status: 500 }
        );
    }
}

// DELETE /api/crm/[id]/follow-ups?followUpId=...
async function DELETEHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const followUpId =
            new URL(req.url).searchParams.get(
                "followUpId"
            );

        if (!followUpId) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Follow-up ID is required.",
                },
                { status: 400 }
            );
        }

        const existingFollowUp =
            await workspaceDb().cRMFollowUp.findFirst({
                where: {
                    id: followUpId,
                    applicationId: id,
                },
            });

        if (!existingFollowUp) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Follow-up not found.",
                },
                { status: 404 }
            );
        }

        await workspaceDb().cRMFollowUp.delete({
            where: {
                id: followUpId,
            },
        });

        return NextResponse.json({
            success: true,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to delete follow-up.",
            },
            { status: 500 }
        );
    }
}
export const GET = protectedRoute(GETHandler);
export const POST = protectedRoute(POSTHandler);
export const PATCH = protectedRoute(PATCHHandler);
export const DELETE = protectedRoute(DELETEHandler);
