import Link from 'next/link'
import type { ReactNode } from 'react'
import Gate from './Gate'

/**
 * A long text, set to be read: the terms, the privacy policy, how to delete an
 * account. They exist in English only, and the page says so to a German
 * visitor instead of offering a translation nobody has checked.
 */
export default function GateDoc({ title, meta, children, links }: { title: string; meta?: ReactNode; children: ReactNode; links: { href: string; label: string }[] }) {
  return (
    <Gate>
      <main className="doc">
        <p className="de only-english">Dieses Dokument gibt es nur auf Englisch.</p>
        <div lang="en">
          <h1>{title}</h1>
          {meta ? <div className="meta">{meta}</div> : null}
          <div className="sheet">{children}</div>
          <p className="next">
            {links.map(({ href, label }) => (href.startsWith('mailto:') ? <a key={href} href={href}>{label}</a> : <Link key={href} href={href} prefetch={false}>{label}</Link>))}
          </p>
        </div>
      </main>
    </Gate>
  )
}
