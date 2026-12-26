-- P1-S9: database roles (DATABASE_SCHEMA.md §3). The migration role (the current user) stays the owner of the schema.
--   app_web     DML only, no DDL, statement_timeout 10s
--   app_worker  DML + owner of the pgboss schema, pg_monitor, statement_timeout 120s
--   backup      read-only (nightly logical dump)
-- pdf_worker arrives with PaperGeneration (Phase 3); it gets nothing from the default privileges below.
-- Passwords are NOT set here: a deploy step sets them (DEPLOYMENT §2.6). A role without a password cannot log in
-- over the network.

-- Roles are cluster-wide and may already exist (a second database in the same cluster, or a re-run).
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_web', 'app_worker', 'backup'] LOOP
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION', r);
      END IF;
    EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; -- created concurrently
    END;
  END LOOP;
END $$;

ALTER ROLE app_web SET statement_timeout = '10s';
ALTER ROLE app_worker SET statement_timeout = '120s';
GRANT pg_monitor TO app_worker; -- pg_stat_archiver + pg_ls_waldir() for the WAL alerts (PRD M.10)
GRANT pg_read_all_data TO backup;

-- ───────── application schema ─────────
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO app_web, app_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_web, app_worker;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_web, app_worker;
-- Tables added by later migrations. An append-only table must REVOKE UPDATE, DELETE in its OWN migration, and ALSO be
-- listed in the guarded block below: this file is re-runnable, and the blanket GRANT above would otherwise hand
-- UPDATE/DELETE back on every re-run.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_web, app_worker;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_web, app_worker;

-- The migration history is read by the readiness check, never written by the app. The table is absent
-- in the shadow database `prisma migrate dev` builds, so revoke only where it exists.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE ON "_prisma_migrations" FROM app_web, app_worker;
  END IF;
END $$;

-- Append-only and version history (PRD D.3.2, D.9): the boundary behind the triggers. Version deletes happen only
-- inside the SECURITY DEFINER rollback functions.
REVOKE UPDATE, DELETE ON
  "AuditLog", "QuestionVersion", "McqOption", "McqAnswerKey", "QuestionExplanation", "OptionExplanation",
  "CqSubQuestion", "CqSubQuestionAnswer", "QuestionVersionAsset", "StimulusGroup"
  FROM app_web, app_worker;

-- Append-only tables created by LATER migrations (P2-S8b): absent when this file first runs on a fresh database
-- (0016 creates PaymentAuditLog), present on a re-run. Revoke only where the table exists.
DO $$
BEGIN
  IF to_regclass('public."PaymentAuditLog"') IS NOT NULL THEN
    REVOKE UPDATE, DELETE ON "PaymentAuditLog" FROM app_web, app_worker;
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION rollback_delete_question(uuid, uuid) TO app_worker;
GRANT EXECUTE ON FUNCTION rollback_delete_version(uuid, uuid) TO app_worker;
GRANT EXECUTE ON FUNCTION rollback_delete_stimulus(uuid, uuid) TO app_worker;

-- ───────── pg-boss (DEPLOYMENT §2.4) ─────────
-- The worker creates and migrates the tables at start (with createSchema: false, so it needs no CREATE on the
-- database). Web only enqueues: SELECT + INSERT.
CREATE SCHEMA IF NOT EXISTS pgboss;

-- A database where the worker already ran as the owner: hand everything in pgboss to app_worker.
DO $$
DECLARE o record;
BEGIN
  FOR o IN SELECT c.relname, c.relkind FROM pg_class c
           WHERE c.relnamespace = 'pgboss'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
             AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i') AND c.relkind = 'S')
  LOOP
    EXECUTE format('ALTER %s pgboss.%I OWNER TO app_worker',
                   CASE o.relkind WHEN 'S' THEN 'SEQUENCE' WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW' ELSE 'TABLE' END,
                   o.relname);
  END LOOP;
  FOR o IN SELECT p.oid::regprocedure::text AS sig, p.prokind FROM pg_proc p WHERE p.pronamespace = 'pgboss'::regnamespace LOOP
    EXECUTE format('ALTER %s %s OWNER TO app_worker', CASE o.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END, o.sig);
  END LOOP;
  FOR o IN SELECT t.typname FROM pg_type t WHERE t.typnamespace = 'pgboss'::regnamespace AND t.typtype IN ('e', 'd') LOOP
    EXECUTE format('ALTER TYPE pgboss.%I OWNER TO app_worker', o.typname);
  END LOOP;
END $$;
ALTER SCHEMA pgboss OWNER TO app_worker;

GRANT USAGE ON SCHEMA pgboss TO app_web;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA pgboss TO app_web;
ALTER DEFAULT PRIVILEGES FOR ROLE app_worker IN SCHEMA pgboss GRANT SELECT, INSERT ON TABLES TO app_web;
