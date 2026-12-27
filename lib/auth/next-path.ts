/**
 * Where somebody goes on to after signing in: the page they asked for before
 * they were asked who they are, or Home.
 *
 * The value comes out of an address anybody can write, so it is not trusted. It
 * has to be a plain path to one of the app's own signed-in screens; everything
 * else, another site above all, is Home.
 */
const SCREENS = ['/home', '/my-card', '/scan', '/contacts', '/follow-ups', '/events', '/expo', '/settings', '/crm', '/batches', '/chat']

export function safeNext(value: string | null | undefined): string {
  if (!value || value.length > 300 || !/^\/[A-Za-z0-9/_\-?=&.%~]*$/.test(value) || value.includes('//')) return '/home'
  const path = value.split('?')[0]
  if (path.split('/').some((part) => /^(?:\.|%2e){1,2}$/i.test(part))) return '/home'
  return SCREENS.some((s) => path === s || path.startsWith(`${s}/`)) ? value : '/home'
}

/** The login address that remembers the page. Home needs no remembering. */
export function loginFor(pathAndQuery: string): string {
  const next = safeNext(pathAndQuery)
  return next === '/home' ? '/login' : `/login?next=${encodeURIComponent(next)}`
}
