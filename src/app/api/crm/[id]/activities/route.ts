import { parseInput, activityInput } from "@/lib/security/crm-input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

type RouteContext = {
    params: Promise<{
        id: string;
    }>;
};

async function POSTHandler(
    req: NextRequest,
    { params }: RouteContext
) {
    try {
        const { id } = await params;
        if (!await workspaceDb().cRMApplication.findUnique({ where: { id }, select: { id: true } })) {
          return privateJson({ error: "Application not found." }, 404);
        }

        const body = await parseInput(req, activityInput);
        if (!body) return privateJson({ error: "Invalid request fields." }, 400);

        const {
            type,
            title,
            description,
            activityDate,
        } = body;

        if (!type || !title) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Activity type and title are required",
                },
                { status: 400 }
            );
        }

        const activity = await workspaceDb().cRMActivity.create({
            data: {
                type,
                title,
                description: description || null,
                activityDate: activityDate
                    ? new Date(activityDate)
                    : new Date(),

                application: {
                    connect: {
                        id,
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
export const POST = protectedRoute(POSTHandler);
