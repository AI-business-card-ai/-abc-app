# Cross-tab account privacy suites

Browser tests that prove one account's private pages never show to another account in the same browser. Two tabs are
open in one Chrome profile, two synthetic accounts (A and B) sign in and out through the real forms, and every check
reads what is actually rendered and what actually came over the network.

They guard the fix in `lib/hooks/useAppProfile.ts` and `components/layout/AppShell.tsx`: when the signed-in account
changes, any tab still showing the old account hides its page and replaces the document.

They are not part of `npm run typecheck`, `lint` or CI. A full run takes about 50 minutes.

## What you need

- Node 22 or newer (the suites use Node's built-in `WebSocket` and `fetch`).
- Google Chrome or Chromium. It is found in the usual install locations; otherwise set `CHROME_PATH`.
- On macOS and Linux, `lsof` (used to stop the app server on its port).
- Ports 3200 (app) and 54330 (mock) free, or set `APP_URL` and `MOCK_URL`.
- The project's own dependencies (`npm install`). Nothing else is installed.

## Running

```bash
npm run test:cross-tab -- --build
```

`--build` runs `npm run build` with the Supabase URL pointed at the mock, which replaces `.next`. After that you can
re-run without it. The runner refuses to start if the build in `.next` does not point at the mock.

```bash
npm run test:cross-tab -- --locales en-US
npm run test:cross-tab -- --suite transitions
npm run test:cross-tab -- --scenarios B-two-tab-out,C-two-tab-switch --locales de-DE
```

If your network needs the operating system's certificate store for the build, set `NODE_OPTIONS=--use-system-ca`.

## What is covered

`cross-tab.mjs` runs each scenario in en-US, de-DE and ja-JP (183 checks per locale in the release run):

| Scenario | What it proves |
| --- | --- |
| A-same-tab, K-phone-same-tab | A signs out and B signs in on one tab; no A on any route, Back or Forward (desktop and phone) |
| B-two-tab-out | Tab 1 signs out; tab 2 clears A at once and goes to `/login` |
| C-two-tab-switch, K-phone | A signs out and B signs in; revisits, Back and Forward in tab 2 never show A |
| C-direct-switch | B signs in on top of A in another tab; tab 2 moves to B |
| P-delete-account | Account deletion still lands on its own page |
| D-frozen | Tab 2 is frozen during the change and catches up when it resumes |
| D-no-broadcast, D-no-broadcast-switch | A tab that never hears the cross-tab message catches up when it is shown again |
| E-bfcache, E-old-entries-switch, E-old-entries-out | Back into history entries left by A, signed in as B or signed out |
| F-prefetched | Routes prefetched while A was signed in cannot replay A |
| G-slow-out, G-slow-switch | A route payload for A, held in flight, arrives after the change and is not rendered |
| H-expiry | The session expires and its refresh fails; both tabs go to `/login` |
| H-revoked | The server rejects the session; Back does not show A |
| I-repeated | Four sign-in and sign-out rounds with no reload loop |
| J-same-account | A token refresh, or another tab of the same account, reloads nothing and refetches nothing |
| L-offline | Signing out while the app server is down shows the offline page, never A |
| M-worker-caches | No private page or payload is stored in any service worker cache |
| T-0 to T-31 | Revisits, Back and Forward 0, 5, 15, 29 and 31 seconds after the switch |

`account-transitions.mjs` (91 checks per locale) covers the shell's profile and follow-up count across sign-out and
sign-in, reads from A that are held back until after B signs in, two tabs, and the phone layout.

## Reading the output

- `<locale> <scenario>: 12/12 in 27s` is one scenario's checks.
- `FAIL [<locale> <scenario>] <step>: got ..., want ...` is a failed check. `got` lists what was found, for example
  the A strings still on screen and the path they were on.
- `note [...]` lines are measurements, not checks: how fast tab 2 cleared, which document it ended on, why the
  browser did not use its back-forward cache, and similar.
- `error [...]` lines are page exceptions with the document they happened in.
- The revisit matrix at the end shows, for each delay, whether A or B was on screen and how many requests a revisit made.
  A revisit with no request that shows A means the router cache replayed it.
- Each suite ends with `<suite>: N passed, M failed`, and the runner prints PASS or FAIL per suite and exits non-zero if
  anything failed.

## What is mocked

- Supabase. `mock-supabase.mjs` answers auth and PostgREST for two synthetic accounts and their contacts. Any password
  signs in, and sessions are unsigned tokens that only this mock accepts. It also has a `/__control` endpoint that holds
  back chosen browser reads, fails token refreshes or revokes a session.
- Environment. The build and the app server get placeholder Supabase keys and the mock's URL. Variables the runner sets
  win over `.env` files, but other variables in a `.env*.local` file still reach the test build, so run it from a
  checkout without real secrets.
- The app itself is the real production build served by `next start`, and the browser is real Chrome.

## What is not covered

- Real Supabase auth: real sign-in, token refresh, session expiry and server-side revocation.
- Safari, iOS (including the installed app) and Firefox.
- OAuth, magic links and native app sign-in.
- Real network timing. Tab 2 clears in about 50 to 100 ms locally; until the cross-tab event arrives, A is still on screen.
- A tab that never hears the cross-tab message and is never hidden and shown again keeps A until it navigates.
- A session the server revokes while a tab is idle: that tab keeps A's page until its next navigation.

## Notes for changing these tests

- Chrome returns route (RSC) payloads base64-encoded; decode before scanning response bodies.
- Holding a response only works on a route the tab has not opened yet. Otherwise the router cache answers and nothing is
  held.
- Prefetches are recognised by the `Next-Router-Prefetch` header in `Network.requestWillBeSent`.
