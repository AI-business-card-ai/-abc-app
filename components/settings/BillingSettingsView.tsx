'use client'

import { useState } from 'react'
import Link from 'next/link'
import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-react'
import ProRequiredNote from '@/components/billing/ProRequiredNote'
import SettingsFrame from '@/components/settings/SettingsFrame'
import type { ProKey } from '@/lib/billing/catalog'
import { NATIVE_PURCHASES_UNAVAILABLE_MESSAGE } from '@/lib/billing/commerce'
import { PRO_SOURCE_LABELS, type ProFeature } from '@/lib/billing/pro-features'
import type { BillingStatus } from '@/lib/billing/status'
import { planSummary } from '@/lib/settings/plan-summary'
import type { ABCProfile } from '@/lib/types'
import { userFacingRequestError } from '@/lib/network-error'

/**
 * Plan & Billing.
 *
 * What plan you are on, how much of it you have used, and Stripe's own portal
 * for an account that still has a legacy subscription. ABC does not reimplement
 * subscription management; it opens the portal that already exists.
 *
 * A free account is no longer sent to buy anything from here. The "Upgrade"
 * button used to open the legacy Starter / Growth / Pro / Team catalog, which is
 * retired. Smart Scan Packs have no purchase control yet (their credit counts
 * are not decided, and credits only count once the ledger is switched on), so
 * the page says so and links to the public pricing page, which explains the
 * current model and sells nothing.
 *
 * The plan figures come from `planSummary` so that this page and the settings
 * hub cannot describe the same plan differently.
 *
 * ABC Pro has its own section, fed by the server's entitlement resolver: whether
 * it is active, where from, and until when. It offers a purchase only for a Pro
 * product that is actually configured to be bought, and names no price — the
 * checkout shows the real one. Otherwise it says plainly that Pro cannot be
 * bought yet.
 *
 * Inside the App Store and Google Play apps (`webCheckout` false) no web checkout,
 * portal or pricing link is shown, and nothing points elsewhere to buy: the page
 * reports the plan and says purchases are not available in the app. See
 * lib/billing/commerce.ts.
 */

export type ProProductOption = { key: ProKey; available: boolean }

const PRODUCT_LABELS: Record<ProKey, string> = {
  pro_event: PRO_SOURCE_LABELS.event_pass,
  pro_monthly: PRO_SOURCE_LABELS.monthly,
  pro_annual: PRO_SOURCE_LABELS.annual,
}

function formatDate(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * A Pro subscription Stripe can still charge — the same states that stop an
 * account from being deleted (account_deletion_blocker). Its owner needs the
 * portal to cancel it, and the plan section above only offers the portal for a
 * legacy paid plan.
 */
function subscriptionStillBills(pro: BillingStatus['pro']): boolean {
  if (pro.productKey !== 'pro_monthly' && pro.productKey !== 'pro_annual') return false
  return pro.status !== null && pro.status !== 'canceled' && pro.status !== 'expired'
}

function proLine(pro: BillingStatus['pro']): string {
  if (pro.viaFounder) return 'Included with founder access.'
  if (!pro.active) return 'Not active.'

  const label = PRO_SOURCE_LABELS[pro.source]
  const date = formatDate(pro.endsAt)
  if (!date) return label
  if (pro.source === 'event_pass') return `${label} · until ${date}`
  return pro.renews ? `${label} · renews ${date}` : `${label} · ends ${date}`
}

export default function BillingSettingsView({
  profile,
  pro,
  proProducts,
  requiredFeature,
  webCheckout = true,
}: {
  profile: Partial<ABCProfile>
  pro: BillingStatus['pro']
  proProducts: ProProductOption[]
  requiredFeature: ProFeature | null
  /** False inside the store apps, where the web checkout is not offered. */
  webCheckout?: boolean
}) {
  const [portalLoading, setPortalLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checkoutKey, setCheckoutKey] = useState<ProKey | null>(null)
  const [proError, setProError] = useState<string | null>(null)

  const { planLabel, paid, exempt, usageLine, scansUsed, scanLimit } = planSummary(profile)
  const buyable = proProducts.filter((product) => product.available)

  async function openBillingPortal() {
    setPortalLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' })
      const data = await res.json()
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not open the billing portal.')
      window.location.href = data.url
    } catch (err) {
      setError(userFacingRequestError(err, 'Could not open the billing portal.'))
      setPortalLoading(false)
    }
  }

  async function startProCheckout(productKey: ProKey) {
    setCheckoutKey(productKey)
    setProError(null)
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productKey }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not start checkout.')
      window.location.href = data.url
    } catch (err) {
      setProError(userFacingRequestError(err, 'Could not start checkout.'))
      setCheckoutKey(null)
    }
  }

  const metered = !exempt && Number.isFinite(scanLimit) && scanLimit > 0

  const portalButton = (
    <button type="button" onClick={() => void openBillingPortal()} disabled={portalLoading} className="wk-button m-press abc-focus-ring">
      {portalLoading ? 'Opening…' : 'Manage subscription'}
    </button>
  )

  return (
    <SettingsFrame section="billing" title="Plan & Billing">
      <section className="wk-panel wk-pad" style={{ marginTop: 20 }} aria-label="Your plan">
        <div className="st-service-top">
          <h2 className="text-[21px] font-bold leading-tight tracking-[-0.02em]">{planLabel}</h2>
          {paid ? <ActiveMark /> : null}
        </div>
        <p className="mt-1.5 text-[15px]" style={{ fontVariantNumeric: 'tabular-nums' }}>{usageLine}</p>
        {metered ? (
          <div className="st-meter" aria-hidden="true">
            <i
              data-full={scansUsed >= scanLimit ? '' : undefined}
              style={{ width: `${Math.min(100, Math.round((scansUsed / scanLimit) * 100))}%`, visibility: scansUsed > 0 ? undefined : 'hidden' }}
            />
          </div>
        ) : null}

        {!webCheckout ? (
          paid || exempt ? null : (
            <p className="wk-value mt-3">{NATIVE_PURCHASES_UNAVAILABLE_MESSAGE}</p>
          )
        ) : paid && profile.stripe_customer_id ? (
          <div className="wk-actions">{portalButton}</div>
        ) : exempt ? null : (
          <p className="wk-value mt-3">
            Smart Scan Packs can’t be bought here yet.{' '}
            <Link href="/pricing" className="font-medium text-abc-gold-accent abc-focus-ring">
              How pricing works
            </Link>
          </p>
        )}
        <Failure text={error} />
      </section>

      <section id="pro" className="wk-panel wk-pad" aria-label="ABC Pro">
        <div className="st-service-top">
          <h2 className="text-[21px] font-bold leading-tight tracking-[-0.02em]">ABC Pro</h2>
          {pro.active ? <ActiveMark /> : null}
        </div>

        <p className="mt-1.5 text-[15px]">{proLine(pro)}</p>
        <p className="wk-value mt-3">
          Smart Follow-up, scheduled follow-ups, sending from Gmail and CRM sync. Smart Scan credits are
          separate.
        </p>

        {webCheckout && profile.stripe_customer_id && subscriptionStillBills(pro) ? (
          <div className="wk-actions">{portalButton}</div>
        ) : null}

        {requiredFeature && !pro.active ? (
          <div className="mt-3">
            <ProRequiredNote feature={requiredFeature} showPlanLink={false} />
          </div>
        ) : null}

        {pro.active ? null : !webCheckout ? (
          <p className="wk-value mt-3">{NATIVE_PURCHASES_UNAVAILABLE_MESSAGE}</p>
        ) : buyable.length > 0 ? (
          <div className="wk-actions">
            {buyable.map((product) => (
              <button
                key={product.key}
                type="button"
                onClick={() => void startProCheckout(product.key)}
                disabled={checkoutKey !== null}
                className="wk-button m-press abc-focus-ring"
              >
                {checkoutKey === product.key ? 'Opening…' : PRODUCT_LABELS[product.key]}
              </button>
            ))}
          </div>
        ) : (
          <p className="wk-value mt-3">ABC Pro isn’t available to buy yet.</p>
        )}
        <Failure text={proError} />
      </section>
    </SettingsFrame>
  )
}

function ActiveMark() {
  return (
    <span className="wk-state" data-tone="good">
      <IconCircleCheck size={17} stroke={2} aria-hidden="true" />
      Active
    </span>
  )
}

function Failure({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <p className="wk-note mt-3" data-tone="bad" role="alert">
      <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
      {text}
    </p>
  )
}
