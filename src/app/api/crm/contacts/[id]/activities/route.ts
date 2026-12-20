import { parseInput, activityInput } from "@/lib/security/crm-input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

type RouteContext = {
    params: Promise<{ id: string }>;
};

// GET /api/crm/contacts/[id]/activities
async function GETHandler(
    req: NextRequest,
    { params }: RouteContext
) {
    try {
        const { id } = await params;

        const contact = await workspaceDb().cRMContact.findUnique({
            where: { id },
        });

        if (!contact) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Contact not found",
                },
                { status: 404 }
            );
        }

        const activities = await workspaceDb().cRMActivity.findMany({
            where: {
                contactId: id,
            },
            include: {
                application: {
                    select: {
                        id: true,
                        jobTitle: true,
                    },
                },
            },
            orderBy: {
                activityDate: "desc",
            },
        });

        return NextResponse.json({
            success: true,
            activities,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch activities",
            },
            { status: 500 }
        );
    }
}

// POST /api/crm/contacts/[id]/activities
async function POSTHandler(
    req: NextRequest,
    { params }: RouteContext
) {
    try {
        const { id } = await params;
        const body = await parseInput(req, activityInput);
        if (!body) return privateJson({ error: "Invalid request fields." }, 400);

        const {
            type,
            title,
            description,
            activityDate,
            applicationId,
        } = body;

        const contact = await workspaceDb().cRMContact.findUnique({
            where: { id },
        });

        if (!contact) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Contact not found",
                },
                { status: 404 }
            );
        }

        if (!type || !title) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Activity type and title are required",
                },
                { status: 400 }
            );
        }

        const validTypes = [
            "NOTE",
            "EMAIL",
            "LINKEDIN",
            "APPLICATION",
            "FOLLOW_UP",
            "REPLY",
            "INTERVIEW",
            "OFFER",
            "REJECTION",
            "STATUS_CHANGE",
        ];

        if (!validTypes.includes(type)) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Invalid activity type",
                },
                { status: 400 }
            );
        }

        // If an application is provided, make sure it exists.
        if (applicationId) {
            const application =
                await workspaceDb().cRMApplication.findUnique({
                    where: {
                        id: applicationId,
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
        }

        const activity = await workspaceDb().cRMActivity.create({
            data: {
                type,
                title,
                description: description || null,
                activityDate: activityDate
                    ? new Date(activityDate)
                    : new Date(),
                contactId: id,
                applicationId: applicationId || null,
            },
            include: {
                application: {
                    select: {
                        id: true,
                        jobTitle: true,
                    },
                },
            },
        });

        return NextResponse.json(
            {
                success: true,
                activity,
            },
            { status: 201 }
        );
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to create activity",
            },
            { status: 500 }
        );
    }
}
export const GET = protectedRoute(GETHandler);
export const POST = protectedRoute(POSTHandler);
