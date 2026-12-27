import { Skeleton } from '@/components/ui/abc/Bits'

export default function EventLoading() {
  return (
    <div data-loading className="wk ev-one">
      <Skeleton className="mt-3 h-5 w-20" />
      <Skeleton className="mt-6 h-9 w-3/5" />
      <Skeleton className="mt-3 h-5 w-48" />
      <div className="wk-panel" style={{ marginTop: 26 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="ev-met">
            <Skeleton className="h-5 w-44 max-w-full" />
            <Skeleton className="mt-3 h-4 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  )
}
