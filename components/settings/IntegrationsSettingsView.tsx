'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { IconAlertTriangle, IconCircleCheck, IconCircleDashed, IconInfoCircle, IconPlugConnectedX } from '@tabler/icons-react'
import ProRequiredNote from '@/components/billing/ProRequiredNote'
import SettingsFrame from '@/components/settings/SettingsFrame'
import {
  CRM_PROVIDERS,
  crmStatusLabel,
  type CrmConnectionView,
  type CrmStatusLabel,
} from '@/lib/crm/providers'

/**
 * Integrations.
 *
 * Every CRM ABC supports, and whether each one is connected — read from
 * `/api/crm/connections`, which reads `crm_connections`. That is the only place
 * a connection is recorded, and this screen deliberately has no second opinion:
 * no profile columns, no local heuristics, no "we have a token so it must be
 * working". The disconnected profile column this app used to consult for
 * Salesforce had been dropped from the database, and the read that failed was
 * being silently swallowed, so a connected CRM rendered as disconnected.
 *
 * CSV is not here. It has no OAuth, no connection and no connected state — it
 * is ABC's own data in a format anyone can open, and listing it beside HubSpot
 * would imply an account somewhere to connect to.
 *
 * The status wording comes from `crmStatusLabel`, the same function the contact
 * push card uses, so the two cannot disagree about what "connected" means. A
 * connection that needs reauthorising is not connected: it exists and it cannot
 * be used.
 *
 * CRM sync is ABC Pro. A Free account still sees every connection it has, and
 * can always disconnect one — connecting and syncing are what Pro adds, and the
 * server refuses them regardless of what this screen shows.
 *
 * In the store apps the same Connect link is shown. The app's shell recognises it
 * and runs the native connection flow (lib/connectors/native.ts) through the
 * system browser, so there is one button and one screen for both.
 */

const STATUS_TEXT: Record<CrmStatusLabel, string> = {
  connected: 'Connected',
  needs_reconnect: 'Needs reconnecting',
  not_connected: 'Not connected',
}

const STATUS_TONE: Record<CrmStatusLabel, 'good' | 'bad' | undefined> = {
  connected: 'good',
  needs_reconnect: 'bad',
  not_connected: undefined,
}

const STATUS_ICON: Record<CrmStatusLabel, typeof IconCircleCheck> = {
  connected: IconCircleCheck,
  needs_reconnect: IconPlugConnectedX,
  not_connected: IconCircleDashed,
}

function Status({ label }: { label: CrmStatusLabel }) {
  const Icon = STATUS_ICON[label]
  return (
    <span className="wk-state" data-tone={STATUS_TONE[label]}>
      <Icon size={17} stroke={2} aria-hidden="true" />
      {STATUS_TEXT[label]}
    </span>
  )
}

/** One service: its name, its state, what it is for, and what can be done with it. */
function Service({ name, state, about, children }: { name: string; state: ReactNode; about: string; children?: ReactNode }) {
  return (
    <section className="st-service" aria-label={name}>
      <div className="st-service-top">
        <h3 className="wk-name">{name}</h3>
        {state}
      </div>
      <p className="wk-value">{about}</p>
      {children}
    </section>
  )
}

/** Connecting again means signing in there again, so a slip of the thumb is asked about. */
function Ask({ name, stays, busy, onYes, onNo }: { name: string; stays: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="st-ask" role="group" aria-label={`Disconnect ${name}?`}>
      <p><strong className="font-semibold">Disconnect {name}?</strong> {stays}</p>
      <div className="wk-actions" style={{ marginTop: 10 }}>
        <button type="button" onClick={onYes} disabled={busy} className="wk-button m-press abc-focus-ring" data-danger="full">
          {busy ? 'Disconnecting…' : 'Disconnect'}
        </button>
        <button type="button" onClick={onNo} disabled={busy} autoFocus className="wk-button m-press abc-focus-ring">
          Keep it
        </button>
      </div>
    </div>
  )
}

type ConnectionMap = Record<string, CrmConnectionView>

/** Connecting returns here; in the apps the shell turns this link into the native flow. */
const GMAIL_CONNECT_PATH = `/api/auth/google-gmail?returnTo=${encodeURIComponent('/settings/integrations')}`
const GMAIL_DISCONNECT_PATH = '/api/auth/google-gmail/disconnect'

export default function IntegrationsSettingsView({
  pro,
  nativeApp = false,
  nativeConnectRetry = false,
  gmail,
}: {
  pro: boolean
  /** Inside the store apps. */
  nativeApp?: boolean
  /** The app reached a web connect route directly, which it cannot finish (lib/native/connect-gate.ts). */
  nativeConnectRetry?: boolean
  /** Whether a Gmail mailbox is connected (`google_connected`), and which. Null when it could not be read. */
  gmail: { connected: boolean; mailbox: string | null } | null
}) {
  const [gmailState, setGmailState] = useState(gmail ?? { connected: false, mailbox: null })
  const [connections, setConnections] = useState<ConnectionMap>({})
  const [loading, setLoading] = useState(true)
  /** Not read is not "not connected": then nothing is claimed and nothing offered. */
  const [unread, setUnread] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [asking, setAsking] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/crm/connections')
      if (!res.ok) throw new Error('load failed')
      const json = (await res.json()) as { connections?: { provider: string }[] }
      const next: ConnectionMap = {}
      for (const row of json.connections ?? []) {
        next[row.provider] = row as CrmConnectionView
      }
      setConnections(next)
      setUnread(false)
      return true
    } catch (err) {
      console.error('[settings/integrations] load failed:', err instanceof Error ? err.name : 'unknown')
      setUnread(true)
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function disconnectGmail() {
    setBusy('gmail')
    setError(null)
    try {
      const res = await fetch(GMAIL_DISCONNECT_PATH, { method: 'DELETE' })
      if (!res.ok) throw new Error('disconnect failed')
      setGmailState({ connected: false, mailbox: null })
      setAsking(null)
    } catch (err) {
      console.error('[settings/integrations] gmail disconnect failed:', err instanceof Error ? err.name : 'unknown')
      setError('Could not disconnect Gmail. Try again.')
    } finally {
      setBusy(null)
    }
  }

  async function disconnect(providerId: string, providerName: string) {
    setBusy(providerId)
    setError(null)
    try {
      const res = await fetch(`/api/auth/${providerId}/disconnect`, { method: 'DELETE' })
      if (!res.ok) throw new Error('disconnect failed')
      // Said by the answer itself; the reading after it only confirms.
      setConnections(({ [providerId]: _gone, ...rest }) => rest)
      setAsking(null)
      await load()
    } catch (err) {
      console.error('[settings/integrations] disconnect failed:', err instanceof Error ? err.name : 'unknown')
      setError(`Could not disconnect ${providerName}. Try again.`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <SettingsFrame section="integrations" title="Integrations" lede="Where your contacts and messages can go from ABC.">
      {pro ? null : (
        <div className="mt-4">
          <ProRequiredNote feature="crm" />
        </div>
      )}

      {nativeApp && nativeConnectRetry ? (
        <p className="wk-note mt-4" role="status">
          <IconInfoCircle size={19} stroke={1.8} aria-hidden="true" />
          That connection didn’t start. Tap Connect again — it opens in your browser and returns here.
        </p>
      ) : null}

      {error ? (
        <p className="wk-note mt-4" data-tone="bad" role="alert">
          <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <div className="wk-group">
        <h2 className="wk-h2">Your CRM</h2>
        {unread ? (
          <div className="wk-note" data-tone="bad" role="alert" style={{ marginTop: 10 }}>
            <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
            <p>
              We could not check what is connected. Nothing was changed.{' '}
              <button type="button" onClick={() => { setLoading(true); void load() }} disabled={loading}>
                {loading ? 'Checking…' : 'Try again'}
              </button>
            </p>
          </div>
        ) : null}
        <div className="wk-panel">
          {CRM_PROVIDERS.map((provider) => {
            const label = crmStatusLabel(connections[provider.id])
            const connected = label !== 'not_connected'

            return (
              <Service
                key={provider.id}
                name={provider.name}
                state={
                  loading ? <span className="wk-state">Checking…</span> : unread ? <span className="wk-state">Not known</span> : <Status label={label} />
                }
                about={
                  !loading && !unread && label === 'needs_reconnect'
                    ? `${provider.name} no longer accepts the connection, so contacts cannot be sent there.`
                    : `Send a contact to ${provider.name} from its screen.`
                }
              >
                {loading && pro ? (
                  // Connect or Disconnect comes here in a moment. The rows below stay where they are.
                  <div className="wk-actions" aria-hidden="true">
                    <span className="wk-button m-skeleton" style={{ width: 104, borderColor: 'transparent' }} />
                  </div>
                ) : loading || unread || (!pro && !connected) ? null : asking === provider.id ? (
                  <Ask
                    name={provider.name}
                    stays="What you already sent there stays."
                    busy={busy === provider.id}
                    onYes={() => void disconnect(provider.id, provider.name)}
                    onNo={() => setAsking(null)}
                  />
                ) : (
                  <div className="wk-actions">
                    {pro ? (
                      <a
                        href={provider.connectPath}
                        className="wk-button m-press abc-focus-ring"
                        data-ink={label === 'needs_reconnect' ? '' : undefined}
                      >
                        {connected ? 'Reconnect' : 'Connect'}
                      </a>
                    ) : null}

                    {connected ? (
                      <button type="button" onClick={() => setAsking(provider.id)} className="wk-button m-press abc-focus-ring">
                        Disconnect
                      </button>
                    ) : null}
                  </div>
                )}
              </Service>
            )
          })}
        </div>
      </div>

      {/*
        Gmail, beside the CRMs because it is the same kind of thing: a
        connector the owner grants and can take back. Disconnect is offered to
        everyone who has a mailbox connected, Pro or not; connecting is Pro.
        Signing in with Google is not a connection and is not shown here.
      */}
      <div className="wk-group">
        <h2 className="wk-h2">Your mailbox</h2>
        <div className="wk-panel">
          <Service
            name="Gmail"
            state={
              gmail === null ? (
                <span className="wk-state">Not known</span>
              ) : (
                <Status label={gmailState.connected ? 'connected' : 'not_connected'} />
              )
            }
            about={
              gmail === null
                ? 'We could not check your mailbox. Open this page again to try.'
                : gmailState.connected && gmailState.mailbox
                  ? `Sending from ${gmailState.mailbox}`
                  : 'Send follow-ups from your own address.'
            }
          >
            {gmail === null ? null : asking === 'gmail' ? (
              <Ask
                name="Gmail"
                stays="Emails you already sent stay in your mailbox."
                busy={busy === 'gmail'}
                onYes={() => void disconnectGmail()}
                onNo={() => setAsking(null)}
              />
            ) : (
              <>
                {!gmailState.connected && !pro ? null : (
                  <div className="wk-actions">
                    {!gmailState.connected && pro ? (
                      <a href={GMAIL_CONNECT_PATH} className="wk-button m-press abc-focus-ring">
                        Connect
                      </a>
                    ) : null}
                    {gmailState.connected ? (
                      <button type="button" onClick={() => setAsking('gmail')} className="wk-button m-press abc-focus-ring">
                        Disconnect
                      </button>
                    ) : null}
                  </div>
                )}
              </>
            )}
          </Service>
        </div>
      </div>
    </SettingsFrame>
  )
}
