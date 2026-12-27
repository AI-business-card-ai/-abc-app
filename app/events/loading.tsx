import { Skeleton } from '@/components/ui/abc/Bits'

/*
  Without a loading state this route gave no sign a tap had registered: Next
  can only prefetch a dynamic page up to its nearest loading boundary, so the
  previous screen stayed up until every meeting had come back.
*/
export default function EventsLoading() {
  return (
    <div data-loading className="wk">
      <header className="wk-band ev-band">
        <h1>Events</h1>
        <Skeleton className="mt-5 h-5 w-40" />
        <Skeleton className="mt-3 h-9 w-3/5" />
        <Skeleton className="mt-3 h-5 w-52 max-w-full" />
      </header>
      <div className="wk-panel" style={{ marginTop: 22 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="wk-row ev-row">
            <Skeleton className="h-[50px] w-11" radius={13} />
            <Skeleton className="h-10 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  )
}
