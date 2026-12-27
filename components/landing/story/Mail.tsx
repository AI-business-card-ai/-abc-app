import type { SamplePerson } from '@/lib/landing/story'

/** An address that breaks after its @, then before its last dot, where it has to break. */
export default function Mail({ of: { email } }: { of: SamplePerson }) {
  const at = email.indexOf('@') + 1
  const dot = email.lastIndexOf('.')
  return <>{email.slice(0, at)}<wbr />{email.slice(at, dot)}<wbr />{email.slice(dot)}</>
}
