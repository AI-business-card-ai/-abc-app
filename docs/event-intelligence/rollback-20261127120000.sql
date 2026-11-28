-- Rollback for supabase/migrations/20261127120000_event_intelligence_mvp.sql
--
-- NOT a migration: it lives outside supabase/migrations so no tool applies it. Run it by hand, only with the
-- owner's approval, and only after the feature flag ABC_EVENT_INTELLIGENCE is off in every environment that
-- uses this database and those deployments have been redeployed.
--
-- IRREVERSIBLE FOR DATA: it deletes every Event Intelligence row (owners' imported lists, profiles, goals,
-- matches, targets and notes). Export them first if anyone needs them.
--
-- It touches nothing else. Tables are dropped in dependency order and WITHOUT CASCADE, so if anything outside
-- Event Intelligence has come to depend on these objects the rollback stops with an error instead of quietly
-- dropping it. Dropping a table drops its policies, triggers, indexes, constraints and grants with it.
-- Re-running it is safe (IF EXISTS); applying the migration again afterwards recreates everything.
-- Rehearsed in scripts/test-event-intelligence-mvp.ts (section M).

BEGIN;

DROP TABLE IF EXISTS public.intel_meeting_targets;
DROP TABLE IF EXISTS public.intel_matches;
DROP TABLE IF EXISTS public.intel_event_objectives;
DROP TABLE IF EXISTS public.intel_company_profiles;
DROP TABLE IF EXISTS public.intel_source_records;
DROP TABLE IF EXISTS public.intel_company_presences;
DROP TABLE IF EXISTS public.intel_companies;
DROP TABLE IF EXISTS public.intel_events;

DROP FUNCTION IF EXISTS public.intel_owner_unchanged();
DROP FUNCTION IF EXISTS public.intel_companies_merge_check();
DROP FUNCTION IF EXISTS public.intel_presences_owner_check();
DROP FUNCTION IF EXISTS public.intel_objectives_event_check();
DROP FUNCTION IF EXISTS public.intel_matches_listing_check();
DROP FUNCTION IF EXISTS public.intel_targets_listing_check();

COMMIT;

NOTIFY pgrst, 'reload schema';
