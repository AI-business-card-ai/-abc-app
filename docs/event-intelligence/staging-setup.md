# Event Intelligence: isolated staging setup

Written 2026-11-29 for `fix/event-intelligence-prerelease-hardening` @ ced4164 (on the MVP 55fd490; production is b3bffb0). Nothing in this document has been created, applied or enabled. Every action in section 6 needs the owner's approval first.

## 1. What exists today (read-only inventory, 2026-11-29)

**Supabase**
- Exactly one Supabase project is referenced anywhere: production.
  - The live site's client bundle names it.
  - So do the real `.env.local` files in four local worktrees (`abc-app`, `abc-app-csv`, `abc-app-event-intelligence`, `abc-app-landing`) and two PWA tests.
  - These were compared by hash; no value was printed.
- No staging project is referenced anywhere. The Supabase CLI on this machine is not signed in, so the organisation's projects could not be listed. **Only the owner can confirm, in the Supabase dashboard, whether another project exists.**
- Production's Supabase plan and compute size are not known from here.

**Vercel** (team on the **Pro** plan, active)

| Project | Repository | Production branch | Protection | Variables | Latest production |
|---|---|---|---|---|---|
| `abc-card-prod` | AI-business-card-ai/-abc-app | `main` | Vercel Authentication, all except custom domains; 1 automation-bypass entry | 26 | Ready (www.abccard.io) |
| `abc-app-e45x` | same | `main` | same; no bypass | 31, all sensitive (own Supabase, Stripe, Resend, Anthropic) | Error, on every commit |
| `abc-app-launch-final` | same | `main` | same; no bypass | 0 | Error, on every commit |

- No custom environments exist in any project.
- `abc-card-prod` has branch-scoped Preview variables for `landing-champagne` and `auth-2-google-split` (CRM client ids and secrets). Branch scoping is therefore already in use.
- **Preview versus Production in `abc-card-prod`:**
  - Shared by Production and Preview: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_APP_URL`.
  - Production only: `RESEND_API_KEY`, `EXCHANGE_RATE_LIMIT_SALT`, `NATIVE_AUTH_SECRET`, `CRM_TOKEN_ENCRYPTION_KEY` (also on one branch), the HubSpot, Salesforce and Pipedrive credentials.
  - No Stripe variable is set.
  - `ABC_EVENT_INTELLIGENCE` is set nowhere.
- **Protection, as measured:**
  - Every Preview and branch URL redirects anonymous visitors to Vercel sign-in.
  - The team production alias `abc-card-prod-apexpo-s-projects.vercel.app` does too.
  - **The short production domain `abc-card-prod.vercel.app` answers anonymous visitors (200)**, like `www.abccard.io`. Standard Protection treats it as a production domain.

**Repository**
- `docs/launch` plans a staging Supabase project (runbook B.2, release checklist). All of those items are unticked.
- Production has a column added by hand, `abc_profiles.card_bio`, that no migration creates. The migration `20260824130000_profile_credential_containment.sql` grants it, so a database built from the repository alone fails there.

## 2. Production isolation risks found

These are pre-existing and are not changed by this work. Each fix is a production configuration decision for the owner.

1. **Every Preview of `abc-card-prod`, for any branch, runs with the production Supabase URL and service-role key.** Code on any unreviewed branch can read and write production data once deployed. Vercel Authentication limits who can open it, not what the code does.
2. **The production Anthropic key and production app URL are shared with Preview.** Previews cost real AI calls. Auth emails and redirects from a Preview point at the production domain.
3. **Four local worktrees' `.env.local` point at production with the service-role key.** `npm run dev` there writes to production. The test harnesses used for this work run on mocks or PGlite.
4. **`abc-app-e45x` is dormant but holds sensitive Supabase, Stripe, Resend and Anthropic credentials.** They are shared with its Previews, and it attempts a build on every push. `abc-app-launch-final` also builds, and fails, on every push.
5. **`abc-card-prod` has one Protection Bypass for Automation secret.** Per Vercel's docs, a bypass secret works on every deployment of the project, including Previews that carry production credentials.
6. **Schema drift.** Production is known to differ from the repository by `card_bio`. Other hand-made changes are unknown.

## 3. Staging design

**Requirements:**
- an isolated database, auth users and storage;
- separate credentials, with no production keys;
- the flag on only in staging;
- no production data;
- a protected URL.

A Supabase project brings its own database, Auth users and Storage, so a separate Supabase project covers the first four requirements.

| | A. Branch-scoped Preview variables in `abc-card-prod` | B. Separate Vercel project, staging as Preview only (recommended) |
|---|---|---|
| Changes the production project | **Yes**: new variables in `abc-card-prod` | No: `abc-card-prod` is not touched |
| Inheritance | Fail-open. Every variable not overridden is inherited from Preview, which today holds the **production** Supabase URL and service-role key, Anthropic key and app URL. One missed or misspelled override puts staging on production. | Fail-closed. The project starts with no variables; only staging values are added. |
| Effect on Production and other branches | Vercel docs: branch-specific values override "other preview environment variables with the same name" for that branch. Production uses Production variables. Not affected, but by the same project's configuration. | None. A different project, with different variables, logs and bypass secrets. |
| Protection | Preview URLs protected (measured) | Preview URLs protected. **The new project must never get a production deployment or custom domain**: under Standard Protection its short production domain would be public, as `abc-card-prod.vercel.app` is. |
| Extra builds | Only the staging branch, which builds anyway | Every push is offered to the new project. An Ignored Build Step limits it to the staging branch. |
| Cost | $0 | $0 extra on Pro: no per-project fee is stated, and builds are a few cents |

A third possibility is a custom environment in `abc-card-prod`. One is included per project on Pro, with its own variables and branch, and no inheritance. It is fail-closed like B, but it is still a change to the production project, so it is not recommended here.

**Recommendation: B.**
- Create a separate Vercel project, `abc-card-staging`, on the same repository.
- Its variables exist only in its Preview scope, and its Ignored Build Step builds only `staging/event-intelligence`.
- It never has a production deployment or a custom domain.
- It points at a separate Supabase project.

This is the simplest option that is isolated by construction. It needs no change to `abc-card-prod` and cannot inherit a production value.

## 4. Cost and limits

From the official pages, read on 2026-11-29:
- vercel.com/pricing, /docs/plans/pro-plan, /docs/environment-variables, /docs/deployments/environments, /docs/deployment-protection
- supabase.com/pricing, /docs/guides/platform/billing-on-supabase, /manage-your-usage/compute, /backups, /deployment/branching

**Vercel.** The team is already on Pro ($20 per deploying seat per month, with $20 a month of usage credit).
- No per-project fee is stated; basic builds are $0.007 a minute.
- Vercel Authentication is on all plans.
- Password Protection would be $20 per project per month and is not needed.
- **Expected extra: about $0** (a few cents per build).

**Supabase.** The plan is per organisation: "you cannot have both a Pro Plan project and a Free Plan project in the same organization."

| Path | Monthly cost | Limits |
|---|---|---|
| **Free organisation for staging** (recommended, if a free slot exists) | **$0** | Two active free projects across all organisations you own or administer; paused after 1 week of inactivity; 500 MB database, 1 GB storage, 50,000 monthly active users, 5 GB egress; no automatic backups, no point-in-time recovery, no branching |
| Project inside a Pro organisation (e.g. production's, if it is Pro) | **+$10** (Micro compute, about $0.01344 an hour) | The $10 monthly credit covers one Micro project, usually production. Compute is **not** covered by the spend cap. Daily backups kept 7 days. |
| Supabase Branching | about $0.01344 per branch per hour (about $9.80 a month if kept) | Pro only; not covered by credits; branches are data-less by default. More moving parts than a project. |

**Billing risks:**
- A staging project in a paid organisation is billed hourly until deleted.
- Enabling branching or point-in-time recovery adds charges ($100 a month per 7 days of PITR retention).
- Upgrading the staging organisation to Pro adds $25 a month.
- A real Anthropic key on staging would cost per scan. Do not set one; Event Intelligence does not use it.

**Owner checks that settle the cost:**
1. In the Supabase dashboard, check the plan of production's organisation.
2. Count how many active free projects you own across organisations.

## 5. Staging database

**Sequence** (staging project only; verify the target first):

```bash
# Refuse unless the target is the staging project: replace both placeholders, never paste a production URL here.
case "$STAGING_DB_URL" in *"<production-project-ref>"*) echo "REFUSED: production"; exit 1;; esac
psql "$STAGING_DB_URL" -c "select version();"   # PostgreSQL 15 or newer (UNIQUE NULLS NOT DISTINCT)
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -1 -f supabase/schema.sql
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -c "alter table public.abc_profiles add column if not exists card_bio text;"
for f in $(ls supabase/migrations/*.sql | sort); do
  psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -1 -f "$f" || { echo "STOPPED at $f"; break; }
done
```

- That covers all 64 migrations in filename order, each in its own transaction, ending with `20261127120000_event_intelligence_mvp.sql`.
- Eight of them cannot run in PGlite but do run on Supabase, because they touch Realtime, `unaccent` or Storage:
  - 20260624160000, 20260628160000, 20260708160000, 20260722160000
  - 20260723160000, 20260810200000, 20260816120000, 20260918120000
- Storage buckets (`avatars`, `card-media`) are created by the migrations in staging's own Storage.
- Applying with `psql` does not record Supabase CLI migration history. That is fine for a staging database built from scratch, but never run `supabase db push` against it afterwards without repairing that history first.
- Do not run `docs/event-intelligence/rollback-20261127120000.sql` anywhere without a separate decision. It deletes all Event Intelligence data.

**Backup and recovery.** Staging holds only synthetic data.
- **Free path:** take `supabase db dump` before the Event Intelligence migration and before testing. Recovery is rebuilding staging from scratch with the sequence above.
- **Production, later:**
  1. Confirm the latest daily backup.
  2. Take a logical dump.
  3. Apply in a quiet period.
  4. If something goes wrong, recover in this order: the flag off and a redeploy (immediate, keeps data); then the rollback script (removes the feature and its data); then a backup restore (loses writes since the backup).

**Verification on staging** (read-only, or in a transaction that is rolled back):

```sql
-- Schema
select tablename, rowsecurity from pg_tables where tablename like 'intel\_%' order by 1;            -- 8 rows, all true
select count(*) from pg_policies where tablename like 'intel\_%';                                   -- 19
select tgrelid::regclass, tgname from pg_trigger where not tgisinternal and tgname like 'intel\_%'; -- 9
select proname, prosecdef, array_to_string(proconfig, ';'),
       has_function_privilege('anon', oid, 'EXECUTE'), has_function_privilege('authenticated', oid, 'EXECUTE')
  from pg_proc where proname like 'intel\_%' order by 1;                    -- 6 rows: false, search_path="", false, false
select grantee, table_name, string_agg(privilege_type, ',' order by privilege_type)
  from information_schema.role_table_grants where table_name like 'intel\_%' and grantee in ('anon', 'authenticated')
  group by 1, 2 order by 1, 2;                                              -- no anon rows; authenticated as in test M6
-- RLS as an account (after Owner A exists; replace :a). Rolled back, changes nothing.
begin;
select set_config('request.jwt.claims', json_build_object('sub', ':a', 'role', 'authenticated')::text, true);
set local role authenticated;
select count(*) from intel_companies where owner_id is distinct from ':a' and owner_id is not null;  -- 0
select count(*) from intel_matches where user_id <> ':a';                                           -- 0
rollback;
-- Triggers hold for writers that bypass RLS too. Run after Owner A's first import (it needs one private company).
-- Rolled back. Expected: ERROR  intel ownership: a listing must join a company of the same owner
begin;
with e as (insert into intel_events (event_key, name) values ('trigger-probe-2027', 'Trigger probe') returning id)
insert into intel_company_presences (owner_id, event_id, company_id)
  select null, e.id, (select id from intel_companies where owner_id is not null limit 1) from e;
rollback;
```

Account-deletion verification is the per-owner count query in `release-plan.md` §4: every count is 0 for the deleted owner, the other owner is unchanged, and the shared rows are unchanged.

## 6. Setup actions, each needing owner approval

1. **Supabase project.** Create the staging project in a Free organisation, or accept +$10 a month in a paid one. Same region as production (eu-north-1) for parity.
2. **Supabase Auth on staging.**
   - Site URL and redirect URL set to the staging branch URL.
   - Test users created in the dashboard already confirmed, so no sign-up email is needed.
   - No Google or Apple OAuth; test accounts use email and password.
3. **Database.** The owner applies the section 5 sequence and runs the verification queries. The connection string contains the database password, so it stays with the owner.
4. **Vercel project.**
   - Create `abc-card-staging` from the same repository.
   - Ignored Build Step: `if [ "$VERCEL_GIT_COMMIT_REF" = "staging/event-intelligence" ]; then exit 1; else exit 0; fi`. Exit 1 builds; exit 0 skips.
   - Confirm Vercel Authentication is on. Add no custom domain and no bypass secret.
5. **Staging variables, Preview scope only, in `abc-card-staging`:**
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, all from the staging project;
   - `NEXT_PUBLIC_APP_URL`, the staging branch URL;
   - `EXCHANGE_RATE_LIMIT_SALT`, a new random value;
   - `ABC_EVENT_INTELLIGENCE=1`.
   - **Leave unset:** Anthropic, Resend, Stripe, CRM, `CRM_TOKEN_ENCRYPTION_KEY`, `NATIVE_AUTH_SECRET`. The local Event Intelligence flow was tested with only the Supabase variables and the flag.
6. **Branch.** Push `staging/event-intelligence` from the approved commit. `abc-card-prod` also builds a Preview of it, with the flag unset, so every Event Intelligence address there answers 404.
7. **Isolation check before anyone signs in:**
   - Anonymous requests to the staging URL redirect to Vercel sign-in.
   - The deployment's auth requests go to the staging Supabase host, not production. Its host hash must differ from production's `1557d2649e`.
   - If either check fails, delete the deployment and stop.
8. **Test identities** (after 1–7 pass): Owner A and Owner B, on owner-controlled addresses, in staging Auth only. Then run `release-plan.md` §4.
9. **After testing.** Keep or delete the staging project. On a paid organisation it bills hourly until deleted.

None of steps 1–9 changes `abc-card-prod` or production Supabase.
