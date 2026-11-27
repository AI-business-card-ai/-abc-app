-- Event & Expo Intelligence, MVP. Feature-flagged (ABC_EVENT_INTELLIGENCE, off by default).
-- Local only until the owner approves it: never apply this to a hosted database without that decision.
--
-- What changed from the September design (event-intelligence-v1): the catalog tables (events, companies,
-- presences, source records) were shared by every signed-in account and written only by the service role,
-- and an owner's uploaded exhibitor file was written into them. One owner's file was then visible to every
-- other account, and a short file could mark everyone else's listings withdrawn.
--
-- Here every catalog row has an owner_id:
--   NULL      a shared row from an authorised source, written by a server job with the service role only;
--   an owner  a row from that owner's own import, readable and writable by that owner alone.
-- Reads are "shared rows plus your own". Writes by signed-in accounts are only ever to their own rows, and a
-- presence may only join the owner's own company to an event the owner can see.
--
-- No existing table is altered. Every per-owner row cascades away with the account (abc_profiles).

-- ── Catalog ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.intel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  event_key text NOT NULL,
  name text NOT NULL,
  edition_year int,
  organizer text,
  venue text,
  city text,
  country text,
  starts_on date,
  ends_on date,
  website_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intel_events_owner_key UNIQUE NULLS NOT DISTINCT (owner_id, event_key)
);

CREATE TABLE IF NOT EXISTS public.intel_companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  display_name text NOT NULL,
  name_normalized text NOT NULL,
  website_domain text,
  country text,
  description_public text,
  categories text[] NOT NULL DEFAULT '{}',
  merge_candidate_of uuid REFERENCES public.intel_companies (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS intel_companies_owner_domain_key
  ON public.intel_companies (owner_id, website_domain) NULLS NOT DISTINCT
  WHERE website_domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS intel_companies_owner_name_idx
  ON public.intel_companies (owner_id, name_normalized, country);

CREATE TABLE IF NOT EXISTS public.intel_company_presences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.intel_events (id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.intel_companies (id) ON DELETE CASCADE,
  exhibitor_display_name text,
  hall text,
  stand text,
  event_categories text[] NOT NULL DEFAULT '{}',
  event_description text,
  products_services text[] NOT NULL DEFAULT '{}',
  listing_url text,
  status text NOT NULL DEFAULT 'listed' CHECK (status IN ('listed', 'withdrawn')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intel_company_presences_event_company_key UNIQUE (event_id, company_id)
);

CREATE INDEX IF NOT EXISTS intel_company_presences_owner_event_idx
  ON public.intel_company_presences (owner_id, event_id);

CREATE TABLE IF NOT EXISTS public.intel_source_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_record_id text NOT NULL,
  payload_version text NOT NULL DEFAULT 'v1',
  source_url text,
  entity_type text NOT NULL CHECK (entity_type IN ('event', 'company', 'presence')),
  entity_id uuid NOT NULL,
  content_hash text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  source_updated_at timestamptz,
  -- What the listing said when it was imported, so a re-import can say what changed.
  snapshot jsonb,
  CONSTRAINT intel_source_records_owner_record_key
    UNIQUE NULLS NOT DISTINCT (owner_id, provider, provider_record_id, payload_version)
);

CREATE INDEX IF NOT EXISTS intel_source_records_entity_idx
  ON public.intel_source_records (entity_type, entity_id);

-- ── Per owner ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.intel_company_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  company_name text,
  what_we_do text,
  what_we_sell text[] NOT NULL DEFAULT '{}',
  what_we_buy text[] NOT NULL DEFAULT '{}',
  who_we_want_to_meet text,
  target_industries text[] NOT NULL DEFAULT '{}',
  target_company_types text[] NOT NULL DEFAULT '{}',
  capabilities text[] NOT NULL DEFAULT '{}',
  technologies text[] NOT NULL DEFAULT '{}',
  materials text[] NOT NULL DEFAULT '{}',
  certifications text[] NOT NULL DEFAULT '{}',
  geographies text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intel_company_profiles_user_key UNIQUE (user_id),
  CONSTRAINT intel_company_profiles_id_user_id_key UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.intel_event_objectives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.intel_events (id) ON DELETE CASCADE,
  profile_id uuid NOT NULL,
  goals text,
  sell_focus text[] NOT NULL DEFAULT '{}',
  buy_focus text[] NOT NULL DEFAULT '{}',
  partner_focus text[] NOT NULL DEFAULT '{}',
  priority_industries text[] NOT NULL DEFAULT '{}',
  priority_geographies text[] NOT NULL DEFAULT '{}',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intel_event_objectives_user_event_key UNIQUE (user_id, event_id),
  CONSTRAINT intel_event_objectives_id_user_id_key UNIQUE (id, user_id),
  CONSTRAINT intel_event_objectives_profile_owner_fkey
    FOREIGN KEY (profile_id, user_id) REFERENCES public.intel_company_profiles (id, user_id)
    ON UPDATE CASCADE ON DELETE CASCADE
);

-- Written by the matching route with the service role, always for the signed-in owner and only for
-- presences that owner can read; owners read their own.
CREATE TABLE IF NOT EXISTS public.intel_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  objective_id uuid NOT NULL,
  presence_id uuid NOT NULL REFERENCES public.intel_company_presences (id) ON DELETE CASCADE,
  match_type text NOT NULL CHECK (match_type IN ('customer', 'supplier', 'partner')),
  score int NOT NULL CHECK (score >= 0 AND score <= 100),
  engine_version text NOT NULL,
  reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  matched_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intel_matches_objective_presence_type_key UNIQUE (objective_id, presence_id, match_type),
  CONSTRAINT intel_matches_id_user_id_key UNIQUE (id, user_id),
  CONSTRAINT intel_matches_objective_owner_fkey
    FOREIGN KEY (objective_id, user_id) REFERENCES public.intel_event_objectives (id, user_id)
    ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS intel_matches_objective_score_idx
  ON public.intel_matches (objective_id, score DESC);

-- A company the owner decided to meet, and the visit plan's row.
CREATE TABLE IF NOT EXISTS public.intel_meeting_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.abc_profiles (id) ON DELETE CASCADE,
  match_id uuid NOT NULL,
  event_id uuid NOT NULL REFERENCES public.intel_events (id) ON DELETE CASCADE,
  presence_id uuid NOT NULL REFERENCES public.intel_company_presences (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'saved' CHECK (status IN ('saved', 'planned', 'skipped')),
  priority int NOT NULL DEFAULT 2 CHECK (priority >= 1 AND priority <= 3),
  private_note text,
  scheduled_for timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intel_meeting_targets_user_match_key UNIQUE (user_id, match_id),
  CONSTRAINT intel_meeting_targets_match_owner_fkey
    FOREIGN KEY (match_id, user_id) REFERENCES public.intel_matches (id, user_id)
    ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS intel_meeting_targets_event_idx
  ON public.intel_meeting_targets (user_id, event_id);

-- ── Row level security: catalog ─────────────────────────────────────────

ALTER TABLE public.intel_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intel_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intel_company_presences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intel_source_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "intel_events_read_shared_or_own" ON public.intel_events;
CREATE POLICY "intel_events_read_shared_or_own" ON public.intel_events
  FOR SELECT TO authenticated USING (owner_id IS NULL OR owner_id = auth.uid());
DROP POLICY IF EXISTS "intel_events_insert_own" ON public.intel_events;
CREATE POLICY "intel_events_insert_own" ON public.intel_events
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "intel_events_update_own" ON public.intel_events;
CREATE POLICY "intel_events_update_own" ON public.intel_events
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "intel_events_delete_own" ON public.intel_events;
CREATE POLICY "intel_events_delete_own" ON public.intel_events
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "intel_companies_read_shared_or_own" ON public.intel_companies;
CREATE POLICY "intel_companies_read_shared_or_own" ON public.intel_companies
  FOR SELECT TO authenticated USING (owner_id IS NULL OR owner_id = auth.uid());
DROP POLICY IF EXISTS "intel_companies_insert_own" ON public.intel_companies;
-- "Possibly the same as" may only point at a company this owner can see.
CREATE POLICY "intel_companies_insert_own" ON public.intel_companies
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND (merge_candidate_of IS NULL OR EXISTS (SELECT 1 FROM public.intel_companies c WHERE c.id = intel_companies.merge_candidate_of)));
DROP POLICY IF EXISTS "intel_companies_update_own" ON public.intel_companies;
CREATE POLICY "intel_companies_update_own" ON public.intel_companies
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid() AND (merge_candidate_of IS NULL OR EXISTS (SELECT 1 FROM public.intel_companies c WHERE c.id = intel_companies.merge_candidate_of)));
DROP POLICY IF EXISTS "intel_companies_delete_own" ON public.intel_companies;
CREATE POLICY "intel_companies_delete_own" ON public.intel_companies
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "intel_presences_read_shared_or_own" ON public.intel_company_presences;
CREATE POLICY "intel_presences_read_shared_or_own" ON public.intel_company_presences
  FOR SELECT TO authenticated USING (owner_id IS NULL OR owner_id = auth.uid());
DROP POLICY IF EXISTS "intel_presences_insert_own" ON public.intel_company_presences;
CREATE POLICY "intel_presences_insert_own" ON public.intel_company_presences
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.intel_companies c WHERE c.id = intel_company_presences.company_id AND c.owner_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.intel_events e WHERE e.id = intel_company_presences.event_id AND (e.owner_id IS NULL OR e.owner_id = auth.uid()))
  );
DROP POLICY IF EXISTS "intel_presences_update_own" ON public.intel_company_presences;
CREATE POLICY "intel_presences_update_own" ON public.intel_company_presences
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.intel_companies c WHERE c.id = intel_company_presences.company_id AND c.owner_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.intel_events e WHERE e.id = intel_company_presences.event_id AND (e.owner_id IS NULL OR e.owner_id = auth.uid()))
  );
DROP POLICY IF EXISTS "intel_presences_delete_own" ON public.intel_company_presences;
CREATE POLICY "intel_presences_delete_own" ON public.intel_company_presences
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "intel_source_records_read_own" ON public.intel_source_records;
CREATE POLICY "intel_source_records_read_own" ON public.intel_source_records
  FOR SELECT TO authenticated USING (owner_id = auth.uid());
DROP POLICY IF EXISTS "intel_source_records_insert_own" ON public.intel_source_records;
CREATE POLICY "intel_source_records_insert_own" ON public.intel_source_records
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "intel_source_records_update_own" ON public.intel_source_records;
CREATE POLICY "intel_source_records_update_own" ON public.intel_source_records
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

-- ── Row level security: per owner ───────────────────────────────────────

ALTER TABLE public.intel_company_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intel_event_objectives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intel_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intel_meeting_targets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "intel_profiles_all_own" ON public.intel_company_profiles;
CREATE POLICY "intel_profiles_all_own" ON public.intel_company_profiles
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "intel_objectives_all_own" ON public.intel_event_objectives;
CREATE POLICY "intel_objectives_all_own" ON public.intel_event_objectives
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.intel_events e WHERE e.id = intel_event_objectives.event_id AND (e.owner_id IS NULL OR e.owner_id = auth.uid()))
  );
DROP POLICY IF EXISTS "intel_matches_read_own" ON public.intel_matches;
CREATE POLICY "intel_matches_read_own" ON public.intel_matches
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "intel_targets_all_own" ON public.intel_meeting_targets;
-- A target names the owner's own match, and the listing that match is about, at a fair the owner can see.
CREATE POLICY "intel_targets_all_own" ON public.intel_meeting_targets
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.intel_matches m
      WHERE m.id = intel_meeting_targets.match_id AND m.user_id = auth.uid() AND m.presence_id = intel_meeting_targets.presence_id
    )
    AND EXISTS (
      SELECT 1 FROM public.intel_company_presences p
      WHERE p.id = intel_meeting_targets.presence_id AND p.event_id = intel_meeting_targets.event_id
    )
  );

-- ── Ownership rules for every writer ────────────────────────────────────
-- Row level security binds signed-in accounts; the service role bypasses it, and the matching route
-- writes matches with the service role. Without these checks "a match only names a listing its owner can
-- see" would rest on application code alone. Each runs after the row is written and before the statement
-- completes, so a signed-in account is still refused by its policy first, and any writer is refused here:
--   * a catalog row keeps the owner it was written with;
--   * a company is only marked "possibly the same as" a shared company or one of its own owner;
--   * a listing joins a company of its own owner to a shared event or one of its own owner, so a shared
--     listing only ever stands on shared rows and deleting an account can never cascade into one;
--   * goals are set for a shared event or one of their owner;
--   * a match names a listing its owner can see, at its objective's own event;
--   * a target names its match's listing, at that listing's event.

CREATE OR REPLACE FUNCTION public.intel_owner_unchanged()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'intel ownership: the owner of a % row cannot change', TG_TABLE_NAME USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.intel_companies_merge_check()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.merge_candidate_of IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.intel_companies c
    WHERE c.id = NEW.merge_candidate_of AND (c.owner_id IS NULL OR c.owner_id = NEW.owner_id)
  ) THEN
    RAISE EXCEPTION 'intel ownership: a company may only resemble a shared company or one of its own owner' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.intel_presences_owner_check()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.intel_companies c
    WHERE c.id = NEW.company_id AND c.owner_id IS NOT DISTINCT FROM NEW.owner_id
  ) THEN
    RAISE EXCEPTION 'intel ownership: a listing must join a company of the same owner' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.intel_events e
    WHERE e.id = NEW.event_id AND (e.owner_id IS NULL OR e.owner_id = NEW.owner_id)
  ) THEN
    RAISE EXCEPTION 'intel ownership: a listing must be at a shared event or one of the same owner' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.intel_objectives_event_check()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.intel_events e
    WHERE e.id = NEW.event_id AND (e.owner_id IS NULL OR e.owner_id = NEW.user_id)
  ) THEN
    RAISE EXCEPTION 'intel ownership: goals must be for a shared event or one of the same owner' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.intel_matches_listing_check()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.intel_company_presences p
    JOIN public.intel_event_objectives o ON o.id = NEW.objective_id
    WHERE p.id = NEW.presence_id
      AND p.event_id = o.event_id
      AND (p.owner_id IS NULL OR p.owner_id = NEW.user_id)
  ) THEN
    RAISE EXCEPTION 'intel ownership: a match must name a listing its owner can see, at its objective''s event' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.intel_targets_listing_check()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.intel_matches m
    JOIN public.intel_company_presences p ON p.id = m.presence_id
    WHERE m.id = NEW.match_id
      AND m.presence_id = NEW.presence_id
      AND p.event_id = NEW.event_id
  ) THEN
    RAISE EXCEPTION 'intel ownership: a target must name its match''s listing, at that listing''s event' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS intel_events_owner_unchanged ON public.intel_events;
CREATE CONSTRAINT TRIGGER intel_events_owner_unchanged
  AFTER UPDATE OF owner_id ON public.intel_events
  FOR EACH ROW EXECUTE FUNCTION public.intel_owner_unchanged();
DROP TRIGGER IF EXISTS intel_companies_owner_unchanged ON public.intel_companies;
CREATE CONSTRAINT TRIGGER intel_companies_owner_unchanged
  AFTER UPDATE OF owner_id ON public.intel_companies
  FOR EACH ROW EXECUTE FUNCTION public.intel_owner_unchanged();
DROP TRIGGER IF EXISTS intel_presences_owner_unchanged ON public.intel_company_presences;
CREATE CONSTRAINT TRIGGER intel_presences_owner_unchanged
  AFTER UPDATE OF owner_id ON public.intel_company_presences
  FOR EACH ROW EXECUTE FUNCTION public.intel_owner_unchanged();
DROP TRIGGER IF EXISTS intel_source_records_owner_unchanged ON public.intel_source_records;
CREATE CONSTRAINT TRIGGER intel_source_records_owner_unchanged
  AFTER UPDATE OF owner_id ON public.intel_source_records
  FOR EACH ROW EXECUTE FUNCTION public.intel_owner_unchanged();

DROP TRIGGER IF EXISTS intel_companies_merge_check ON public.intel_companies;
CREATE CONSTRAINT TRIGGER intel_companies_merge_check
  AFTER INSERT OR UPDATE OF merge_candidate_of ON public.intel_companies
  FOR EACH ROW EXECUTE FUNCTION public.intel_companies_merge_check();
DROP TRIGGER IF EXISTS intel_presences_owner_check ON public.intel_company_presences;
CREATE CONSTRAINT TRIGGER intel_presences_owner_check
  AFTER INSERT OR UPDATE OF owner_id, company_id, event_id ON public.intel_company_presences
  FOR EACH ROW EXECUTE FUNCTION public.intel_presences_owner_check();
DROP TRIGGER IF EXISTS intel_objectives_event_check ON public.intel_event_objectives;
CREATE CONSTRAINT TRIGGER intel_objectives_event_check
  AFTER INSERT OR UPDATE OF user_id, event_id ON public.intel_event_objectives
  FOR EACH ROW EXECUTE FUNCTION public.intel_objectives_event_check();
DROP TRIGGER IF EXISTS intel_matches_listing_check ON public.intel_matches;
CREATE CONSTRAINT TRIGGER intel_matches_listing_check
  AFTER INSERT OR UPDATE OF user_id, objective_id, presence_id ON public.intel_matches
  FOR EACH ROW EXECUTE FUNCTION public.intel_matches_listing_check();
DROP TRIGGER IF EXISTS intel_targets_listing_check ON public.intel_meeting_targets;
CREATE CONSTRAINT TRIGGER intel_targets_listing_check
  AFTER INSERT OR UPDATE OF match_id, event_id, presence_id ON public.intel_meeting_targets
  FOR EACH ROW EXECUTE FUNCTION public.intel_targets_listing_check();

REVOKE ALL ON FUNCTION public.intel_owner_unchanged() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.intel_companies_merge_check() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.intel_presences_owner_check() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.intel_objectives_event_check() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.intel_matches_listing_check() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.intel_targets_listing_check() FROM PUBLIC, anon, authenticated;

-- ── Grants ──────────────────────────────────────────────────────────────

REVOKE ALL ON public.intel_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.intel_companies FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.intel_company_presences FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.intel_source_records FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.intel_company_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.intel_event_objectives FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.intel_matches FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.intel_meeting_targets FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_companies TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_company_presences TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.intel_source_records TO authenticated;

GRANT SELECT, INSERT ON public.intel_company_profiles TO authenticated;
GRANT UPDATE (
  company_name, what_we_do, what_we_sell, what_we_buy, who_we_want_to_meet,
  target_industries, target_company_types, capabilities, technologies,
  materials, certifications, geographies, updated_at
) ON public.intel_company_profiles TO authenticated;
GRANT SELECT, INSERT ON public.intel_event_objectives TO authenticated;
GRANT UPDATE (
  goals, sell_focus, buy_focus, partner_focus,
  priority_industries, priority_geographies, notes, updated_at
) ON public.intel_event_objectives TO authenticated;
GRANT SELECT ON public.intel_matches TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.intel_meeting_targets TO authenticated;
GRANT UPDATE (status, priority, private_note, scheduled_for, updated_at)
  ON public.intel_meeting_targets TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_events TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_companies TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_company_presences TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_source_records TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_company_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_event_objectives TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_matches TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intel_meeting_targets TO service_role;

NOTIFY pgrst, 'reload schema';
