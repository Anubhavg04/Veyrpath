-- DropIndex
DROP INDEX "GmailConnection_googleEmail_key";

-- AlterTable
ALTER TABLE "Resume" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "CandidateProfile" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "Outreach" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "GmailConnection" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "CRMCompany" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "CRMContact" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "CRMApplication" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "CRMActivity" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "CRMFollowUp" ADD COLUMN     "userId" TEXT;

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "PasswordReset" (
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "ApiThrottle" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiThrottle_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "OAuthState" (
    "tokenHash" TEXT NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "verifier" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OAuthState_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "AiUsage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reservedTokens" INTEGER NOT NULL,
    "actualTokens" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GmailDraftJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "draftId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GmailDraftJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "PasswordReset_userId_idx" ON "PasswordReset"("userId");

-- CreateIndex
CREATE INDEX "ApiThrottle_expiresAt_idx" ON "ApiThrottle"("expiresAt");

-- CreateIndex
CREATE INDEX "OAuthState_sessionHash_idx" ON "OAuthState"("sessionHash");

-- CreateIndex
CREATE INDEX "AiUsage_userId_createdAt_idx" ON "AiUsage"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AiUsage_userId_requestKey_status_idx" ON "AiUsage"("userId", "requestKey", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GmailDraftJob_userId_requestKey_key" ON "GmailDraftJob"("userId", "requestKey");

-- CreateIndex
CREATE INDEX "Resume_userId_idx" ON "Resume"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateProfile_userId_key" ON "CandidateProfile"("userId");

-- CreateIndex
CREATE INDEX "Outreach_userId_idx" ON "Outreach"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GmailConnection_userId_key" ON "GmailConnection"("userId");

-- CreateIndex
CREATE INDEX "CRMCompany_userId_idx" ON "CRMCompany"("userId");

-- CreateIndex
CREATE INDEX "CRMContact_userId_idx" ON "CRMContact"("userId");

-- CreateIndex
CREATE INDEX "CRMApplication_userId_idx" ON "CRMApplication"("userId");

-- CreateIndex
CREATE INDEX "CRMActivity_userId_idx" ON "CRMActivity"("userId");

-- CreateIndex
CREATE INDEX "CRMFollowUp_userId_idx" ON "CRMFollowUp"("userId");

-- AddForeignKey
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateProfile" ADD CONSTRAINT "CandidateProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Outreach" ADD CONSTRAINT "Outreach_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailConnection" ADD CONSTRAINT "GmailConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMCompany" ADD CONSTRAINT "CRMCompany_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMContact" ADD CONSTRAINT "CRMContact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMApplication" ADD CONSTRAINT "CRMApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMActivity" ADD CONSTRAINT "CRMActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CRMFollowUp" ADD CONSTRAINT "CRMFollowUp_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthState" ADD CONSTRAINT "OAuthState_sessionHash_fkey" FOREIGN KEY ("sessionHash") REFERENCES "Session"("tokenHash") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiUsage" ADD CONSTRAINT "AiUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailDraftJob" ADD CONSTRAINT "GmailDraftJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE FUNCTION jobpilot_assign_owner() RETURNS trigger LANGUAGE plpgsql AS $owner$
BEGIN
  IF NEW."userId" IS NULL THEN
    NEW."userId" := nullif(current_setting('jobpilot.user_id', true), '');
  END IF;
  RETURN NEW;
END $owner$;

-- NULL ownership retains older data privately until an explicitly approved import.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['Resume','CandidateProfile','Outreach','GmailConnection','CRMCompany',
    'CRMContact','CRMApplication','CRMActivity','CRMFollowUp'] LOOP
    EXECUTE format('CREATE TRIGGER a_jobpilot_assign_owner BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION jobpilot_assign_owner()', table_name);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY jobpilot_owner ON %I USING ("userId" = nullif(current_setting(''jobpilot.user_id'', true), '''')) WITH CHECK ("userId" = nullif(current_setting(''jobpilot.user_id'', true), ''''))',
      table_name
    );
  END LOOP;
END $$;

-- Foreign-key checks alone do not establish tenant ownership.
CREATE FUNCTION jobpilot_owned_references() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  index integer;
  reference_id text;
  reference_owner text;
BEGIN
  IF NEW."userId" IS NULL THEN RETURN NEW; END IF;
  FOR index IN 0 .. TG_NARGS / 2 - 1 LOOP
    reference_id := to_jsonb(NEW) ->> TG_ARGV[index * 2];
    IF reference_id IS NOT NULL THEN
      reference_owner := NULL;
      EXECUTE format('SELECT "userId" FROM %I WHERE id = $1', TG_ARGV[index * 2 + 1])
        INTO reference_owner USING reference_id;
      IF reference_owner IS DISTINCT FROM NEW."userId" THEN
        RAISE EXCEPTION 'Related record unavailable' USING ERRCODE = '23503';
      END IF;
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER outreach_owner_refs BEFORE INSERT OR UPDATE ON "Outreach"
  FOR EACH ROW EXECUTE FUNCTION jobpilot_owned_references('resumeId', 'Resume');
CREATE TRIGGER contact_owner_refs BEFORE INSERT OR UPDATE ON "CRMContact"
  FOR EACH ROW EXECUTE FUNCTION jobpilot_owned_references('companyId', 'CRMCompany');
CREATE TRIGGER application_owner_refs BEFORE INSERT OR UPDATE ON "CRMApplication"
  FOR EACH ROW EXECUTE FUNCTION jobpilot_owned_references('companyId','CRMCompany','contactId','CRMContact','resumeId','Resume','outreachId','Outreach');
CREATE TRIGGER activity_owner_refs BEFORE INSERT OR UPDATE ON "CRMActivity"
  FOR EACH ROW EXECUTE FUNCTION jobpilot_owned_references('applicationId','CRMApplication','contactId','CRMContact');
CREATE TRIGGER follow_up_owner_refs BEFORE INSERT OR UPDATE ON "CRMFollowUp"
  FOR EACH ROW EXECUTE FUNCTION jobpilot_owned_references('applicationId','CRMApplication');

CREATE UNIQUE INDEX resume_one_default_per_user ON "Resume" ("userId") WHERE "isDefault" AND "userId" IS NOT NULL;
CREATE UNIQUE INDEX company_normalized_name_per_user ON "CRMCompany" ("userId", lower(btrim("name"))) WHERE "userId" IS NOT NULL;
CREATE UNIQUE INDEX contact_normalized_email_per_user ON "CRMContact" ("userId", lower(btrim("email"))) WHERE "userId" IS NOT NULL AND "email" IS NOT NULL;
ALTER TABLE "Resume" ADD COLUMN "fileBytes" BYTEA;
ALTER TABLE "Outreach" ADD COLUMN "requestKey" TEXT, ADD COLUMN "scoringVersion" TEXT;
CREATE UNIQUE INDEX "Outreach_userId_requestKey_key" ON "Outreach" ("userId", "requestKey");
ALTER TABLE "AiUsage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AiUsage" FORCE ROW LEVEL SECURITY;
CREATE POLICY jobpilot_owner ON "AiUsage" USING ("userId" = nullif(current_setting('jobpilot.user_id', true), '')) WITH CHECK ("userId" = nullif(current_setting('jobpilot.user_id', true), ''));
ALTER TABLE "GmailDraftJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GmailDraftJob" FORCE ROW LEVEL SECURITY;
CREATE POLICY jobpilot_owner ON "GmailDraftJob" USING ("userId" = nullif(current_setting('jobpilot.user_id', true), '')) WITH CHECK ("userId" = nullif(current_setting('jobpilot.user_id', true), ''));

ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
