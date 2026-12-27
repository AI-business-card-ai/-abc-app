import '../entry.css'
import type { Viewport } from 'next'
import Gate from '@/components/gate/Gate'

/** A phone's own bars continue the dark page. */
export const viewport: Viewport = { themeColor: '#080a0b' }

/** One ground for all of them, so the language and the light stay while the form changes. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <Gate>{children}</Gate>
}
