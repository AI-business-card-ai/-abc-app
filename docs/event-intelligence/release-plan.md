# Event Intelligence: staging and release plan

Written 2026-11-28. Production is b3bffb0. The MVP is 55fd490 on `feature/event-intelligence-mvp`, with pre-release hardening on `fix/event-intelligence-prerelease-hardening`. The feature flag `ABC_EVENT_INTELLIGENCE` is off everywhere. The migration has been applied to no hosted database.

Every step below that touches infrastructure, a database or real accounts needs the owner's explicit approval first. This document is the plan, not a record of it being done.

## 1. Migration readiness (verified locally)

`supabase/migrations/20261127120000_event_intelligence_mvp.sql`, rehearsed in PGlite (PostgreSQL 18.3) by `npm run test:event-intelligence-mvp`, sections R, I, V, W and M:

| Property | Result | Check |
|---|---|---|
| Compatibility | Needs PostgreSQL 15+ (`UNIQUE NULLS NOT DISTINCT`). Everything else is older syntax. | M1 |
| Additive | Changes no existing table, column, key, index, policy, trigger, function or grant. | M2, CRM D2d |
| Schema | Exactly eight `intel_*` tables, row level security on each. | M3 |
| Re-run | Applying it twice is a no-op, including on a database full of imports. | M4, M4b |
| Ownership | Shared-or-own reads, own-only writes, WITH CHECK on every write policy. | R, I, W |
| Service role | Six AFTER constraint triggers hold the same rules for writers that bypass RLS. | V0–V12 |
| Cross-owner keys | Goals, matches and targets use composite (id, user_id) keys. Nothing outside the feature references it. | M9b, M9c |
| NULL uniqueness | Shared rows stay unique (NULL owner is not distinct), owners stay apart. | I11–I12b |
| Deletion | Every table cascades from `abc_profiles`. Shared rows and other accounts survive. | M9, R26–R28, account-deletion E1–E3 |
| Grants | Anonymous: none. Signed-in accounts: exactly the privileges the feature needs, and no id, owner or link column is editable. | M5–M7 |
| Functions | Run with the writer's rights, empty `search_path`, and callable by neither visitors nor accounts. | M8 |
| Rollback | `docs/event-intelligence/rollback-20261127120000.sql` removes exactly the feature and leaves everything else identical. It refuses, dropping nothing, if anything else depends on the feature. Re-running it is harmless, and the migration re-applies cleanly afterwards. | M10–M15 |

**Owner pre-checks on any hosted database, before applying (read-only):**

```sql
select version();                                                    -- must be PostgreSQL 15 or newer
select count(*) from pg_tables where tablename like 'intel\_%';      -- must be 0
select count(*) from pg_proc where proname like 'intel\_%';          -- must be 0
```

Take a backup or confirm point-in-time recovery first.

Apply the file inside one transaction, so it lands completely or not at all. If your tool does not wrap it, wrap it yourself in `BEGIN; … COMMIT;`. Nothing in it needs to run outside a transaction.

**Post-checks after applying (read-only):**

```sql
select tablename, rowsecurity from pg_tables where tablename like 'intel\_%' order by 1;          -- 8 rows, all true
select count(*) from pg_policies where tablename like 'intel\_%';                                 -- 19
select count(*) from pg_trigger where not tgisinternal and tgname like 'intel\_%';                -- 9
select proname, prosecdef, has_function_privilege('authenticated', oid, 'EXECUTE')
  from pg_proc where proname like 'intel\_%' order by 1;                                          -- 6 rows, false, false
```

## 2. Staging: what exists today

**No isolated staging database is verified.** What was checked on 2026-11-28:

- **Vercel `abc-card-prod`:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` each have a single entry scoped to Production and Preview together. Preview deployments therefore use the same Supabase project as Production. **A Preview is not staging.** Enabling the flag on a Preview would point the feature at the production database.
- **The other two Vercel projects on this repository** (`abc-app-e45x`, `abc-app-launch-final`) fail to build on every commit, including production b3bffb0. Their database settings were not inspected, because doing so would mean linking those projects locally.
- **Supabase CLI:** not signed in on this machine, so the organisation's projects could not be listed.
- **The launch documents** (`docs/launch/owner-launch-runbook.md` B.2, `final-release-checklist.md`) plan a staging Supabase project. Every staging checklist item is still unticked.

**Needed before any staging validation (owner decisions):**

- A separate Supabase project for staging. This may change the Supabase bill; approval required.
- Its URL and keys.
- Confirmation that it holds no real customer data.

## 3. Staging deployment plan (feature on, protection on)

Do none of this without approval.

1. **Staging database.**
   1. In the staging Supabase project, apply `supabase/schema.sql`, then every migration in `supabase/migrations` in filename order, as production has them. Use `docs/launch/migration-rehearsal.md` for the older ones.
   2. Run the section 1 pre-checks, then apply `20261127120000_event_intelligence_mvp.sql`, then run the post-checks.
2. **Staging branch.**
   1. Push a branch from `fix/event-intelligence-prerelease-hardening`, for example `staging/event-intelligence`.
   2. Never point a branch that Production builds from at staging.
3. **Branch-scoped Vercel variables.** In `abc-card-prod`, under Environment Variables, choose Preview and that git branch only. Set the staging values of `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`, plus `ABC_EVENT_INTELLIGENCE=1`. Branch-scoped values override the shared Preview values for that branch only.
4. **Keep protection on.** Leave Vercel Deployment Protection enabled. Testers sign in to Vercel to reach the deployment.
5. **Verify before anyone signs in.** Confirm the deployment's client bundle names the staging Supabase host, not the production one: in the browser's network tab, auth requests must go to the staging host. If it shows the production host, stop and remove the flag.
6. **Supabase Auth on staging.** Add the staging deployment URL to the staging project's Auth redirect URLs, or sign-in links will not return to it.

## 4. Real-auth test plan (two accounts, staging only)

**Prerequisites**
- Two test accounts the owner creates and authorises in the **staging** project only: A and B, with non-customer email addresses.
- No production test users.
- Two separate browser profiles, plus one phone.
- The synthetic list below, saved as `exhibitors.csv`. Its companies are invented and its domains are `example` domains.

```csv
Company,Website,Country,Hall,Stand,Categories,Description,Contact person,Email
Northwind Precision GmbH,northwind-precision.example,DE,Hall 3,3-110,CNC machining;Precision parts,Turned and milled aluminium parts for automation equipment,Test Person,test.person@northwind-precision.example
NORTHWIND PRECISION,https://www.northwind-precision.example/,DE,Hall 3,3-110,CNC machining,Same company listed twice,,
Contoso Sensors,contoso-sensors.example,AT,Hall 5,5-020,Sensors;Automation,Pressure and position sensors for automated production lines,,
Tailspin Robotics,tailspin-robotics.example,PL,Hall 2,2-200,Robotics;Automation,Collaborative robot arms and grippers,,
Fabrikam Packaging,fabrikam-packaging.example,CZ,Hall 1,1-001,Packaging,Corrugated packaging and pallets,,
Woodgrove Textiles,woodgrove-textiles.example,PT,Hall 9,9-310,Textiles,Technical fabrics for upholstery,,
Lumen Drives,lumen-drives.example,DE,Hall 5,5-044,Electric motors;Automation,Servo motors and drives for machine builders,,
Unidentified Stand Co,,DE,Hall 4,4-100,Automation,No website or id in the export,,
```

Record the result of every step. A step passes only if everything in its "Expect" column holds.

| # | Who | Do | Expect |
|---|---|---|---|
| 1 | Signed out | Open `/events/intelligence`; POST `/api/event-intelligence/match` | Sent to `/login`; API answers 401 |
| 2 | A | Events | "Exhibitor matching" link is shown |
| 3 | A | Import `exhibitors.csv` for "Staging Fair 2027", year 2027 | Preview: "Import 6 companies", a skipped-row notice. After import: "6 exhibitors added" |
| 4 | A | Set up (under "Add more detail"). What we do: "We build automated assembly lines for small factories." What we need or buy: "CNC machining, sensors, servo motors". Who we want to meet: "Suppliers of precision parts, sensors and drives for automation". Target industries: "Automation". Countries: "DE, AT, PL". | Saved; the event page offers matching |
| 5 | A | Run matching | Ranked list. Northwind, Contoso and Lumen are near the top; Woodgrove and Fabrikam are absent. Each row says why |
| 6 | A | Open "Why ABC suggests" on one match | "From the listing" is separate from "ABC analysis"; the source reads "a list you imported" |
| 7 | A | Save two targets; set one to "Must meet"; write a private note; reload | Priority and note persist. The plan groups them by priority, with halls |
| 8 | B | Hub, then A's fair, plan and match addresses (copied from A) | Hub lists nothing of A's. Each address shows "Page not found"; no A company name or note appears anywhere |
| 9 | B | POST `/api/event-intelligence/match` with A's event key; POST `/targets` with A's match id | 404 for both. Nothing is written |
| 10 | B | Import the same file | B gets its own six companies. A's counts are unchanged (query below) |
| 11 | A | Two tabs open. Sign out in tab 1, then use tab 2 | Tab 2 lands on `/login`; none of A's data is shown. Back/forward shows no A data |
| 12 | A then B | Same browser. A signs out, B signs in, then use Back | Only B's data appears, on every page and after Back |
| 13 | A | End A's sessions server-side from the staging Supabase project, then navigate | The next navigation lands on `/login`; no A data |
| 14 | A | Let the access token expire (or shorten the staging token lifetime), then navigate | Session refreshes, or ends on `/login`. Never another account's data |
| 15 | Owner | Remove the branch-scoped `ABC_EVENT_INTELLIGENCE`, redeploy, repeat 1–2 and 8 as A | No Events link; every page shows not-found; the API answers 404. Restore the flag afterwards for step 16 |
| 16 | A | Delete account A at `/account-deletion` | Signed out; A cannot sign in. The queries below show 0 rows for A, B unchanged, shared rows unchanged |

**Verification queries (read-only, staging SQL editor).** Replace `:a` and `:b` with the two accounts' ids.

```sql
select 'events' t, count(*) from intel_events where owner_id = :a
union all select 'companies', count(*) from intel_companies where owner_id = :a
union all select 'presences', count(*) from intel_company_presences where owner_id = :a
union all select 'sources', count(*) from intel_source_records where owner_id = :a
union all select 'profiles', count(*) from intel_company_profiles where user_id = :a
union all select 'objectives', count(*) from intel_event_objectives where user_id = :a
union all select 'matches', count(*) from intel_matches where user_id = :a
union all select 'targets', count(*) from intel_meeting_targets where user_id = :a;
-- Repeat with :b. After step 16, every A count is 0 and every B count is as before.
select count(*) from intel_company_presences p join intel_companies c on c.id = p.company_id
  where p.owner_id is distinct from c.owner_id;                                     -- always 0
select count(*) from intel_matches m join intel_company_presences p on p.id = m.presence_id
  where p.owner_id is not null and p.owner_id <> m.user_id;                         -- always 0
```

Steps 11–14 mirror the automated cross-tab harness (`test/persist-cross-tab-privacy`, run with `npm run test:cross-tab`), which passes locally against a mock. Staging is where they meet real Supabase Auth.

## 5. Release sequence

Each arrow is a separate owner approval.

1. Review `feature/event-intelligence-mvp` and `fix/event-intelligence-prerelease-hardening`.
2. → Provision staging (section 2), apply the migration there (section 1 checks), and deploy the staging branch with the flag on (section 3).
3. → Run the section 4 plan and record the results.
4. → Merge both branches to `main` with the flag **still off**. Production deploys the code dormant; every Event Intelligence address answers 404.
5. → Apply the migration to production in a quiet period, with the section 1 pre-checks, backup and post-checks.
6. → Set `ABC_EVENT_INTELLIGENCE=1` in Production and redeploy. Smoke-test with one owner-authorised account, then watch logs.
7. Turning it off is immediate: remove the variable and redeploy. The data stays. Use the data rollback (`rollback-20261127120000.sql`, which deletes all Event Intelligence data) only on a separate decision.

Also before step 6:
- Decide whether the privacy policy should mention uploaded exhibitor lists.
- Have counsel confirm ABC's role (controller or processor) for them.
