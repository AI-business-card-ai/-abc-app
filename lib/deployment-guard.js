/**
 * A Preview deployment must not run on production data.
 *
 * Vercel builds a Preview of every pushed branch, with whatever variables the
 * project gives to Previews. If those are production's, unreviewed code can
 * read and write real accounts. next.config.js calls this, so such a build
 * fails before there is anything to open.
 *
 * Two conditions, because each covers the other's mistake: the project has to
 * say its Previews use staging data (ABC_DATA_ENV=staging), and the database
 * must not be production's. Production and local builds are not affected.
 *
 * It only protects branches that contain this file. Keeping production values
 * out of the Preview scope in Vercel is still the fix for the rest.
 */
const { createHash } = require('node:crypto')

/** SHA-256 of the production database host, first ten characters. */
const PRODUCTION_DATABASE = '1557d2649e'

/** Why this build may not go ahead, or null. Never contains a value from `env`. */
function previewProblem(env, production = PRODUCTION_DATABASE) {
  if (env.VERCEL_ENV !== 'preview') return null

  if (env.ABC_DATA_ENV !== 'staging') {
    return 'this Preview does not declare staging data. Set ABC_DATA_ENV=staging in the staging project only, next to staging credentials.'
  }

  let host
  try {
    host = new URL(env.NEXT_PUBLIC_SUPABASE_URL).host
  } catch {
    return 'NEXT_PUBLIC_SUPABASE_URL is missing or not a URL.'
  }
  if (createHash('sha256').update(host).digest('hex').startsWith(production)) {
    return 'this Preview is configured with the production database.'
  }
  return null
}

function assertIsolatedPreview(env) {
  const problem = previewProblem(env)
  if (problem) throw new Error(`Build stopped: ${problem} See docs/v2/environments.md.`)
}

module.exports = { previewProblem, assertIsolatedPreview }
