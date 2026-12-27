# Environments

Three kinds of build, and which data each may touch.

| Build | `VERCEL_ENV` | Data | Enforced by |
| --- | --- | --- | --- |
| Production (`main`) | `production` | production | Vercel's Production scope |
| Preview (any other branch) | `preview` | staging only | `lib/deployment-guard.js` |
| Local | not set | mocks, PGlite or a staging project | you |

## The rule for Previews

`next.config.js` calls the guard before anything is built. A Preview build stops unless both are true:

1. `ABC_DATA_ENV` is `staging`.
2. The database in `NEXT_PUBLIC_SUPABASE_URL` is not production's. It is recognised by a hash of its host name.

The message names the reason and never prints a value. A stopped build is the guard working: do not get past it by copying the variable into the production project.

The guard only covers branches that contain it. Production values must also stay out of the Preview scope of the production project.

## Setting up staging

Use a Vercel project and a Supabase project of their own. In that Vercel project, Preview scope only:

- `ABC_DATA_ENV=staging`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` from the staging Supabase project
- `NEXT_PUBLIC_APP_URL`, the staging address
- `EXCHANGE_RATE_LIMIT_SALT`, a new random value

Leave the AI, email, payment and CRM keys unset. Without an AI key Smart Scan answers that the scan could not be completed, and nothing is billed. Never give the staging project a production deployment or a custom domain.

If the production database ever moves, update the hash in `lib/deployment-guard.js` in the same change.

## Checks

```bash
npm run test:deployment-guard
```
