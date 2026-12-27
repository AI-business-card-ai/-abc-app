import GateDoc from '@/components/gate/GateDoc'

export type DocClause = { h: string; t: string }

/**
 * The shell for long-form public documents — privacy and terms.
 *
 * The clause text is passed in and rendered verbatim. Nothing in here edits,
 * summarises or reflows the wording: this is a presentation shell for a legal
 * document, and the words are the owner's and their counsel's.
 */
export default function PublicDoc({
  title,
  effective,
  clauses,
  otherHref,
  otherLabel,
}: {
  title: string
  effective: string
  clauses: DocClause[]
  otherHref: string
  otherLabel: string
}) {
  return (
    <GateDoc
      title={title}
      meta={<p>Effective date: {effective}</p>}
      links={[
        { href: otherHref, label: otherLabel },
        { href: 'mailto:support@abccard.io', label: 'support@abccard.io' },
      ]}
    >
      {clauses.map(({ h, t }) => (
        <section key={h}>
          <h2>{h}</h2>
          <p>{t}</p>
        </section>
      ))}
    </GateDoc>
  )
}
