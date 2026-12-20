-- Run as migrator only on a new, migrated database with a fresh SQL-created role.
BEGIN;
DO $$
BEGIN
  IF current_user = 'jobpilot_app' OR NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'jobpilot_app' AND rolcanlogin
      AND NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication)
  ) OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = 'jobpilot_app'::regrole)
  THEN RAISE EXCEPTION 'Use a fresh restricted login with no role memberships'; END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE relnamespace='public'::regnamespace
             AND relowner='jobpilot_app'::regrole)
  THEN RAISE EXCEPTION 'The runtime cannot own database objects'; END IF;
  IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
      AND relname IN ('AiUsage','GmailDraftJob','Resume','CandidateProfile','Outreach','GmailConnection',
      'CRMCompany','CRMContact','CRMApplication','CRMActivity','CRMFollowUp','ProductEvent','ProductFeedback','ActionDecision')
      AND relrowsecurity AND relforcerowsecurity) <> 14
  THEN RAISE EXCEPTION 'Expected all 14 forced RLS tables'; END IF;
END $$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM jobpilot_app;
GRANT USAGE ON SCHEMA public TO jobpilot_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE
  "User","Session","PasswordReset","ApiThrottle","OAuthState","AiUsage","GmailDraftJob",
  "Resume","CandidateProfile","Outreach","GmailConnection","CRMCompany","CRMContact",
  "CRMApplication","CRMActivity","CRMFollowUp","ProductEvent","ProductFeedback","ActionDecision"
  TO jobpilot_app;
DO $$
BEGIN
  IF has_table_privilege('jobpilot_app','public."_prisma_migrations"','SELECT')
    OR has_schema_privilege('jobpilot_app','public','CREATE')
    OR has_database_privilege('jobpilot_app',current_database(),'CREATE')
  THEN RAISE EXCEPTION 'Excessive runtime privileges'; END IF;
END $$;
COMMIT;
