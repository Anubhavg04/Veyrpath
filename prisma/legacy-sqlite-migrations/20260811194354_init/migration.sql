-- CreateTable
CREATE TABLE "Resume" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "extractedText" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "CandidateProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Outreach" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Outreach_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GmailConnection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "googleEmail" TEXT NOT NULL,
    "encryptedTokens" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "GmailConnection_googleEmail_key" ON "GmailConnection"("googleEmail");
