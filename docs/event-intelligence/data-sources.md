# Event Intelligence: data-source readiness

Written 2026-11-27 for `feature/event-intelligence-mvp`. The feature is behind `ABC_EVENT_INTELLIGENCE`, off by default.

**Verified** means this branch's code does it and its tests prove it (`npm run test:event-intelligence-mvp`, `npm run test:account-deletion`).
**Suggestion** means a candidate only: nothing is connected, and no provider's terms, prices or API have been read. Anything marked as a suggestion needs owner and legal review before work starts.

## What the MVP does today (verified)

- **One way in.** A signed-in owner uploads a CSV or JSON exhibitor list at `/events/intelligence/import`. The server never fetches anything: no crawling, no scraping, no website reading, no external API, and no paid service. Test section N checks that no server file of the feature calls `fetch(`.
- **Private by default.** Every imported row carries the uploader's `owner_id`. Other accounts cannot read or write it. Postgres row-level security enforces this for signed-in accounts, and ownership triggers enforce it for the service role (tests R, I and V).
- **Shared rows exist only in the schema.** The schema allows shared catalog rows (`owner_id` NULL), readable by every account and writable only with the service role. Nothing in the MVP writes them.
- **Limits:** 4 MB and 10,000 rows per file. CSV may use commas or semicolons and may start with Excel's UTF-8 BOM. `.xlsx` is not read; save the sheet as CSV.
- **Fields read:** company name, website, country, company description and categories, hall, stand, event categories and description, products and services, listing URL, last-updated date, and a record id. Header names are matched loosely, including common German ones. Every other column is ignored. Contact person, email and phone are never read, stored or kept in a snapshot (test P14).
- **Rows that are skipped, with a warning on the preview:** a row with no company name, and a row with no record id, listing URL or website. The second kind is skipped because a re-import could not match it again (known limitation; tests P9a–c).
- **Safety on re-import.** A file that would withdraw more than half of an owner's 10 or more listings is refused (HTTP 409). A shorter list marks listings withdrawn; it never deletes companies.
- **Account deletion.** It removes every private import, profile, goal, match and target through `ON DELETE CASCADE` from `abc_profiles`. Shared rows and other accounts' rows are untouched (account-deletion checks E1–E3 and G1).

## A. Official organiser exports (CSV or Excel)

| | |
|---|---|
| Status | **Verified as a per-owner upload.** Not built as a shared source. |
| Provenance | The organiser's exhibitor directory, exported by the organiser or handed to an exhibitor or visitor. The uploader states the event and year; ABC does not guess them. |
| Licensing | The uploader is responsible for having the file. Publishing the same list to every ABC account as a shared source needs the organiser's written permission covering storage, display to all users and derived matching. Not obtained for any event. |
| GDPR and privacy | Company data is mostly not personal data, but sole traders and named contacts are. Contact columns are dropped (verified). Free-text descriptions are stored as given, private to the uploader. ABC's role (controller or processor) for uploaded lists is for counsel to confirm. |
| Update frequency | Directories change until the show opens; an export is a snapshot. Re-importing the newer file updates listings and marks missing ones withdrawn, behind the 50% guard. |
| Coverage limits | Only exhibitors in the export. Halls and stands are often missing early on. Rows without a website or id are skipped. |
| Cost | No data cost. |
| Integration | Done for per-owner uploads. A shared source would be a server job using the service role that runs the same ingest engine with `owner_id` NULL. Not built; it needs the permission above and owner approval. |

## B. Authorised exhibitor APIs

| | |
|---|---|
| Status | **Suggestion.** Nothing connected. |
| Provenance | An organiser's own exhibitor API, or the API of the event platform the organiser uses, accessed under an agreement with that organiser. |
| Licensing | Per organiser or platform. The agreement must cover storing records, showing them to ABC users and matching on them. Terms not read for any candidate. |
| GDPR and privacy | Same as A. Request company-level fields only; contact fields should be excluded at the API request, not just ignored afterwards. A data-processing agreement is likely if personal data flows. |
| Update frequency | Could be daily during the run-up to a show, within the API's rate limits. Change detection and the withdrawal guard already exist. |
| Coverage limits | Only organisers that offer an API and agree to give ABC access. |
| Cost | Unknown: partnership terms or API fees per organiser or platform. No figures gathered. |
| Integration | A new `EventDataProvider` implementation (`lib/event-intelligence/provider.ts`) run server-side, with credentials in server env only. It writes owner rows, or shared rows if the licence allows display to all users. Leads to research, unverified: exhibitor-directory platforms organisers commonly run (for example Map Your Show, ExpoPlatform, Swapcard, Cvent). |

## C. User-provided lists

| | |
|---|---|
| Status | **Verified.** This is what the MVP ships. |
| Provenance | Any list the owner has, such as a CRM export, a fair catalogue they typed up, or a partner's list. Marked `csv:upload` or `json:upload`; the client cannot choose the provider id. |
| Licensing | The owner's own responsibility, as with any file they bring into ABC. Rows stay private to them. |
| GDPR and privacy | Contact columns dropped (verified). Private to the owner (verified at database level). Deleted with the account (verified). Retention otherwise follows the account. |
| Update frequency | Whenever the owner re-imports. |
| Coverage limits | Only what the owner has. Same skipping rules as A. |
| Cost | No data cost. |
| Integration | Done: preview, import, goals, ranked and explained matching, targets and visit plan. |

## D. Licensed data providers

| | |
|---|---|
| Status | **Suggestion.** Nothing connected; no paid integration enabled. |
| Provenance | Commercial firmographic or event databases, or public business registers. |
| Licensing | Per provider. Most licences restrict redistribution, so showing data to every ABC account may need a different tier than internal use. Terms not read. |
| GDPR and privacy | Providers often bundle contact data. ABC should license company-level fields only and record the provider's lawful-basis statement. |
| Update frequency | Provider-dependent. |
| Coverage limits | Firmographics do not say who exhibits at which show or where their stand is. They would enrich listings, not replace A to C. |
| Cost | Licence fees, usually by quote. No figures gathered. |
| Integration | An enrichment step after import, writing through the same owner-scoped engine. Leads to research, unverified: Dun & Bradstreet; Moody's Orbis; OpenCorporates (open data, licence conditions apply); national registers such as the Czech ARES; trade-fair databases such as AUMA's. |

## Not used, and not to be enabled without a separate decision

- **Scraping and crawling** of organiser sites or exhibitor websites, including the website-reading "product brain" from the September branch (`event-intelligence-v1`). None of it was ported.
- **The MEDICA pilot on that branch was never run.** Its raw `robots.txt`, read on 2026-09-22, reserves `/vis/` against named AI crawlers, and ABC honours AI opt-outs for itself by default.
- **Apify and other paid scraping actors**, automated outreach, and any AI service not already approved.

## Before any shared source goes live

1. Written permission or a licence covering storage, display to all ABC accounts and matching.
2. A lawful-basis note if any personal data is involved, and a data-processing agreement where ABC processes for someone else.
3. Attribution and a removal path: honour a takedown or an exhibitor's correction within a stated time.
4. A server job writing `owner_id` NULL rows through the same engine, with the withdrawal guard and a source-health check.
5. Owner approval, and the production migration applied first. It is local-only today.
