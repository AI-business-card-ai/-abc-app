/**
 * Every Claude model ABC calls, in one place.
 *
 * Smart Scan once stopped for everyone because the model it named had been
 * retired and nothing here knew. So no other file writes a model name, each
 * model carries the earliest date it can be switched off, and
 * scripts/test-ai-models.ts fails while there is still time to move.
 *
 * Dates: https://platform.claude.com/docs/en/about-claude/model-deprecations
 * (read 2026-12-24, Haiku 5.5 on 2026-12-26). Anthropic gives at least 60 days' notice.
 */

/** Kept out of files that reach a browser: this is server configuration. */
export type AiModel = {
  id: string
  /** Not retired before this day. */
  servedUntilAtLeast: string
  /** Request fields this model needs so it answers directly, without thinking first. */
  request: Record<string, unknown>
  /** Newer models count the same text as more tokens. */
  tokenScale: number
}

const SONNET_4_6: AiModel = { id: 'claude-sonnet-4-6', servedUntilAtLeast: '2027-02-17', request: {}, tokenScale: 1 }
const SONNET_5: AiModel = {
  id: 'claude-sonnet-5',
  servedUntilAtLeast: '2027-06-30',
  request: { thinking: { type: 'disabled' } },
  tokenScale: 1.35,
}
/** Cheap and quick. Told not to think: it answers with a number and a quote. */
const HAIKU_5_5: AiModel = {
  id: 'claude-haiku-5-5',
  servedUntilAtLeast: '2027-10-07',
  request: { thinking: { type: 'disabled' } },
  tokenScale: 1.35,
}
const OPUS_5: AiModel = { id: 'claude-opus-5', servedUntilAtLeast: '2027-07-24', request: {}, tokenScale: 1 }

/**
 * Smart Scan, in order of preference. The next one is used only when the
 * provider says the one before it no longer exists.
 */
export const SCAN_MODELS: readonly AiModel[] = [SONNET_4_6, SONNET_5]

/**
 * Short server-side texts: scoring, drafts, estimates, event names, insights.
 *
 * Their callers read the first content block and one of them forces a tool, so
 * a model that thinks by default, or that refuses a forced tool (5.5 and
 * later), needs those callers changed first.
 */
export const TEXT_MODEL = SONNET_4_6.id

/** Follow-up messages. Thinks before it answers; its caller allows for that. */
export const FOLLOW_UP_MODEL = OPUS_5.id

/** The second look at a mission's best matches (lib/expo/second.ts). Off until a budget is approved. */
export const EXPO_CHECK_MODELS: readonly AiModel[] = [HAIKU_5_5]

export const MODELS_IN_USE: readonly AiModel[] = [SONNET_4_6, SONNET_5, OPUS_5, HAIKU_5_5]
