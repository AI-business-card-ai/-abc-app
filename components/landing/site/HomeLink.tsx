'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { useLanguage } from '@/components/landing/Story'

/** To a section of the landing from another public page, in the language the visitor is reading. */
export default function HomeLink({ href, className, label, children }: { href: `#${string}`; className?: string; label?: string; children: ReactNode }) {
  const lang = useLanguage()
  return <Link href={`/${lang === 'de' ? '?lang=de' : ''}${href === '#top' ? '' : href}`} prefetch={false} className={className} aria-label={label}>{children}</Link>
}
