import '../entry.css'
import type { Metadata, Viewport } from 'next'
import Gate from '@/components/gate/Gate'

export const metadata: Metadata = { title: 'Your card — ABC Card' }
export const viewport: Viewport = { themeColor: '#080a0b' }

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <Gate bare>{children}</Gate>
}
