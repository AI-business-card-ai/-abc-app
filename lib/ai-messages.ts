import Anthropic from '@anthropic-ai/sdk'
import { TEXT_MODEL } from './ai/models'
import type { ABCProfile, ScannedContact } from './types'
import type { EnrichedLinkedInProfile } from './linkedin-identity'
import { hasDisplayValue } from './research'

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
})

export type GeneratedMessages = {
  message_linkedin: string
  message_email: string
  email_subject: string
  message_whatsapp: string
}

export const CRITICAL_LANGUAGE_RULE =
  "CRITICAL: Always write messages in ENGLISH unless the user's outreach_language is explicitly set to 'CZ', 'SK', or 'DE'. Default language is ENGLISH. Never switch to Czech or Slovak unless explicitly instructed."

export function getUserLanguage(profile: ABCProfile | null | undefined): string {
  return profile?.outreach_language || 'EN'
}

export function getLanguageInstruction(language: string): string {
  const lang = language || 'EN'
  if (lang === 'EN') return 'Write in English.'
  if (lang === 'CZ') return 'Write in Czech.'
  if (lang === 'DE') return 'Write in German.'
  if (lang === 'SK') return 'Write in Slovak.'
  return 'Write in English.'
}

export function buildLanguagePromptPrefix(profile: ABCProfile | null | undefined): string {
  const language = profile?.outreach_language || 'EN'
  const languageInstruction = getLanguageInstruction(language)
  return `${CRITICAL_LANGUAGE_RULE}

${languageInstruction}

Outreach language setting: ${language}
This is the most important instruction. Override any other language tendencies.`
}

export function getLanguageLabel(code: string | null | undefined): string {
  const lang = code ?? 'EN'
  const labels: Record<string, string> = {
    EN: 'English',
    CZ: 'Czech',
    DE: 'German',
    SK: 'Slovak',
    Mix: 'Czech + English mix',
  }
  return labels[lang] || lang
}

function buildMessagePrompt(
  userProfile: ABCProfile,
  contact: Partial<ScannedContact> & { meeting_context?: string | null },
  linkedin?: EnrichedLinkedInProfile | null
): string {
  const language = userProfile.outreach_language || 'EN'
  const languageInstruction = getLanguageInstruction(language)
  const userPrompt =
    userProfile.system_prompt ||
    'You are a professional B2B networking assistant.'
  const userName = userProfile.full_name || 'the user'
  const communicationStyle = userProfile.communication_style || 'direct'
  const messageLength = userProfile.message_length || 'medium'
  const messageGoal = userProfile.message_goal || userProfile.goals || 'Schedule a meeting'

  const lengthGuide =
    messageLength === 'short'
      ? 'Keep each message very brief (1-2 sentences).'
      : messageLength === 'long'
        ? 'Write fuller messages (5+ sentences for email, 4+ for LinkedIn).'
        : 'Use medium length (3-4 sentences for email, ~300 chars for LinkedIn).'

  const profileBlock = `${CRITICAL_LANGUAGE_RULE}

${languageInstruction}

The user's name is ${userName}.
Their company is ${userProfile.company || ''}.
Their role is ${userProfile.role || ''}.
They offer: ${userProfile.product_description || ''}.
Their goal: ${userProfile.goals || ''}.
Communication tone: ${communicationStyle} (direct=concise and confident, formal=professional, casual=warm and relaxed).
Message length preference: ${messageLength}. ${lengthGuide}
Primary CTA goal: ${messageGoal} — every message should drive toward this outcome.
Outreach language setting: ${language}`

  const posts = linkedin?.recentPosts?.length
    ? linkedin.recentPosts
    : contact.linkedin_posts

  const experiences = linkedin?.experiences?.length
    ? linkedin.experiences
    : contact.linkedin_experience

  const skills = linkedin?.skills?.length ? linkedin.skills : contact.linkedin_skills

  const upcomingEvents = hasDisplayValue(contact.events_upcoming)
    ? JSON.stringify(contact.events_upcoming)
    : '[]'
  const pastEvents = hasDisplayValue(contact.events_past)
    ? JSON.stringify(contact.events_past)
    : '[]'
  const speaking = hasDisplayValue(contact.speaking_engagements)
    ? JSON.stringify(contact.speaking_engagements)
    : '[]'
  const personBio = hasDisplayValue(contact.person_bio) ? contact.person_bio : ''

  return `${profileBlock}

${userPrompt}

You are writing on behalf of ${userName}.

Contact you are writing to:
- Name: ${contact.name || 'N/A'}
- Company: ${contact.company || 'N/A'}
- Position: ${contact.role || 'N/A'}
- LinkedIn headline: ${contact.linkedin_headline || linkedin?.headline || 'N/A'}
- Recent LinkedIn posts: ${posts ? JSON.stringify(posts) : 'N/A'}
- Top skills: ${Array.isArray(skills) && skills.length ? skills.join(', ') : 'N/A'}
- Career history: ${experiences ? JSON.stringify(experiences) : 'N/A'}
- Company summary: ${contact.linkedin_summary || linkedin?.summary || contact.company_summary || 'N/A'}
- Where we met: ${contact.meeting_context || contact.event_name || 'N/A'}
- Notes: ${contact.notes || 'N/A'}
- Research context: ${contact.enriched_context ? contact.enriched_context.slice(0, 1200) : 'N/A'}

Upcoming events: ${upcomingEvents}
Past events: ${pastEvents}
Speaking engagements: ${speaking}
Person bio: ${personBio || 'N/A'}

IMPORTANT: If there are upcoming events, ALWAYS mention one naturally in the message.
Example opener: 'Are you heading to IBC 2026? Would love to connect there.'
If they spoke at an event: 'Saw your presentation at {event} — really interesting perspective on {topic}.'

Write exactly 3 message variants:
1. LinkedIn: HARD LIMIT 280 characters total (count every character). If you exceed 280 chars the message is invalid. Reference one specific detail from their profile.
2. Email: subject line (max 60 chars) + body 3-4 sentences (max 500 chars). Professional tone.
3. WhatsApp: HARD LIMIT 155 characters total (count every character). Friendly, 1-2 sentences max. If you exceed 155 chars the message is invalid.

IMPORTANT: Before returning JSON, count the characters in message_linkedin and message_whatsapp. If either exceeds the limit, shorten it and recount. Never return a message that exceeds its limit.

After each message add one line: [SOURCE: what specific data point made this message personal]
Messages must be so relevant the recipient is genuinely impressed.

Return ONLY valid JSON:
{
  "message_linkedin": "",
  "message_email": "",
  "email_subject": "",
  "message_whatsapp": ""
}`
}

function parseMessages(text: string): GeneratedMessages | null {
  const clean = text.replace(/```json|```/g, '').trim()
  let parsed: GeneratedMessages | null = null
  try {
    parsed = JSON.parse(clean) as GeneratedMessages
  } catch {
    const match = clean.match(/\{[\s\S]*\}/)
    if (!match) return null
    try {
      parsed = JSON.parse(match[0]) as GeneratedMessages
    } catch {
      return null
    }
  }
  if (!parsed) return null
  // Hard enforce character limits
  if (parsed.message_linkedin && parsed.message_linkedin.length > 300) {
    parsed.message_linkedin = parsed.message_linkedin.slice(0, 297) + '...'
  }
  if (parsed.message_whatsapp && parsed.message_whatsapp.length > 160) {
    parsed.message_whatsapp = parsed.message_whatsapp.slice(0, 157) + '...'
  }
  if (parsed.email_subject && parsed.email_subject.length > 60) {
    parsed.email_subject = parsed.email_subject.slice(0, 60)
  }
  return parsed
}

export async function generatePersonalizedMessages(
  contact: Partial<ScannedContact> & { meeting_context?: string | null },
  userProfile: ABCProfile,
  linkedin?: EnrichedLinkedInProfile | null
): Promise<GeneratedMessages | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null

  try {
    const response = await anthropic.messages.create({
      model: TEXT_MODEL,
      max_tokens: 1200,
      system: buildLanguagePromptPrefix(userProfile),
      messages: [
        {
          role: 'user',
          content: buildMessagePrompt(userProfile, contact, linkedin),
        },
      ],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    return parseMessages(text)
  } catch (error) {
    console.error('generatePersonalizedMessages error:', error)
    return null
  }
}
