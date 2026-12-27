import Link from 'next/link'
import { IconArrowRight } from '@tabler/icons-react'

/** From the events to the search and the plan, for the accounts that test it. */
export default function ExpoLink({ event }: { event?: string }) {
  return (
    <Link href={event ? `/expo?event=${event}` : '/expo'} className="ev-mission m-press abc-focus-ring">
      <span>
        <b>Who do you want to meet?</b>
        <span>One sentence, and ABC suggests stands with the evidence. Test version.</span>
      </span>
      <i>
        Open Expo
        <IconArrowRight size={18} stroke={2} aria-hidden="true" />
      </i>
    </Link>
  )
}
