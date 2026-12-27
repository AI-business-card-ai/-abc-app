import { Skeleton } from '@/components/ui/abc/Bits'

export default function PlannedEventLoading() {
  return (
    <div data-loading className="wk ev-one">
      <Skeleton className="mt-3 h-5 w-20" />
      <Skeleton className="mt-6 h-10 w-3/5" />
      <Skeleton className="mt-3 h-5 w-52 max-w-full" />
      <Skeleton className="mt-9 h-6 w-44" />
      <div className="wk-panel">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ev-stop">
            <Skeleton className="h-5 w-10" />
            <Skeleton className="h-5 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  )
}
