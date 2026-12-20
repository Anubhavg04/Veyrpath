import { NextResponse } from "next/server";
import { protectedRoute, workspaceDb } from "@/lib/security/workspace";

// GET /api/crm/dashboard
async function GETHandler() {
    try {
        const now = new Date();

        // ==========================================
        // DATE RANGES
        // ==========================================

        const startOfToday = new Date(now);
        startOfToday.setUTCHours(0, 0, 0, 0);

        const startOfTomorrow = new Date(startOfToday);
        startOfTomorrow.setUTCDate(
            startOfTomorrow.getUTCDate() + 1
        );

        // ==========================================
        // ONE DATABASE QUERY
        // ==========================================

        const result = await workspaceDb().$queryRaw<
            Array<{
                total_applications: bigint;

                new_applications: bigint;
                shortlisted_applications: bigint;
                contacted_applications: bigint;
                applied_applications: bigint;
                replied_applications: bigint;
                interview_applications: bigint;
                offer_applications: bigint;
                rejected_applications: bigint;
                withdrawn_applications: bigint;
                no_response_applications: bigint;

                total_companies: bigint;
                total_contacts: bigint;

                pending_followups: bigint;
                overdue_followups: bigint;
                today_followups: bigint;
                upcoming_followups: bigint;
            }>
        >`
            SELECT

                -- ==========================================
                -- APPLICATIONS
                -- ==========================================

                COUNT(*) FILTER (
                    WHERE a.status::text IS NOT NULL
                ) AS total_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'NEW'
                ) AS new_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'SHORTLISTED'
                ) AS shortlisted_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'CONTACTED'
                ) AS contacted_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'APPLIED'
                ) AS applied_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'REPLIED'
                ) AS replied_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'INTERVIEW'
                ) AS interview_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'OFFER'
                ) AS offer_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'REJECTED'
                ) AS rejected_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'WITHDRAWN'
                ) AS withdrawn_applications,

                COUNT(*) FILTER (
                    WHERE a.status::text = 'NO_RESPONSE'
                ) AS no_response_applications,

                -- ==========================================
                -- COMPANIES
                -- ==========================================

                (
                    SELECT COUNT(*)
                    FROM "CRMCompany"
                ) AS total_companies,

                -- ==========================================
                -- CONTACTS
                -- ==========================================

                (
                    SELECT COUNT(*)
                    FROM "CRMContact"
                ) AS total_contacts,

                -- ==========================================
                -- FOLLOW UPS
                -- ==========================================

                (
                    SELECT COUNT(*)
                    FROM "CRMFollowUp" f
                    WHERE f.status::text = 'PENDING'
                ) AS pending_followups,

                (
                    SELECT COUNT(*)
                    FROM "CRMFollowUp" f
                    WHERE f.status::text = 'PENDING'
                    AND f."dueDate" < ${startOfToday}
                ) AS overdue_followups,

                (
                    SELECT COUNT(*)
                    FROM "CRMFollowUp" f
                    WHERE f.status::text = 'PENDING'
                    AND f."dueDate" >= ${startOfToday}
                    AND f."dueDate" < ${startOfTomorrow}
                ) AS today_followups,

                (
                    SELECT COUNT(*)
                    FROM "CRMFollowUp" f
                    WHERE f.status::text = 'PENDING'
                    AND f."dueDate" >= ${startOfTomorrow}
                ) AS upcoming_followups

            FROM "CRMApplication" a;
        `;

        

        // ==========================================
        // RESULT
        // ==========================================

        const data = result[0];

        // ==========================================
        // CONVERT BIGINT -> NUMBER
        // ==========================================

        const totalApplications =
            Number(data.total_applications);

        const newApplications =
            Number(data.new_applications);

        const shortlistedApplications =
            Number(data.shortlisted_applications);

        const contactedApplications =
            Number(data.contacted_applications);

        const appliedApplications =
            Number(data.applied_applications);

        const repliedApplications =
            Number(data.replied_applications);

        const interviewApplications =
            Number(data.interview_applications);

        const offerApplications =
            Number(data.offer_applications);

        const rejectedApplications =
            Number(data.rejected_applications);

        const withdrawnApplications =
            Number(data.withdrawn_applications);

        const noResponseApplications =
            Number(data.no_response_applications);

        const totalCompanies =
            Number(data.total_companies);

        const totalContacts =
            Number(data.total_contacts);

        const pendingFollowUps =
            Number(data.pending_followups);

        const overdueFollowUps =
            Number(data.overdue_followups);

        const todayFollowUps =
            Number(data.today_followups);

        const upcomingFollowUps =
            Number(data.upcoming_followups);

        // ==========================================
        // RESPONSE METRICS
        // ==========================================

        const responseCount =
            repliedApplications +
            interviewApplications +
            offerApplications;

        const responseRate =
            totalApplications > 0
                ? Number(
                      (
                          (responseCount /
                              totalApplications) *
                          100
                      ).toFixed(1)
                  )
                : 0;

        const interviewRate =
            totalApplications > 0
                ? Number(
                      (
                          (interviewApplications /
                              totalApplications) *
                          100
                      ).toFixed(1)
                  )
                : 0;

        const offerRate =
            totalApplications > 0
                ? Number(
                      (
                          (offerApplications /
                              totalApplications) *
                          100
                      ).toFixed(1)
                  )
                : 0;

        // ==========================================
        // RESPONSE
        // ==========================================

        return NextResponse.json({
            success: true,

            dashboard: {
                applications: {
                    total: totalApplications,
                    active: totalApplications - offerApplications - rejectedApplications - withdrawnApplications - noResponseApplications,

                    byStatus: {
                        NEW: newApplications,
                        SHORTLISTED:
                            shortlistedApplications,
                        CONTACTED:
                            contactedApplications,
                        APPLIED:
                            appliedApplications,
                        REPLIED:
                            repliedApplications,
                        INTERVIEW:
                            interviewApplications,
                        OFFER: offerApplications,
                        REJECTED:
                            rejectedApplications,
                        WITHDRAWN:
                            withdrawnApplications,
                        NO_RESPONSE:
                            noResponseApplications,
                    },

                    metrics: {
                        responseRate,
                        interviewRate,
                        offerRate,
                    },
                },

                companies: {
                    total: totalCompanies,
                },

                contacts: {
                    total: totalContacts,
                },

                followUps: {
                    pending: pendingFollowUps,
                    overdue: overdueFollowUps,
                    today: todayFollowUps,
                    upcoming: upcomingFollowUps,
                },

                // Kept for API compatibility
                recentActivities: [],
            },
        });
    } catch {
        

        return NextResponse.json(
            {
                success: false,
                error: "Failed to fetch CRM dashboard data",
            },
            {
                status: 500,
            }
        );
    }
}
export const GET = protectedRoute(GETHandler);
