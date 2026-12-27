'use client'

import { usePathname } from 'next/navigation'
import SettingsFrame from '@/components/settings/SettingsFrame'
import { Skeleton } from '@/components/ui/abc/Bits'
import { SETTINGS_SECTIONS } from '@/lib/settings/sections'

/* Drawn to the frame of the page that is coming, so it lands without a jump. */
export default function SettingsLoading() {
  const pathname = usePathname()
  const section = SETTINGS_SECTIONS.find((s) => s.href === pathname)
  if (section) {
    return (
      <div data-loading>
        <SettingsFrame section={section.id} title={section.title}>
          <div className="wk-panel wk-pad" style={{ marginTop: 20 }}>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-3 h-4 w-2/3" />
          </div>
        </SettingsFrame>
      </div>
    )
  }
  return (
    <div data-loading className="wk">
      <div className="wk-band">
        <div className="st-who" style={{ minHeight: 68 }}>
          <span className="h-[64px] w-[64px] shrink-0 rounded-full" style={{ background: 'rgba(16,19,21,0.1)' }} />
          <div>
            <h1>Settings</h1>
          </div>
        </div>
      </div>
      <div className="st-groups">
        {[1, 2, 3].map((rows) => (
          <div key={rows} className="wk-group">
            <Skeleton className="h-[22px] w-32" />
            <div className="wk-panel">
              {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="wk-row">
                  <Skeleton className="h-5 w-5" radius={6} />
                  <span>
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="mt-2 h-3 w-48 max-w-full" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
