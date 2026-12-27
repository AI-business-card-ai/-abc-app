import Anthropic from '@anthropic-ai/sdk'
import type { AiModel } from './models'

/**
 * Why the provider did not answer. None of these says anything about the photo
 * or the text that was sent, so none may be shown as if it did.
 */
export type AiFailure =
  | 'model_unavailable' // every configured model is gone
  | 'credentials'
  | 'billing'
  | 'busy' // rate limited, overloaded or failing on their side
  | 'unreachable'
  | 'rejected' // the request was refused as sent, which includes used-up credit
  | 'declined' // the model would not answer
  | 'cut_short' // the answer did not fit, twice

export class AiProviderError extends Error {
  constructor(
    readonly kind: AiFailure,
    readonly status: number | null = null,
    readonly requestId: string | null = null
  ) {
    super(`AI provider: ${kind}${status ? ` (${status})` : ''}`)
    this.name = 'AiProviderError'
  }
}

/** The provider could not open the image itself: this one is about the photo. */
export class AiImageError extends Error {
  constructor() {
    super('AI provider: the image could not be processed')
    this.name = 'AiImageError'
  }
}

function classify(err: unknown): AiProviderError | AiImageError {
  if (!(err instanceof Anthropic.APIError)) return new AiProviderError('unreachable')
  const status = err.status ?? null
  const requestId = err.headers?.['request-id'] ?? null
  if (status === null) return new AiProviderError('unreachable')
  if (status === 413 || (status === 400 && /\bimage\b/i.test(err.message))) return new AiImageError()
  const kind: AiFailure =
    status === 404 ? 'model_unavailable'
    : status === 401 || status === 403 ? 'credentials'
    : status === 402 ? 'billing'
    : status === 429 || status >= 500 ? 'busy'
    : 'rejected'
  return new AiProviderError(kind, status, requestId)
}

/** Shape only: never the request, the answer or the key. */
function report(error: AiProviderError, model: string) {
  console.error('[ai] provider failure', {
    kind: error.kind,
    model,
    status: error.status,
    requestId: error.requestId,
  })
}

export type AiAnswer = {
  text: string
  cutShort: boolean
  /** Tokens, as the provider counted them. `unitsIn` leaves out what was read from or written to its cache. */
  usage: { unitsIn: number; unitsOut: number; cacheRead: number; cacheWrite: number }
}
/** What a question may carry besides itself. */
export type AiExtra = {
  /** Standing rules, kept apart from anything that came from outside. */
  system?: Anthropic.MessageCreateParams['system']
  /** The answer follows this JSON schema. Its values still have to be checked. */
  schema?: Record<string, unknown>
}

/**
 * Asks one question of the first model that is still served.
 *
 * A model the provider no longer knows is skipped, and only that: any other
 * failure would fail the same way on the next model and be paid for twice.
 */
export async function ask(
  models: readonly AiModel[],
  content: Anthropic.MessageParam['content'],
  maxTokens: number,
  /** Per attempt. The SDK makes one more on a dropped line or a busy provider. */
  timeoutMs: number,
  extra: AiExtra = {}
): Promise<AiAnswer> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    // A staging deployment runs without a key on purpose.
    const missing = new AiProviderError('credentials')
    report(missing, models[0].id)
    throw missing
  }
  const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries: 1 })

  let gone = new AiProviderError('model_unavailable')
  for (const model of models) {
    try {
      // Newer than this SDK's types; it sends the fields as they are.
      const output = { ...(model.request.output_config as object | undefined), ...(extra.schema ? { format: { type: 'json_schema', schema: extra.schema } } : {}) }
      const response = await client.messages.create({
        ...model.request,
        ...(Object.keys(output).length > 0 ? { output_config: output } : {}),
        ...(extra.system ? { system: extra.system } : {}),
        model: model.id,
        max_tokens: Math.ceil(maxTokens * model.tokenScale),
        messages: [{ role: 'user', content }],
      })
      // Newer than this SDK's types, so compared as text.
      const stop = response.stop_reason as string | null
      if (stop === 'refusal' || stop === 'schema_enforcement_failed') throw new AiProviderError('declined')
      const cache = response.usage as { cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null } | undefined
      return {
        // Every text block, wherever it sits: a thinking block can come first.
        text: response.content.map((block) => (block.type === 'text' ? block.text : '')).join(''),
        cutShort: stop === 'max_tokens',
        usage: { unitsIn: response.usage?.input_tokens ?? 0, unitsOut: response.usage?.output_tokens ?? 0, cacheRead: cache?.cache_read_input_tokens ?? 0, cacheWrite: cache?.cache_creation_input_tokens ?? 0 },
      }
    } catch (err) {
      const error = err instanceof AiProviderError ? err : classify(err)
      if (error instanceof AiImageError) throw error
      report(error, model.id)
      if (error.kind !== 'model_unavailable') throw error
      gone = error
    }
  }
  throw gone
}
