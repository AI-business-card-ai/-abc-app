import { Skeleton } from '@/components/ui/abc/Bits'

/** The screen's own outline: the card, its buttons and the first panel, where they will be. */
export default function MyCardLoading() {
  return (
    <div data-loading className="mc mx-auto w-full abc-page-top px-4 pb-10 sm:px-6 lg:px-8">
      <div className="mc-head">
        <h1>My card</h1>
      </div>
      <div className="mc-stage" aria-hidden="true">
        <Skeleton className="h-[500px] w-full" radius={22} />
      </div>
      <div className="mc-beside" aria-hidden="true">
        <Skeleton className="h-[240px] w-full" radius={26} />
      </div>
      <div className="mc-actions" aria-hidden="true">
        <Skeleton className="mc-main w-full" radius={13} />
        <div className="mc-row">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-[58px] w-full" radius={15} />
          ))}
        </div>
      </div>
      <div className="mc-rest" aria-hidden="true">
        <Skeleton className="h-[128px] w-full" radius={22} />
      </div>
    </div>
  )
}
