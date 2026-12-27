import { X509Certificate, createPrivateKey } from 'node:crypto'
import { walletAvailability, type WalletAvailability } from '@/lib/card/wallet'
import { readAppleWalletConfig } from '@/lib/card/wallet-apple'
import { readGoogleWalletConfig } from '@/lib/card/wallet-google'

/**
 * Which wallets this server can really issue a pass for, right now.
 *
 * `walletAvailability` answers whether every setting is present. That is not
 * the same: an expired certificate, a key that belongs to another certificate
 * or a value cut in half while it was pasted are all "present", and the person
 * who taps "Add to Apple Wallet" is the one who finds out. So the material is
 * opened and compared here, on this machine, without calling anyone.
 *
 * Server only. What leaves is two booleans; what is wrong goes to the server's
 * log, by its kind and never by its value.
 */
export function walletReady(now: Date = new Date()): WalletAvailability {
  const configured = walletAvailability()
  return {
    apple: configured.apple && works('Apple', () => appleFault(now)),
    google: configured.google && works('Google', googleFault),
  }
}

const reported = new Set<string>()

function works(provider: string, fault: () => string | null): boolean {
  let reason: string | null
  try {
    reason = fault()
  } catch {
    // The library's own message can quote what it was given.
    reason = 'the key or certificate cannot be read'
  }
  if (reason && !reported.has(provider + reason)) {
    reported.add(provider + reason)
    console.error(`[wallet] ${provider} is configured but cannot issue passes: ${reason}`)
  }
  return reason === null
}

function appleFault(now: Date): string | null {
  const config = readAppleWalletConfig()
  if (!config) return 'a setting is missing'

  const pass = new X509Certificate(config.signerCert)
  const issuer = new X509Certificate(config.wwdr)
  const key = createPrivateKey({ key: config.signerKey, passphrase: config.signerKeyPassphrase })
  const valid = (cert: X509Certificate) => new Date(cert.validFrom) <= now && now < new Date(cert.validTo)

  if (!valid(pass)) return 'the pass certificate is not valid today'
  if (!valid(issuer)) return 'the Apple intermediate certificate is not valid today'
  if (!pass.checkPrivateKey(key)) return 'the private key belongs to another certificate'
  if (!pass.checkIssued(issuer)) return 'the intermediate certificate did not issue the pass certificate'
  // Apple writes both into the certificate, and a phone refuses a pass that says otherwise.
  if (!pass.subject.includes(config.passTypeIdentifier)) return 'the certificate is for another pass type'
  if (!pass.subject.includes(config.teamIdentifier)) return 'the certificate is for another team'
  return null
}

function googleFault(): string | null {
  const config = readGoogleWalletConfig()
  if (!config) return 'a setting is missing'
  return createPrivateKey(config.serviceAccountKey).asymmetricKeyType === 'rsa' ? null : 'the service account key is not an RSA key'
}
