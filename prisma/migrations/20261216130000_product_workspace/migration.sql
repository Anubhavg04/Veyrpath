-- CreateEnum
CREATE TYPE "OutreachDecision" AS ENUM ('PENDING', 'APPLY', 'CONSIDER', 'SKIP');

-- CreateEnum
CREATE TYPE "RecipientType" AS ENUM ('RECRUITER', 'FOUNDER', 'HIRING_MANAGER', 'EMPLOYEE_REFERRAL');

-- CreateEnum
CREATE TYPE "OutreachChannel" AS ENUM ('EMAIL', 'LINKEDIN_CONNECTION', 'LINKEDIN_DM', 'OTHER');

-- CreateEnum
CREATE TYPE "ApplicationSource" AS ENUM ('LINKEDIN', 'COMPANY_SITE', 'JOB_BOARD', 'REFERRAL', 'DIRECT', 'OTHER');

-- CreateEnum
CREATE TYPE "FeedbackCategory" AS ENUM ('FEATURE', 'USABILITY', 'EXTRACTION_OR_MATCH', 'GENERAL');

-- CreateEnum
CREATE TYPE "ProductEventName" AS ENUM ('REGISTERED', 'FIRST_RESUME_UPLOADED', 'FIRST_ANALYSIS_STARTED', 'FIRST_ANALYSIS_COMPLETED', 'RECOMMENDATION_USED', 'OUTREACH_GENERATED', 'APPLICATION_TRACKED', 'FOLLOW_UP_COMPLETED', 'WORKSPACE_ACTIVE', 'FEEDBACK_SUBMITTED');

-- AlterTable
ALTER TABLE "Outreach" ADD COLUMN     "connectionDraft" TEXT,
ADD COLUMN     "decision" "OutreachDecision" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "followUpDraft" TEXT,
ADD COLUMN     "recipientType" "RecipientType";

-- AlterTable
ALTER TABLE "CRMApplication" ADD COLUMN     "interviewScheduledAt" TIMESTAMP(3),
ADD COLUMN     "outreachChannel" "OutreachChannel",
ADD COLUMN     "outreachSentAt" TIMESTAMP(3),
ADD COLUMN     "recipientType" "RecipientType",
ADD COLUMN     "resumeVersionId" TEXT,
ADD COLUMN     "resumeVersionName" TEXT,
ADD COLUMN     "source" "ApplicationSource";

-- CreateTable
CREATE TABLE "ProductEvent" (
    "userId" TEXT NOT NULL,
    "event" "ProductEventName" NOT NULL,
    "bucket" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductEvent_pkey" PRIMARY KEY ("userId","event","bucket")
);

-- CreateTable
CREATE TABLE "ProductFeedback" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" "FeedbackCategory" NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionDecision" (
    "userId" TEXT NOT NULL,
    "actionKey" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionDecision_pkey" PRIMARY KEY ("userId","actionKey")
);

-- CreateIndex
CREATE INDEX "ProductEvent_event_createdAt_idx" ON "ProductEvent"("event", "createdAt");

-- CreateIndex
CREATE INDEX "ProductFeedback_userId_createdAt_idx" ON "ProductFeedback"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ProductFeedback_createdAt_idx" ON "ProductFeedback"("createdAt");

-- CreateIndex
CREATE INDEX "Outreach_userId_decision_createdAt_idx" ON "Outreach"("userId", "decision", "createdAt");

-- CreateIndex
CREATE INDEX "CRMApplication_userId_createdAt_idx" ON "CRMApplication"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "CRMApplication_userId_interviewScheduledAt_idx" ON "CRMApplication"("userId", "interviewScheduledAt");

-- AddForeignKey
ALTER TABLE "ProductEvent" ADD CONSTRAINT "ProductEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductFeedback" ADD CONSTRAINT "ProductFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionDecision" ADD CONSTRAINT "ActionDecision_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Capture only known local linkage. No historical send or delivery is inferred.
UPDATE "CRMApplication" AS a SET "resumeVersionId" = r.id, "resumeVersionName" = r.name
FROM "Resume" AS r WHERE a."resumeId" = r.id AND a."userId" = r."userId";

DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['ProductEvent','ProductFeedback','ActionDecision'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', relation_name);
    EXECUTE format(
      'CREATE POLICY jobpilot_owner ON %I USING ("userId" = nullif(current_setting(''jobpilot.user_id'', true), '''')) WITH CHECK ("userId" = nullif(current_setting(''jobpilot.user_id'', true), ''''))',
      relation_name
    );
  END LOOP;
END $$;

CREATE POLICY jobpilot_feedback_review ON "ProductFeedback" FOR SELECT
USING (current_setting('jobpilot.feedback_review', true) = 'true');
