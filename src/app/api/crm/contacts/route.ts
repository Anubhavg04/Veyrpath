import { Prisma } from "@prisma/client";
import { paging } from "@/lib/security/input";
import { parseInput, contactFields } from "@/lib/security/crm-input";
import { privateJson } from "@/lib/security/auth";
import { NextRequest, NextResponse } from "next/server";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";


async function GETHandler(req: NextRequest) {
    const url = new URL(req.url);
    const { page, skip, limit } = paging(url);
    const query = url.searchParams.get("q")?.trim().slice(0, 200);
    const term = { contains: query, mode: "insensitive" as const };
    const where: Prisma.CRMContactWhereInput = query ? {
        OR: [{ name: term }, { email: term }, { designation: term }, { company: { name: term } }],
    } : {};
    const tx = workspaceDb();
    const [contacts, total] = await Promise.all([
        tx.cRMContact.findMany({ where, skip, take: limit, orderBy: [{ name: "asc" }, { id: "asc" }],
            include: { company: true, _count: { select: { applications: true } } } }),
        tx.cRMContact.count({ where }),
    ]);
    return privateJson({ success: true, contacts, pagination: { page, limit, total, hasNextPage: page * limit < total } });
}
// POST /api/crm/contacts
// Create a new contact
// ==================================================

async function POSTHandler(req: NextRequest) {
    try {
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
        // Validation
        // ------------------------------------------

        if (!name || typeof name !== "string" || !name.trim()) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Contact name is required",
                },
                { status: 400 }
            );
        }

        // At least one way to contact them
        if (
            (!email || !String(email).trim()) &&
            (!linkedinUrl || !String(linkedinUrl).trim())
        ) {
            return NextResponse.json(
                {
                    success: false,
                    error:
                        "Please provide at least an email or LinkedIn profile",
                },
                { status: 400 }
            );
        }

        // ------------------------------------------
        // Check company if provided
        // ------------------------------------------

        if (companyId) {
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
        // Prevent obvious duplicate contacts
        // ------------------------------------------

        if (email && String(email).trim()) {
            const existingContact =
                await workspaceDb().cRMContact.findFirst({
                    where: {
                        email: String(email).trim(),
                    },
                });

            if (existingContact) {
                return NextResponse.json(
                    {
                        success: false,
                        error:
                            "A contact with this email already exists",
                        contact: existingContact,
                    },
                    { status: 409 }
                );
            }
        }

        // ------------------------------------------
        // Create contact
        // ------------------------------------------

        const contact = await workspaceDb().cRMContact.create({
            data: {
                name: String(name).trim(),

                designation:
                    designation &&
                    String(designation).trim()
                        ? String(designation).trim()
                        : null,

                email:
                    email &&
                    String(email).trim()
                        ? String(email).trim()
                        : null,

                linkedinUrl:
                    linkedinUrl &&
                    String(linkedinUrl).trim()
                        ? String(linkedinUrl).trim()
                        : null,

                phone:
                    phone &&
                    String(phone).trim()
                        ? String(phone).trim()
                        : null,

                notes:
                    notes &&
                    String(notes).trim()
                        ? String(notes).trim()
                        : null,

                companyId: companyId || null,
            },

            include: {
                company: true,

                _count: {
                    select: {
                        applications: true,
                    },
                },
            },
        });

        return NextResponse.json(
            {
                success: true,
                message: "Contact created successfully",
                contact,
            },
            { status: 201 }
        );
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to create contact",
            },
            { status: 500 }
        );
    }
}
export const GET = protectedRoute(GETHandler);
export const POST = protectedRoute(POSTHandler);
