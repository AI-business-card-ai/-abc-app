'use client'

import { useCallback, useMemo, useState } from 'react'
import { IconHistory, IconSparkles } from '@tabler/icons-react'
import SettingsFrame from '@/components/settings/SettingsFrame'
import Choice from '@/components/ui/abc/Choice'
import Field from '@/components/ui/abc/Field'
import LeaveGuard from '@/components/ui/abc/LeaveGuard'
import SaveBar, { type SaveStatus } from '@/components/ui/abc/SaveBar'
import {
  formOf, GOALS, inWords, LANGUAGES, LENGTHS, rowOf, sameForm, STYLES, type FollowUpForm,
} from '@/lib/settings/follow-up-form'
import { createClientComponent } from '@/lib/supabase'
import type { ABCProfile } from '@/lib/types'
import { useDraft } from '@/lib/ui/useDraft'

/** What ABC writes follow-ups from, and how. The form is as narrow as its save. */
export default function FollowUpSettingsView({ initialProfile }: { initialProfile: Partial<ABCProfile> }) {
  const supabase = useMemo(() => createClientComponent(), [])
  const [stored, setStored] = useState(() => formOf(initialProfile as Record<string, unknown>))
  const [form, setForm] = useState(stored)
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  const dirty = !sameForm(form, stored)
  const draft = useDraft(`follow-up-settings:${initialProfile.id ?? ''}`, form, dirty, setForm)

  function set<K extends keyof FollowUpForm>(key: K) {
    return (value: FollowUpForm[K]) => {
      setForm((now) => ({ ...now, [key]: value }))
      setStatus('idle')
    }
  }

  const save = useCallback(async (): Promise<boolean> => {
    setStatus('saving')
    setError(null)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setStatus('error')
        setError('You are signed out. Sign in again, then save.')
        return false
      }
      const { error: refused } = await supabase.from('abc_profiles').update(rowOf(form)).eq('id', user.id)
      if (refused) throw refused
      setStored(form)
      setStatus('saved')
      setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), 2500)
      return true
    } catch (err) {
      console.error('[settings/follow-up] save failed:', err instanceof Error ? err.name : 'unknown')
      setStatus('error')
      setError('Not saved. Check your connection.')
      return false
    }
  }, [form, supabase])

  return (
    <SettingsFrame section="follow-up" title="Smart Follow-up" lede="What ABC knows about you when it writes, and how it sounds.">
      {draft.back ? (
        <p className="wk-note m-fade" role="status" style={{ marginTop: 16 }}>
          <IconHistory size={19} stroke={1.8} aria-hidden="true" />
          What you typed last time is still here. It is not saved yet.
        </p>
      ) : null}

      <section className="wk-group" aria-labelledby="fs-how">
        <h2 id="fs-how" className="wk-h2">How it writes</h2>
        <div className="wk-panel wk-pad flex flex-col gap-6">
          <p className="wk-note" data-tone="lime" aria-live="polite">
            <IconSparkles size={19} stroke={1.8} aria-hidden="true" />
            <strong className="font-semibold">{inWords(form)}</strong>
          </p>
          <Choice label="Tone" value={form.communication_style} options={STYLES} onChange={set('communication_style')} />
          <Choice label="Length" value={form.message_length} options={LENGTHS} onChange={set('message_length')} />
          <Choice label="Language" value={form.outreach_language} options={LANGUAGES} onChange={set('outreach_language')} />
          <Choice label="What the message should lead to" value={form.message_goal} options={GOALS} onChange={set('message_goal')} />
        </div>
      </section>

      <section className="wk-group" aria-labelledby="fs-what">
        <h2 id="fs-what" className="wk-h2">What it writes from</h2>
        <div className="wk-panel wk-pad flex flex-col gap-5">
          <Field
            label="Who you want to meet"
            value={form.goals}
            onChange={set('goals')}
            placeholder="Expo partners, B2B investors, distributors in the EU"
            rows={3}
          />
          <Field
            label="Your product or service"
            value={form.product_description}
            onChange={set('product_description')}
            placeholder="Digital business cards that end in your CRM"
          />
          <Field
            label="Your typical customer"
            value={form.icp}
            onChange={set('icp')}
            placeholder="Sales directors at B2B tech companies"
          />
        </div>
      </section>

      <div className="wk-clear" />
      <SaveBar
        dirty={dirty}
        status={status}
        error={error}
        onSave={() => void save()}
        onDiscard={() => {
          setForm(stored)
          setStatus('idle')
        }}
      />
      <LeaveGuard dirty={dirty} what="these settings" onSave={save} onDrop={draft.drop} />
    </SettingsFrame>
  )
}
