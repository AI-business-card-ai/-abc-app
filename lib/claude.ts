import { parseJsonAnswer, textField } from './ai/answer'
import { SCAN_MODELS } from './ai/models'
import { AiImageError, AiProviderError, ask } from './ai/provider'
import { ABCProfile, ScanResult } from './types'
import { buildLanguagePromptPrefix, getLanguageInstruction } from './ai-messages'

type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'

type CardExtract = Pick<
  ScanResult,
  'name' | 'company' | 'role' | 'email' | 'phone' | 'website' | 'linkedin_url'
>

const EMPTY_CARD_EXTRACT: CardExtract = {
  name: null,
  company: null,
  role: null,
  email: null,
  phone: null,
  website: null,
  linkedin_url: null,
}

/** The photo could not be read. A provider failure is an `AiProviderError` instead. */
export class ClaudeVisionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ClaudeVisionError'
  }
}

export class ClaudeAnalysisError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ClaudeAnalysisError'
  }
}

/** The seven printed fields and nothing else, whatever the model added. */
function toCardExtract(card: Record<string, unknown>): CardExtract {
  return {
    name: textField(card.name),
    company: textField(card.company),
    role: textField(card.role),
    email: textField(card.email),
    phone: textField(card.phone),
    website: textField(card.website),
    linkedin_url: textField(card.linkedin_url),
  }
}

/** The objects in an answer: a model that found one card sometimes drops the list, or adds one. */
function objectsIn(answer: object): Record<string, unknown>[] {
  return (Array.isArray(answer) ? answer : [answer]).filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item)
  )
}

/**
 * Per attempt. Two of the longer ones stay inside the batch route's 120 seconds,
 * so a stuck request ends in our own words and not the platform's error page.
 */
const ONE_CARD_TIMEOUT_MS = 30_000
const MANY_CARDS_TIMEOUT_MS = 55_000

/**
 * Asks about a photo and returns the JSON it answered with, or null when it
 * twice answered with none. An answer cut short is asked again with twice the
 * room, and is never used in part: half a list of people looks like a whole one.
 */
async function askAboutPhoto(
  imageBase64: string,
  mediaType: ImageMediaType,
  prompt: string,
  maxTokens: number,
  timeoutMs: number
): Promise<object | null> {
  let budget = maxTokens
  let cutShort = false
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const answer = await ask(
        SCAN_MODELS,
        [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
          { type: 'text', text: prompt },
        ],
        budget,
        timeoutMs
      )
      cutShort = answer.cutShort
      if (cutShort) budget *= 2
      else {
        const parsed = parseJsonAnswer(answer.text)
        if (parsed) return parsed
      }
    } catch (err) {
      if (err instanceof AiImageError) throw new ClaudeVisionError(err.message)
      throw err
    }
    console.warn(`Claude answer was ${cutShort ? 'cut short' : 'not JSON'} (attempt ${attempt + 1})`)
  }
  if (cutShort) throw new AiProviderError('cut_short')
  return null
}

export async function extractBusinessCardFromImage(
  imageBase64: string,
  mediaType: ImageMediaType
): Promise<CardExtract> {
  const prompt = `Extract from this business card image. Return ONLY JSON, no markdown:
{
  "name": null,
  "company": null,
  "role": null,
  "email": null,
  "phone": null,
  "website": null,
  "linkedin_url": null
}`

  const answer = await askAboutPhoto(imageBase64, mediaType, prompt, 600, ONE_CARD_TIMEOUT_MS)
  const [card] = answer ? objectsIn(answer) : []
  if (card) return toCardExtract(card)

  // Words and no card, twice: the photo, not the provider.
  return EMPTY_CARD_EXTRACT
}

/**
 * One card as read out of a photograph that held several.
 *
 * `confidence` is the model's own account of how clearly it could read this
 * particular card, not a score anyone computes afterwards. It drives a warning
 * on the review screen and never a rejection: a card photographed at an angle
 * under trade-fair lighting is still a person the owner met.
 */
export type MultiCardExtract = CardExtract & { confidence: number | null }

/** Anything at or below this is not a card, and is dropped before returning. */
const MULTI_CARD_MIN_CONFIDENCE = 0.15

/**
 * Read every business card in one image.
 *
 * Deliberately a separate call from `extractBusinessCardFromImage` rather than
 * a flag on it. The single-card prompt says "this business card" and is the
 * cheaper, more accurate instruction when that is true; asking it to also
 * consider the possibility of nine others would make every ordinary scan pay
 * for a case it does not have. The two prompts answer two different questions.
 *
 * `maxCards` is passed in rather than hardcoded so the ten-card limit lives in
 * one constant that the API, the UI and the prompt all read.
 */
export async function extractBusinessCardsFromImage(
  imageBase64: string,
  mediaType: ImageMediaType,
  maxCards: number
): Promise<MultiCardExtract[]> {
  const prompt = `This photo may contain several business cards laid out together.

Identify each distinct business card and extract its details separately.

Rules:
- Return AT MOST ${maxCards} cards. If there are more, return the ${maxCards} clearest.
- One object per physical card. Never merge two people into one object.
- Never split one card into two objects.
- If a field is missing on a card, use null. Do not guess or copy it from another card.
- Ignore anything that is not a business card: hands, table, badges, brochures, phones.
- "confidence" is 0 to 1: how clearly you could read THIS card.

Return ONLY a JSON array, no markdown:
[
  {
    "name": null,
    "company": null,
    "role": null,
    "email": null,
    "phone": null,
    "website": null,
    "linkedin_url": null,
    "confidence": 0.0
  }
]

If the photo contains no business card at all, return [].`

  /*
    Roughly 260 tokens per card plus headroom for the array itself. Sized from
    the single-card budget rather than guessed: an answer truncated mid-array
    parses as nothing and costs the owner the whole batch.
  */
  const maxTokens = 400 + maxCards * 280

  const answer = await askAboutPhoto(imageBase64, mediaType, prompt, maxTokens, MANY_CARDS_TIMEOUT_MS)

  /*
    An empty array, not an exception, when there was no list in the answer. "I
    could not read this photo" and "this photo had no cards in it" look
    identical from here, and the caller turns both into the same honest message.
  */
  return objectsIn(answer ?? [])
    .map((card) => ({ ...toCardExtract(card), confidence: normalizeConfidence(card.confidence) }))
    .filter((card) => card.confidence === null || card.confidence > MULTI_CARD_MIN_CONFIDENCE)
    .slice(0, maxCards)
}

function normalizeConfidence(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

export async function analyzeBusinessCard(
  imageBase64: string,
  userProfile: ABCProfile,
  enrichedContext: string = '',
  mediaType: ImageMediaType = 'image/jpeg',
  note: string | null = null,
  eventName: string | null = null
): Promise<ScanResult[]> {
  const researchBlock = enrichedContext.trim()
    ? `Additional research about this contact:
${enrichedContext}

Use this research to:
- Write highly personalized messages referencing specific details
- Mention specific company news, products or achievements in messages
- Apply the match_score rubric below using facts from this research`
    : ''

  const noteBlock = note
    ? `
IMPORTANT CONTEXT FROM USER:
Meeting notes: "${note}"
Event: "${eventName || 'unknown'}"

Use this context to personalize messages:
- Reference the event where they met
- Mention specific topics from the notes
- Make messages feel like you remember the conversation
`
    : ''

  const languagePrefix = buildLanguagePromptPrefix(userProfile)
  const language = userProfile.outreach_language || 'EN'
  const languageInstruction = getLanguageInstruction(language)

  const prompt = `${languagePrefix}

You are analyzing a photo that may contain ONE or MULTIPLE business cards.

If you see multiple business cards:
- Analyze each card separately
- Return an array of contacts

If you see one business card:
- Return array with one contact

For EACH business card, extract (null if not visible):
name, company, role, email, phone, website, linkedin_url

Analyze company:
industry (1-2 words), company_size (startup/SME/enterprise/unknown), company_summary (max 1 sentence)

User context:
- Name: ${userProfile.full_name}
- Company: ${userProfile.company}
- Role: ${userProfile.role}
- Goals: ${userProfile.goals}
- Style: ${userProfile.communication_style}
- Outreach language: ${language}

${researchBlock}

${noteBlock}

Calculate match_score (0-100) for each contact:
- Alignment with user goals (40 points)
- Company size and revenue fit (20 points)
- Person seniority and decision power (20 points)
- Industry relevance (10 points)
- Reputation risk - penalize for negative news (10 points)

match_reason: 2-3 sentences with specific facts.

Generate personalized messages for each contact:
- message_linkedin: max 300 chars, casual, mention something specific
- message_email: 3-4 sentences + email_subject line
- message_whatsapp: max 160 chars, friendly

${languageInstruction}
This is the most important instruction. Override any other language tendencies.

IMPORTANT: Return a JSON array, always (one object per card):
[
  {
    "name": null,
    "company": null,
    "role": null,
    "email": null,
    "phone": null,
    "website": null,
    "linkedin_url": null,
    "industry": null,
    "company_size": null,
    "company_summary": null,
    "match_score": 0,
    "match_reason": "",
    "message_linkedin": "",
    "message_email": "",
    "email_subject": "",
    "message_whatsapp": ""
  }
]

Return ONLY valid JSON array. No markdown.`

  const answer = await askAboutPhoto(imageBase64, mediaType, prompt, 4000, MANY_CARDS_TIMEOUT_MS)
  const contacts = answer ? objectsIn(answer) : []
  if (contacts.length > 0) return contacts as unknown as ScanResult[]

  throw new ClaudeAnalysisError(
    'Claude analysis failed: could not parse JSON response after retry'
  )
}
