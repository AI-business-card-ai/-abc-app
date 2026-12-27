import { isFounder, type AuthIdentity } from '@/lib/scan/entitlement'

/**
 * Who may use Expo while it is a test version.
 *
 * Decided on the server, from the signed-in and confirmed identity, by the same
 * rule that already gives the owner's account its other rights. There is no
 * address to know, no switch in the browser, and nobody gets it by signing up
 * first. Everybody else is told that it is coming.
 */
export const expoAccess = (user: AuthIdentity | null | undefined): boolean => isFounder(user)
