import { Skeleton } from '@/components/ui/abc/Bits'

export default function BatchLoading() {
  return (
    <div data-loading className="wk" style={{ maxWidth: 1000 }}>
      <Skeleton className="h-9 w-3/5" />
      <Skeleton className="mt-3 h-5 w-40" />
      <div className="wk-panel" style={{ marginTop: 22 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="wk-row">
            <Skeleton className="h-6 w-6" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  )
}
