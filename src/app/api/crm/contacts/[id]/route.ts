import { parseInput, contactFields } from "@/lib/security/crm-input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

// ==================================================
// GET /api/crm/contacts/[id]
// ==================================================

async function GETHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const contact = await workspaceDb().cRMContact.findUnique({
            where: {
                id,
            },
            include: {
                company: true,

                applications: {
                    include: {
                        company: true,
                        resume: { select: { id: true, name: true, isDefault: true, createdAt: true } },
                    },
                    orderBy: {
                        createdAt: "desc",
                    },
                },

                activities: {
                    include: {
                        application: true,
                    },
                    orderBy: {
                        activityDate: "desc",
                    },
                },

                _count: {
                    select: {
                        applications: true,
                        activities: true,
                    },
                },
            },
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

        return NextResponse.json({
            success: true,
            contact,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch contact",
            },
            { status: 500 }
        );
    }
}

// ==================================================
// PATCH /api/crm/contacts/[id]
// ==================================================

async function PATCHHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await parseInput(req, contactFields);
        if (!body) return privateJson({ error: "Invalid request fields." }, 400);

        const {
            name,
            designation,
            email,
            linkedinUrl,
            phone,
            notes,
            companyId,
        } = body;

        // ------------------------------------------
        // Check contact exists
        // ------------------------------------------

        const existingContact =
            await workspaceDb().cRMContact.findUnique({
                where: {
                    id,
                },
            });

        if (!existingContact) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Contact not found",
                },
                { status: 404 }
            );
        }

        // ------------------------------------------
        // Validate name
        // ------------------------------------------

        if (
            name !== undefined &&
            (!name || !String(name).trim())
        ) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Contact name is required",
                },
                { status: 400 }
            );
        }

        // ------------------------------------------
        // Check company
        // ------------------------------------------

        if (companyId !== undefined && companyId !== null && companyId !== "") {
            const company = await workspaceDb().cRMCompany.findUnique({
                where: {
                    id: companyId,
                },
            });

            if (!company) {
                return NextResponse.json(
                    {
                        success: false,
                        error: "Selected company was not found",
                    },
                    { status: 400 }
                );
            }
        }

        // ------------------------------------------
        // Prevent duplicate email
        // ------------------------------------------

        if (email && String(email).trim()) {
            const duplicate =
                await workspaceDb().cRMContact.findFirst({
                    where: {
                        email: String(email).trim(),
                        NOT: {
                            id,
                        },
                    },
                });

            if (duplicate) {
                return NextResponse.json(
                    {
                        success: false,
                        error:
                            "Another contact already uses this email",
                    },
                    { status: 409 }
                );
            }
        }

        // ------------------------------------------
        // Prepare update
        // ------------------------------------------

        const updateData: Record<string, unknown> = {};

        if (name !== undefined) {
            updateData.name = String(name).trim();
        }

        if (designation !== undefined) {
            updateData.designation =
                designation &&
                String(designation).trim()
                    ? String(designation).trim()
                    : null;
        }

        if (email !== undefined) {
            updateData.email =
                email &&
                String(email).trim()
                    ? String(email).trim()
                    : null;
        }

        if (linkedinUrl !== undefined) {
            updateData.linkedinUrl =
                linkedinUrl &&
                String(linkedinUrl).trim()
                    ? String(linkedinUrl).trim()
                    : null;
        }

        if (phone !== undefined) {
            updateData.phone =
                phone &&
                String(phone).trim()
                    ? String(phone).trim()
                    : null;
        }

        if (notes !== undefined) {
            updateData.notes =
                notes &&
                String(notes).trim()
                    ? String(notes).trim()
                    : null;
        }

        if (companyId !== undefined) {
            updateData.companyId =
                companyId || null;
        }

        // ------------------------------------------
        // Update
        // ------------------------------------------

        const contact = await workspaceDb().cRMContact.update({
            where: {
                id,
            },
            data: updateData,
            include: {
                company: true,

                _count: {
                    select: {
                        applications: true,
                        activities: true,
                    },
                },
            },
        });

        return NextResponse.json({
            success: true,
            message: "Contact updated successfully",
            contact,
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to update contact",
            },
            { status: 500 }
        );
    }
}

// ==================================================
// DELETE /api/crm/contacts/[id]
// ==================================================

async function DELETEHandler(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const contact = await workspaceDb().cRMContact.findUnique({
            where: {
                id,
            },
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

        await workspaceDb().cRMContact.delete({
            where: {
                id,
            },
        });

        return NextResponse.json({
            success: true,
            message: "Contact deleted successfully",
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to delete contact",
            },
            { status: 500 }
        );
    }
}
export const GET = protectedRoute(GETHandler);
export const PATCH = protectedRoute(PATCHHandler);
export const DELETE = protectedRoute(DELETEHandler);
