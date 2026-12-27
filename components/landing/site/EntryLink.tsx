'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { useLanguage } from '@/components/landing/Story'

type Page = '/login' | '/register' | '/pricing' | '/privacy' | '/terms' | '/account-deletion'

/** To another page that also speaks German, in the language the visitor is reading. */
export default function EntryLink({ href, className, children }: { href: Page; className?: string; children: ReactNode }) {
  const lang = useLanguage()
  return <Link href={lang === 'de' ? `${href}?lang=de` : href} prefetch={false} className={className}>{children}</Link>
}
