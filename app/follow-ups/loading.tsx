import { Skeleton } from '@/components/ui/abc/Bits'

/** The screen's own outline: the lime band, the one large card and the first rows. */
export default function FollowUpsLoading() {
  return (
    <div data-loading className="fu mx-auto w-full max-w-[1240px] abc-page-top px-4 pb-10 sm:px-6 lg:px-8">
      <div className="fu-hero">
        <h1>Follow-ups</h1>
        <p>Reading who is waiting…</p>
        <div className="fu-week" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className="fu-week-day" />
          ))}
        </div>
      </div>
      <div className="fu-columns" aria-hidden="true">
        <div className="fu-list">
          <Skeleton className="mt-[22px] h-5 w-24" />
          <Skeleton className="fu-first mt-3 h-[316px] w-full" radius={24} />
          <Skeleton className="mt-3 h-[144px] w-full" radius={22} />
          <Skeleton className="mt-[22px] h-5 w-28" />
          <Skeleton className="mt-3 h-[144px] w-full" radius={22} />
        </div>
        <div className="fu-aside">
          <Skeleton className="h-[540px] w-full" radius={26} />
        </div>
      </div>
    </div>
  )
}
