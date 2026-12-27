import { Skeleton } from '@/components/ui/abc/Bits'

export default function ExpoLoading() {
  return (
    <div data-loading className="wk xp">
      <header className="wk-band">
        <Skeleton className="h-9 w-3/5" />
        <Skeleton className="mt-3 h-5 w-4/5" />
        <Skeleton className="mt-5 h-[76px] w-full" radius={16} />
      </header>
    </div>
  )
}
