-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "CRMApplicationStatus" AS ENUM ('NEW', 'SHORTLISTED', 'CONTACTED', 'APPLIED', 'REPLIED', 'INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN', 'NO_RESPONSE');

-- CreateEnum
CREATE TYPE "CRMActivityType" AS ENUM ('NOTE', 'EMAIL', 'LINKEDIN', 'APPLICATION', 'FOLLOW_UP', 'REPLY', 'INTERVIEW', 'OFFER', 'REJECTION', 'STATUS_CHANGE');

-- CreateEnum
CREATE TYPE "CRMFollowUpStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Resume" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "extractedText" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Resume_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateProfile" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "education" TEXT,
    "skills" TEXT,
    "experience" TEXT,
    "internships" TEXT,
    "projects" TEXT,
    "achievements" TEXT,
    "targetRoles" TEXT,
    "preferredLocations" TEXT,
    "otherInformation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outreach" (
    "id" TEXT NOT NULL,
    "originalPost" TEXT NOT NULL,
    "recruiterName" TEXT,
    "recruiterDesignation" TEXT,
    "recruiterEmail" TEXT,
    "company" TEXT,
    "jobTitle" TEXT,
    "experienceRequirement" TEXT,
    "location" TEXT,
    "workMode" TEXT,
    "joiningRequirement" TEXT,
    "requiredSkills" TEXT,
    "preferredSkills" TEXT,
    "jobDescription" TEXT,
    "applicationInstruction" TEXT,
    "resumeId" TEXT,
    "matchScore" INTEGER,
    "matchAnalysis" TEXT,
    "emailSubject" TEXT,
    "emailBody" TEXT,
    "linkedinDm" TEXT,
    "gmailDraftCreated" BOOLEAN NOT NULL DEFAULT false,
    "gmailDraftId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Outreach_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GmailConnection" (
    "id" TEXT NOT NULL,
    "googleEmail" TEXT NOT NULL,
    "encryptedTokens" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GmailConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMCompany" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "website" TEXT,
    "industry" TEXT,
    "location" TEXT,
    "description" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMCompany_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMContact" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT,
    "email" TEXT,
    "linkedinUrl" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "companyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMApplication" (
    "id" TEXT NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "jobUrl" TEXT,
    "jobDescription" TEXT,
    "location" TEXT,
    "workMode" TEXT,
    "experienceRequirement" TEXT,
    "requiredSkills" TEXT,
    "preferredSkills" TEXT,
    "status" "CRMApplicationStatus" NOT NULL DEFAULT 'NEW',
    "matchScore" INTEGER,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "companyId" TEXT,
    "contactId" TEXT,
    "outreachId" TEXT,
    "resumeId" TEXT,
    "appliedAt" TIMESTAMP(3),
    "repliedAt" TIMESTAMP(3),
    "interviewAt" TIMESTAMP(3),
    "offerAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMActivity" (
    "id" TEXT NOT NULL,
    "type" "CRMActivityType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "activityDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applicationId" TEXT,
    "contactId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CRMActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CRMFollowUp" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" "CRMFollowUpStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMP(3),
    "applicationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CRMFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GmailConnection_googleEmail_key" ON "GmailConnection"("googleEmail");

-- CreateIndex
CREATE INDEX "CRMCompany_name_idx" ON "CRMCompany"("name");

-- CreateIndex
CREATE INDEX "CRMContact_name_idx" ON "CRMContact"("name");

-- CreateIndex
CREATE INDEX "CRMContact_email_idx" ON "CRMContact"("email");

-- CreateIndex
CREATE UNIQUE INDEX "CRMApplication_outreachId_key" ON "CRMApplication"("outreachId");

-- CreateIndex
CREATE INDEX "CRMApplication_status_idx" ON "CRMApplication"("status");

-- CreateIndex
CREATE INDEX "CRMApplication_companyId_idx" ON "CRMApplication"("companyId");

-- CreateIndex
CREATE INDEX "CRMApplication_contactId_idx" ON "CRMApplication"("contactId");

-- CreateIndex
CREATE INDEX "CRMApplication_createdAt_idx" ON "CRMApplication"("createdAt");

-- CreateIndex
CREATE INDEX "CRMApplication_appliedAt_idx" ON "CRMApplication"("appliedAt");

-- CreateIndex
CREATE INDEX "CRMApplication_priority_updatedAt_id_idx" ON "CRMApplication"("priority", "updatedAt", "id");

-- CreateIndex
CREATE INDEX "CRMApplication_status_priority_updatedAt_id_idx" ON "CRMApplication"("status", "priority", "updatedAt", "id");

-- CreateIndex
CREATE INDEX "CRMActivity_applicationId_idx" ON "CRMActivity"("applicationId");

-- CreateIndex
CREATE INDEX "CRMActivity_contactId_idx" ON "CRMActivity"("contactId");

-- CreateIndex
CREATE INDEX "CRMActivity_activityDate_idx" ON "CRMActivity"("activityDate");

-- CreateIndex
CREATE INDEX "CRMFollowUp_dueDate_idx" ON "CRMFollowUp"("dueDate");

-- CreateIndex
CREATE INDEX "CRMFollowUp_status_idx" ON "CRMFollowUp"("status");

-- CreateIndex
CREATE INDEX "CRMFollowUp_applicationId_idx" ON "CRMFollowUp"("applicationId");

-- CreateIndex
CREATE INDEX "CRMFollowUp_status_dueDate_idx" ON "CRMFollowUp"("status", "dueDate");

-- AddForeignKey
ALTER TABLE "Outreach" ADD CONSTRAINT "Outreach_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMContact" ADD CONSTRAINT "CRMContact_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "CRMCompany"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMApplication" ADD CONSTRAINT "CRMApplication_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "CRMCompany"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMApplication" ADD CONSTRAINT "CRMApplication_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "CRMContact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMApplication" ADD CONSTRAINT "CRMApplication_outreachId_fkey" FOREIGN KEY ("outreachId") REFERENCES "Outreach"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMApplication" ADD CONSTRAINT "CRMApplication_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CRMApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "CRMContact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMFollowUp" ADD CONSTRAINT "CRMFollowUp_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CRMApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

