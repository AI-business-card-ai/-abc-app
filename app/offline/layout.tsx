import '../entry.css'
import type { Viewport } from 'next'

export const viewport: Viewport = { themeColor: '#080a0b' }

export default function OfflineLayout({ children }: { children: React.ReactNode }) {
  return children
}
