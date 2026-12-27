/**
 * A follow-up put together from the meeting's own notes, without a model: for
 * a plan without AI, for a day the service is down, for somebody who would
 * rather write it themselves. A starting point in the owner's hands. It is
 * shown in the field where it can be changed, and nothing sends it.
 */

export type TemplateLang = 'en' | 'de' | 'cs'
export const TEMPLATE_LANGS: { id: TemplateLang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
  { id: 'cs', label: 'Čeština' },
]
export type Meeting = { firstName: string | null; name: string | null; event: string | null; discussed: string | null; nextStep: string | null }

/** A note as part of a sentence: one line, without the full stop it may already end in. */
const line = (text: string | null): string | null => text?.replace(/\s*\n+\s*/g, '; ').trim().replace(/[.;\s]+$/, '') || null

export function followUpTemplate(m: Meeting, lang: TemplateLang): { subject: string; message: string } {
  const name = m.name?.trim() || null
  const event = line(m.event)
  const talked = line(m.discussed)
  const next = line(m.nextStep)
  const say = {
    en: {
      hello: m.firstName?.trim() || name ? `Hello ${m.firstName?.trim() || name},` : 'Hello,',
      thanks: event ? `thank you for the conversation at ${event}.` : 'thank you for the conversation.',
      talked: talked ? `We talked about: ${talked}.` : null,
      next: next ? `The next step from my side: ${next}.` : 'I would be glad to continue where we left off.',
      ask: 'Does that suit you?',
      bye: 'Kind regards',
      subject: event ? `Our conversation at ${event}` : 'Our conversation',
    },
    de: {
      hello: name ? `Guten Tag ${name},` : 'Guten Tag,',
      thanks: event ? `vielen Dank für das Gespräch (${event}).` : 'vielen Dank für das Gespräch.',
      talked: talked ? `Wir haben gesprochen über: ${talked}.` : null,
      next: next ? `Der nächste Schritt von meiner Seite: ${next}.` : 'Gern möchte ich an unser Gespräch anknüpfen.',
      ask: 'Passt das für Sie?',
      bye: 'Freundliche Grüße',
      subject: event ? `Unser Gespräch, ${event}` : 'Unser Gespräch',
    },
    cs: {
      hello: 'Dobrý den,',
      thanks: event ? `děkuji za rozhovor (${event}).` : 'děkuji za náš rozhovor.',
      talked: talked ? `Mluvili jsme o tomto: ${talked}.` : null,
      next: next ? `Další krok z mé strany: ${next}.` : '',
      ask: 'Vyhovuje vám to tak?',
      bye: 'S pozdravem',
      subject: event ? `Náš rozhovor, ${event}` : 'Náš rozhovor',
    },
  }[lang]
  // The Czech closing sentence has a gender; without a next step it is asked in a way that has none.
  const forward = lang === 'cs' && !next ? 'Můžeme na něj navázat?' : [say.next, say.ask].join(' ')
  return { subject: say.subject, message: [say.hello, [say.thanks, say.talked].filter(Boolean).join(' '), forward, say.bye].join('\n\n') }
}
