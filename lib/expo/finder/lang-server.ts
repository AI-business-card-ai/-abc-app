import { cookies, headers } from 'next/headers'
import type { Lang } from '@/lib/expo/finder/types'
import { LANG_COOKIE, langOf } from '@/lib/expo/finder/words'

export async function expoLang(): Promise<Lang> {
  const [jar, head] = await Promise.all([cookies(), headers()])
  return langOf(jar.get(LANG_COOKIE)?.value, head.get('accept-language'))
}
