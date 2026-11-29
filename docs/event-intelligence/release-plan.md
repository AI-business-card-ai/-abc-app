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

**No isolated staging database is verified.** Preview deployments of `abc-card-prod` use the production Supabase project, so **a Preview is not staging**.

The full inventory and the production isolation risks it found are in [staging-setup.md](staging-setup.md), sections 1 and 2.

## 3. Staging deployment plan (feature on, protection on)

Superseded on 2026-11-29 by [staging-setup.md](staging-setup.md), sections 3 to 6:
- a separate Vercel project, `abc-card-staging`, deploying the staging branch as Preview only;
- a separate Supabase project;
- no change to `abc-card-prod`.

The earlier idea of branch-scoped variables in `abc-card-prod` is not recommended. It fails open: any variable not overridden inherits the production credentials Preview holds today.

## 4. Real-auth test plan (two accounts, staging only)

**Prerequisites**
- Two test accounts the owner creates and authorises in the **staging** project only, after staging passes the isolation check in [staging-setup.md](staging-setup.md) §6.7:
  - **Owner A:** `ei-staging-owner-a@<a domain the owner controls>`
  - **Owner B:** `ei-staging-owner-b@<a domain the owner controls>`
  - Both are created in the staging Auth dashboard as confirmed users. Their passwords are generated and kept in the owner's password manager and are never written in this repository.
  - No real customer data is used, and both accounts are deleted after testing.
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
| 0a | A | Sign in at `/login` with email and password | Lands in the app as A. A wrong password is refused |
| 0b | B | Same, in the second browser profile | Lands in the app as B |
| 1 | Signed out | Open `/events/intelligence`; POST `/api/event-intelligence/match` | Sent to `/login`; API answers 401 |
| 2 | A | Events | "Exhibitor matching" link is shown |
| 3 | A | Import `exhibitors.csv` for "Staging Fair 2027", year 2027 | Preview: "Import 6 companies", a skipped-row notice. After import: "6 exhibitors added" |
| 3a | A | Duplicates and personal columns | The second Northwind row is counted once, as a duplicate in the file. "Unidentified Stand Co" is skipped. Nothing from "Contact person" or "Email" is stored (query below) |
| 3b | A | Import the same file again for the same fair | Preview says "6 of these are already in ABC for this event"; result "Nothing new to add · 6 unchanged." |
| 3c | A | Import the first three rows as "Staging Expo 2028", year 2028, then open the hub | Both fairs are listed with their own counts. Each opens to its own exhibitors. Goals set later on 2027 do not appear on 2028 ("Not set up yet") |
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
select count(*) from intel_source_records
  where snapshot::text ilike any (array['%test.person%', '%test person%']);          -- 0: step 3a, contact columns not stored
select count(*) from intel_companies
  where coalesce(description_public, '') ilike any (array['%test.person%', '%test person%']);  -- 0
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
