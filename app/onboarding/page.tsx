'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { IconCheck, IconCopy, IconPhoto, IconScan, IconSparkles } from '@tabler/icons-react'
import { GateTitle, useGate } from '@/components/gate/Gate'
import GateCard, { nameSize } from '@/components/gate/GateCard'
import { Choice, Chips, Field, Go, Notice } from '@/components/gate/parts'
import { cardQrSrc } from '@/components/card/CardQrImage'
import T from '@/components/landing/T'
import { checkForm, type Problems, type Wanted } from '@/lib/gate/check'
import {
  GOALS, LENGTHS, MESSAGE_LANGUAGES, SPOKEN, TONES, draftSample, savedGoal, savedLength,
  type Goal, type Length, type MessageLanguage, type Tone,
} from '@/lib/gate/draft-sample'
import { say } from '@/lib/gate/say'
import { createClientComponent } from '@/lib/supabase'
import { normalizeAbcProfile, stripProfileSecrets, PROFILE_SAFE_COLUMNS } from '@/lib/profile-defaults'
import { slugifyName, normalizeCardSlug, isValidCardSlug } from '@/lib/card/slug'
import { uploadCardMedia } from '@/lib/card/media'
import { CARD_PUBLIC_BASE } from '@/lib/card/types'
import type { ABCProfile } from '@/lib/types'

/**
 * First run, card first.
 *
 * ABC Card's first useful artifact is the card. Onboarding used to ask five
 * questions about outreach messaging before it mentioned one — and then let the
 * card step be skipped, so a visitor could reach "You're all set" holding no
 * public URL and no QR. Identity and the card now come first and finish
 * onboarding between them; the messaging questions still exist, still write the
 * same fields, and are simply offered afterwards.
 *
 *   0 welcome · 1 identity · 2 card · 3 card is live
 *   4 what you sell · 5 ideal client · 6 tone · 7 length and goal
 *
 * Steps 4–7 are optional. Leaving after step 3 leaves a complete account with a
 * live card.
 */
type Step = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

/** The steps that must happen before the account is usable. */
const CORE_STEPS: Step[] = [1, 2]
/** The steps that teach ABC how to follow up. Skippable, in any order, later. */
const PERSONALIZATION_STEPS: Step[] = [4, 5, 6, 7]

type Said = Record<'en' | 'de', string>

/*
  The value is what is stored and what the writer reads, in English whatever
  the language of the screen; only the label is translated.
*/
const same = (...names: string[]) => names.map((name) => ({ value: name, label: { en: name, de: name } }))
const ROLES = [
  { value: 'Founders', label: { en: 'Founders', de: 'Gründer:innen' } },
  { value: 'Sales Directors', label: { en: 'Sales directors', de: 'Vertriebsleitung' } },
  ...same('VPs', 'CTOs', 'Marketing', 'HR'),
]
const INDUSTRIES = [
  { value: 'Tech', label: { en: 'Tech', de: 'Technologie' } },
  { value: 'Finance', label: { en: 'Finance', de: 'Finanzen' } },
  { value: 'Healthcare', label: { en: 'Healthcare', de: 'Gesundheit' } },
  { value: 'Manufacturing', label: { en: 'Manufacturing', de: 'Industrie' } },
  { value: 'Retail', label: { en: 'Retail', de: 'Handel' } },
]
const SIZES = [
  { value: 'SMB', label: { en: 'Small', de: 'Klein' } },
  { value: 'Mid-market', label: { en: 'Medium', de: 'Mittel' } },
  { value: 'Enterprise', label: { en: 'Large', de: 'Groß' } },
]
const REGIONS = [
  { value: 'EU', label: { en: 'EU', de: 'EU' } },
  { value: 'US', label: { en: 'US', de: 'USA' } },
  { value: 'Global', label: { en: 'Global', de: 'Weltweit' } },
]
const TONE_LABELS: Record<Tone, Said> = {
  'Direct & Professional': { en: 'Direct and professional', de: 'Direkt und professionell' },
  'Friendly & Casual': { en: 'Friendly and casual', de: 'Freundlich und locker' },
}
const LANGUAGE_LABELS: Record<MessageLanguage, Said> = {
  EN: { en: 'English', de: 'Englisch' },
  DE: { en: 'German', de: 'Deutsch' },
  CZ: { en: 'Czech', de: 'Tschechisch' },
  SK: { en: 'Slovak', de: 'Slowakisch' },
}
const LENGTH_LABELS: Record<Length, Said> = { short: { en: 'Short', de: 'Kurz' }, medium: { en: 'A little longer', de: 'Etwas länger' } }
const GOAL_LABELS: Record<Goal, Said> = {
  'Schedule a meeting': { en: 'Set up a meeting', de: 'Einen Termin' },
  'Start a conversation': { en: 'Stay in touch', de: 'In Kontakt bleiben' },
}
const labelled = <V extends string>(values: readonly V[], labels: Record<V, Said>) => values.map((value) => ({ value, label: labels[value] }))

const IDENTITY: Wanted[] = [
  { id: 'name', missing: { en: 'Your card needs your name.', de: 'Deine Karte braucht deinen Namen.' } },
  { id: 'company', missing: { en: 'Your card needs your company.', de: 'Deine Karte braucht deine Firma.' } },
  { id: 'role', missing: { en: 'Your card needs your role.', de: 'Deine Karte braucht deine Position.' } },
]
const BAD_ADDRESS = 'A card address needs 3–40 characters: letters, numbers and hyphens.'
const TOO_LITTLE: Said = { en: 'A few more words, please: at least 10 characters.', de: 'Bitte etwas mehr: mindestens 10 Zeichen.' }
const both = (message: string): Said => ({ en: say(message, 'en'), de: say(message, 'de') })

/** What each step is about. Two lines, the second in lime. */
const TITLES: Record<Step, Record<'en' | 'de', ReactNode>> = {
  0: { en: <>Make your <br /><em>card.</em></>, de: <>Mach deine <br /><em>Karte.</em></> },
  1: { en: <>Who <br /><em>are you?</em></>, de: <>Wer <br /><em>bist du?</em></> },
  2: { en: <>Almost <br /><em>live.</em></>, de: <>Fast <br /><em>online.</em></> },
  3: { en: <>Your card <br /><em>is live.</em></>, de: <>Deine Karte <br /><em>ist online.</em></> },
  4: { en: <>What do you <br /><em>offer?</em></>, de: <>Was bietest <br /><em>du an?</em></> },
  5: { en: <>Who should <br /><em>you meet?</em></>, de: <>Wen willst <br /><em>du treffen?</em></> },
  6: { en: <>How should <br /><em>it sound?</em></>, de: <>Wie soll <br /><em>es klingen?</em></> },
  7: { en: <>How long, <br /><em>what for?</em></>, de: <>Wie lang, <br /><em>wozu?</em></> },
}
const EDIT_TITLE = { en: <>How ABC <br /><em>writes for you.</em></>, de: <>So schreibt <br /><em>ABC für dich.</em></> }
const TEXTS: Partial<Record<Step, Said>> = {
  0: { en: 'Two quick steps, then it has a link and a QR code you can show to anyone.', de: 'Zwei kurze Schritte, dann hat sie einen Link und einen QR-Code, den du jedem zeigen kannst.' },
  1: { en: 'This is what people see on your card.', de: 'Das sehen andere auf deiner Karte.' },
  2: { en: 'A photo and LinkedIn are optional. You can change everything later.', de: 'Foto und LinkedIn sind freiwillig. Du kannst später alles ändern.' },
  3: { en: 'Whoever opens the link or scans the code gets your details and can send you theirs.', de: 'Wer den Link öffnet oder den Code scannt, bekommt deine Daten und kann dir die eigenen schicken.' },
  4: { en: 'One or two sentences, the way you would say them at the stand.', de: 'Ein, zwei Sätze, so wie du sie am Stand sagen würdest.' },
  5: { en: 'Describe them, or pick what fits.', de: 'Beschreibe sie oder wähle aus, was passt.' },
  6: { en: 'For the messages ABC drafts for you.', de: 'Für die Nachrichten, die ABC dir vorschlägt.' },
  7: { en: 'You read and change every draft before you send it.', de: 'Du liest und änderst jeden Vorschlag, bevor du ihn verschickst.' },
}
const EDIT_TEXT: Said = { en: 'Update your answers, and new drafts follow them.', de: 'Passe deine Antworten an, und neue Vorschläge richten sich danach.' }

export default function OnboardingPage() {
  const router = useRouter()
  const supabase = createClientComponent()
  const { lang } = useGate()

  const [step, setStep] = useState<Step>(0)
  const [direction, setDirection] = useState(1)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  /** The profile could not be read. Not the same as a profile that is empty. */
  const [unread, setUnread] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [copied, setCopied] = useState(false)

  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [product, setProduct] = useState('')
  const [icp, setIcp] = useState('')
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const [selectedIndustries, setSelectedIndustries] = useState<string[]>([])
  const [selectedSizes, setSelectedSizes] = useState<string[]>([])
  const [selectedRegions, setSelectedRegions] = useState<string[]>([])
  const [tone, setTone] = useState<Tone>(TONES[0])
  const [language, setLanguage] = useState<MessageLanguage>('EN')
  const [messageLength, setMessageLength] = useState<Length>('short')
  const [goal, setGoal] = useState<Goal>(GOALS[0])
  const [cardPhotoUrl, setCardPhotoUrl] = useState('')
  const [cardLinkedin, setCardLinkedin] = useState('')
  const [cardSlug, setCardSlug] = useState('')
  const [cardSaving, setCardSaving] = useState(false)
  const [cardError, setCardError] = useState<string | null>(null)
  const [photoUploading, setPhotoUploading] = useState(false)

  /**
   * The address the server actually reserved.
   *
   * Separate from `cardSlug`, which is whatever is currently in the field. Only
   * a value the server confirmed may be shown as a live link, so the success
   * screen can never advertise a URL that was never published.
   */
  const [publishedSlug, setPublishedSlug] = useState('')

  const swipeStart = useRef<{ x: number; y: number } | null>(null)

  const progress = useMemo(() => {
    if (CORE_STEPS.includes(step)) {
      return { index: CORE_STEPS.indexOf(step) + 1, total: CORE_STEPS.length }
    }
    if (PERSONALIZATION_STEPS.includes(step)) {
      return { index: PERSONALIZATION_STEPS.indexOf(step) + 1, total: PERSONALIZATION_STEPS.length }
    }
    return null
  }, [step])

  const combinedIcp = useMemo(() => {
    const parts = [icp.trim()]
    if (selectedRoles.length) parts.push(`Target roles: ${selectedRoles.join(', ')}`)
    if (selectedIndustries.length) parts.push(`Industries: ${selectedIndustries.join(', ')}`)
    if (selectedSizes.length) parts.push(`Company size: ${selectedSizes.join(', ')}`)
    if (selectedRegions.length) parts.push(`Regions: ${selectedRegions.join(', ')}`)
    return parts.filter(Boolean).join('\n')
  }, [icp, selectedRoles, selectedIndustries, selectedSizes, selectedRegions])

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }

    const { data, error: readError } = await supabase
      .from('abc_profiles')
      .select(PROFILE_SAFE_COLUMNS)
      .eq('id', user.id)
      .maybeSingle()

    /*
      A failed read says nothing about the account. Shown as an empty form it
      would invite somebody with a finished card to publish a second one over
      it, so it is shown as what it is.
    */
    if (readError) {
      console.error('[onboarding] profile could not be read:', readError.code || 'unknown')
      setUnread(true)
      setLoading(false)
      return
    }

    if (data) {
      const profile = stripProfileSecrets(normalizeAbcProfile(data as Partial<ABCProfile>, user.email))
      if (profile.onboarding_completed) {
        setIsEditing(true)
      }
      setName(profile.full_name || '')
      setCompany(profile.company || '')
      setRole(profile.role || '')
      setProduct(profile.product_description || '')
      setIcp(profile.icp || '')
      setCardPhotoUrl(profile.card_photo_url || profile.avatar_url || '')
      setCardLinkedin(profile.linkedin_url || '')
      setCardSlug(
        profile.card_slug ||
          slugifyName(profile.full_name || '') ||
          profile.user_name ||
          ''
      )
      /*
        An address already reserved stays reserved. Someone returning
        mid-flow, or coming back to edit, keeps the link they have handed out
        — onboarding never mints a second one over the top of it.
      */
      if (profile.card_slug && profile.card_published) {
        setPublishedSlug(profile.card_slug)
      }
      setTone(profile.communication_style === 'casual' ? TONES[1] : TONES[0])
      const saved = MESSAGE_LANGUAGES.find((known) => known === profile.outreach_language)
      setLanguage(saved ?? 'EN')
      setMessageLength(savedLength(profile.message_length))
      setGoal(savedGoal(profile.message_goal || profile.goals))
    }
    setLoading(false)
  }, [router, supabase])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const stepParam = new URLSearchParams(window.location.search).get('step')
    if (!stepParam) return
    const parsed = parseInt(stepParam, 10)
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 7) {
      setStep(parsed as Step)
      if (parsed >= 1) setIsEditing(true)
    }
  }, [])

  const goTo = useCallback((next: Step) => {
    setDirection(next >= step ? 1 : -1)
    setProblems({})
    setStep(next)
  }, [step])

  const goNext = useCallback(() => {
    setDirection(1)
    setProblems({})
    setStep((s) => Math.min(7, s + 1) as Step)
  }, [])

  const goBack = useCallback(() => {
    setDirection(-1)
    setProblems({})
    setStep((s) => Math.max(0, s - 1) as Step)
  }, [])

  // A new step is announced and read from its heading. The one the page opened with is simply there.
  const heading = useRef<HTMLHeadingElement>(null)
  const seen = useRef<Step | null>(null)
  useEffect(() => {
    if (loading) return
    if (seen.current !== null && seen.current !== step) {
      heading.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    seen.current = step
  }, [step, loading])

  const fill = (field: string, set: (value: string) => void) => (value: string) => {
    set(value)
    setProblems(({ [field]: _, ...rest }) => rest)
  }

  const toggleChip = (
    value: string,
    selected: string[],
    setter: (v: string[]) => void
  ) => {
    setter(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
  }

  const canContinueIdentity = Boolean(name.trim() && company.trim() && role.trim())
  const effectiveSlug = normalizeCardSlug(cardSlug || slugifyName(name))
  const canPublishCard = canContinueIdentity && isValidCardSlug(effectiveSlug)
  const canContinueProduct = product.trim().length >= 10
  const canContinueIcp = icp.trim().length >= 10 || combinedIcp.length >= 10

  const SAVE_PROFILE_ERROR = 'Something went wrong saving your profile, please try again'

  /**
   * Publish the card. This is what finishes onboarding.
   *
   * One request: the server validates the address, writes the card and marks
   * onboarding complete in the same statement. Nothing here can leave an
   * account "done" without a live card, because nothing here decides that.
   */
  async function handlePublishCard() {
    setCardError(null)
    if (!canPublishCard) {
      // The names are a step back; the address is right here.
      if (!canContinueIdentity) return goTo(1)
      setProblems({ slug: both(BAD_ADDRESS) })
      document.getElementById('slug')?.focus()
      return
    }
    setCardSaving(true)
    try {
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: 'card',
          name: name.trim(),
          company: company.trim(),
          role: role.trim(),
          cardSlug: effectiveSlug,
          cardPhotoUrl: cardPhotoUrl || undefined,
          linkedin: cardLinkedin.trim() || undefined,
        }),
      })

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean
        error?: string
        cardSlug?: string
      }

      if (!res.ok || !json.success) {
        // The server's message here is written for a person; one about the
        // address belongs to the address.
        const answer = json.error || 'Could not publish your card. Try again.'
        if (/card address/i.test(answer)) {
          setProblems({ slug: both(answer) })
          document.getElementById('slug')?.focus()
        } else setCardError(answer)
        return
      }

      setPublishedSlug(json.cardSlug || effectiveSlug)
      setCardSlug(json.cardSlug || effectiveSlug)
      goTo(3)
    } catch (err) {
      console.error('[onboarding] publish card failed')
      setCardError('Could not publish your card. Try again.')
    } finally {
      setCardSaving(false)
    }
  }

  /** The optional half: how ABC should write follow-ups. Never gates the card. */
  async function handleSavePersonalization() {
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: 'personalization',
          name: name.trim(),
          company: company.trim(),
          role: role.trim(),
          product: product.trim(),
          icp: combinedIcp,
          style: tone,
          language,
          goal,
          messageLength,
        }),
      })

      const json = (await res.json().catch(() => ({}))) as { success?: boolean }

      if (!res.ok || !json.success) {
        setError(SAVE_PROFILE_ERROR)
        return
      }

      router.push('/scan')
    } catch (err) {
      console.error('[onboarding] personalization save failed')
      setError(SAVE_PROFILE_ERROR)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCardPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    // Emptied, or choosing the same picture again after a failure would do nothing.
    e.target.value = ''
    if (!file) return
    setPhotoUploading(true)
    setCardError(null)
    try {
      const result = await uploadCardMedia('photo', file)
      if ('error' in result) {
        setCardError(result.error)
        return
      }
      setCardPhotoUrl(result.url)
    } catch (err) {
      console.error('[onboarding] photo upload failed')
      setCardError('The upload did not complete. Try again.')
    } finally {
      setPhotoUploading(false)
    }
  }

  /** The sentence for the button that has just been pressed, or the next step. */
  function submitStep(event: React.FormEvent) {
    event.preventDefault()
    if (step === 1) {
      const found = checkForm(IDENTITY)
      setProblems(found)
      if (canContinueIdentity) goNext()
    } else if (step === 2) void handlePublishCard()
    else if (step === 4 || step === 5) {
      if (step === 4 ? canContinueProduct : canContinueIcp) return goNext()
      setProblems({ words: TOO_LITTLE })
      document.getElementById('words')?.focus()
    } else if (step === 6) goNext()
    else if (step === 7) void handleSavePersonalization()
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch {
      // Not allowed to: the address is on the screen and can be selected.
      window.getSelection()?.selectAllChildren(document.getElementById('card-link') as HTMLElement)
    }
  }

  if (loading) {
    return (
      <main className="stage" aria-busy="true">
        <p className="sr" role="status"><T en="Loading…" de="Wird geladen …" /></p>
        <div className="about">
          <div className="scene" data-always=""><GateCard plain /></div>
        </div>
      </main>
    )
  }

  if (unread) {
    return (
      <main className="stage">
        <div className="about">
          <h1><T en={<>One <br /><em>moment.</em></>} de={<>Einen <br /><em>Moment.</em></>} /></h1>
        </div>
        <div className="desk">
          <Notice tone="error">
            <T
              en="Your profile could not be loaded. Nothing about your account has changed."
              de="Dein Profil konnte nicht geladen werden. An deinem Konto hat sich nichts geändert."
            />
          </Notice>
          <Go
            type="button"
            onClick={() => {
              setLoading(true)
              setUnread(false)
              void load()
            }}
          >
            <T en="Try again" de="Noch einmal versuchen" />
          </Go>
          <p className="other"><Link href="/home"><T en="Go to ABC" de="Zu ABC" /></Link></p>
        </div>
      </main>
    )
  }

  const publicUrl = publishedSlug ? `${CARD_PUBLIC_BASE}/${publishedSlug}` : null
  const editingStart = step === 0 && isEditing
  const text = editingStart ? EDIT_TEXT : TEXTS[step]
  const line = [role.trim(), company.trim()].filter(Boolean).join(', ')

  return (
    <main
      className="stage"
      data-step={step}
      onTouchStart={(e) => {
        swipeStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      }}
      onTouchEnd={(e) => {
        if (!swipeStart.current) return
        const dx = e.changedTouches[0].clientX - swipeStart.current.x
        const dy = Math.abs(e.changedTouches[0].clientY - swipeStart.current.y)
        swipeStart.current = null
        if (dy > 60) return

        if (dx < -60) {
          /*
            Swiping forward is a shortcut past a step, never past a decision.
            Publishing, and the screen that confirms it, are choices with a
            button each — so neither can be skipped by a gesture.
          */
          if (step === 1 && canContinueIdentity) goNext()
          if (step === 4 && canContinueProduct) goNext()
          if (step === 5 && canContinueIcp) goNext()
          if (step === 6) goNext()
        } else if (dx > 60 && step !== 0 && step !== 3) {
          goBack()
        }
      }}
    >
      <GateTitle en="Your card — ABC Card" de="Deine Karte — ABC Card" />
      <div className="about">
        <div className="scene" data-always={step <= 3 ? '' : undefined} data-over={step === 3 && publicUrl ? '' : undefined}>
          <GateCard
            name={name}
            line={line}
            photo={cardPhotoUrl || undefined}
            back={
              step === 3 && publicUrl ? (
                <>
                  {/* The server draws every QR code (components/card/CardQrImage). */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="qr" src={cardQrSrc(publishedSlug, 512)} width={512} height={512} alt={`${lang === 'de' ? 'QR-Code zu' : 'QR code to'} ${publicUrl}`} />
                  <span className="who"><b data-long={nameSize(name)}>{name}</b><span>{line}</span></span>
                </>
              ) : undefined
            }
          />
        </div>
        <h1 ref={heading} tabIndex={-1} key={`${step}`} data-way={direction > 0 ? 'on' : 'back'}><T {...(editingStart ? EDIT_TITLE : TITLES[step])} /></h1>
        {text ? <p><T {...text} /></p> : null}
      </div>

      <div className="desk">
        {progress ? (
          <div className="progress">
            <p><T en={`Step ${progress.index} of ${progress.total}`} de={`Schritt ${progress.index} von ${progress.total}`} /></p>
            <div aria-hidden="true">
              {Array.from({ length: progress.total }, (_, i) => <i key={i} data-on={i < progress.index ? '' : undefined} />)}
            </div>
          </div>
        ) : null}

        {/* `post`: a form sent before the page is ready never puts anything into the address. */}
        <form key={step} className="step" data-way={direction > 0 ? 'on' : 'back'} method="post" noValidate onSubmit={submitStep}>
          {step === 0 ? (
            <>
              {isEditing ? null : (
                <ol className="plan">
                  <li><b><T en="Who you are" de="Wer du bist" /></b><T en="Name, company, role" de="Name, Firma, Position" /></li>
                  <li><b><T en="Your address" de="Deine Adresse" /></b><T en="A photo, if you like, and the link" de="Ein Foto, wenn du magst, und der Link" /></li>
                </ol>
              )}
              <Go type="button" onClick={() => goTo(isEditing ? 4 : 1)}>
                {isEditing ? <T en="Update my answers" de="Antworten anpassen" /> : <T en="Let’s go" de="Los geht’s" />}
              </Go>
              {isEditing ? <Link href="/home" className="second"><T en="Go to ABC" de="Zu ABC" /></Link> : null}
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Field id="name" label={{ en: 'Your name', de: 'Dein Name' }} autoComplete="name" autoCapitalize="words" required value={name} problem={problems.name} onValue={fill('name', setName)} />
              <Field id="company" label={{ en: 'Company', de: 'Firma' }} autoComplete="organization" required value={company} problem={problems.company} onValue={fill('company', setCompany)} />
              <Field id="role" label={{ en: 'Role', de: 'Position' }} autoComplete="organization-title" required value={role} problem={problems.role} onValue={fill('role', setRole)} />
              <Go><T en="Continue" de="Weiter" /></Go>
              <Back onBack={goBack} />
            </>
          ) : null}

          {step === 2 ? (
            <>
              <div className="photo">
                <label className="second" data-busy={photoUploading ? '' : undefined}>
                  <IconPhoto size={20} stroke={1.9} aria-hidden="true" />
                  {photoUploading ? <T en="Uploading…" de="Wird hochgeladen …" /> : cardPhotoUrl ? <T en="Change photo" de="Foto ändern" /> : <T en="Add a photo" de="Foto hinzufügen" />}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr" disabled={photoUploading} onChange={(e) => void handleCardPhoto(e)} />
                </label>
                {cardPhotoUrl && !photoUploading ? (
                  <button type="button" className="second" onClick={() => setCardPhotoUrl('')}><T en="Remove" de="Entfernen" /></button>
                ) : null}
              </div>
              <Field id="linkedin" label={{ en: 'LinkedIn (optional)', de: 'LinkedIn (freiwillig)' }} hint={{ en: 'Your profile link or username', de: 'Link zum Profil oder Benutzername' }} autoCapitalize="none" spellCheck={false} value={cardLinkedin} onValue={setCardLinkedin} />
              <Field
                id="slug"
                label={{ en: 'Address of your card', de: 'Adresse deiner Karte' }}
                before="abccard.io/d/"
                placeholder={slugifyName(name) || 'your-name'}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                required
                value={cardSlug}
                problem={problems.slug}
                hint={{ en: 'This is the link you share. Keep it once it is printed.', de: 'Diesen Link teilst du. Ändere ihn nicht mehr, wenn er gedruckt ist.' }}
                onValue={fill('slug', (value) => setCardSlug(normalizeCardSlug(value)))}
              />
              {cardError ? <Notice tone="error">{say(cardError, lang)}</Notice> : null}
              <Go busy={cardSaving} disabled={photoUploading} working={<T en="Publishing…" de="Wird veröffentlicht …" />}><T en="Publish my card" de="Karte veröffentlichen" /></Go>
              <Back onBack={goBack} disabled={cardSaving} />
            </>
          ) : null}

          {step === 3 ? (
            <>
              {publicUrl ? (
                <div className="link">
                  <p id="card-link">{publicUrl.replace(/^https:\/\/(www\.)?/, '')}</p>
                  <button type="button" onClick={() => void copyLink(publicUrl)}>
                    {copied ? <IconCheck size={20} stroke={2.4} aria-hidden="true" /> : <IconCopy size={20} stroke={1.9} aria-hidden="true" />}
                    <span role="status">{copied ? <T en="Copied" de="Kopiert" /> : <T en="Copy" de="Kopieren" />}</span>
                  </button>
                </div>
              ) : null}
              {/*
                Sharing, Wallet and the public preview live on My Card. Sending
                people there beats growing a second one here.
              */}
              <Go type="button" onClick={() => router.push('/my-card')}><T en="Show my card and QR" de="Karte und QR zeigen" /></Go>
              <button type="button" className="second" onClick={() => router.push('/scan')}>
                <IconScan size={20} stroke={1.9} aria-hidden="true" /> <T en="Scan my first contact" de="Ersten Kontakt scannen" />
              </button>
              <button
                type="button"
                className="later"
                onClick={() => {
                  // Somebody reading German starts from German messages. The next steps show it, and it can be changed there.
                  if (lang === 'de' && !isEditing && language === 'EN') setLanguage('DE')
                  goTo(4)
                }}
              >
                <IconSparkles size={22} stroke={1.7} aria-hidden="true" />
                <span>
                  <b><T en="Make follow-ups sound like you" de="Nachrichten, die nach dir klingen" /></b>
                  <T en="Four short questions, now or any time later." de="Vier kurze Fragen, jetzt oder irgendwann später." />
                </span>
              </button>
            </>
          ) : null}

          {step === 4 ? (
            <>
              <Words
                label={{ en: 'What you sell', de: 'Was du verkaufst' }}
                example={lang === 'de' ? 'z. B. Wir bauen Messestände für Mittelständler und übernehmen den Aufbau.' : 'e.g. We build trade show stands for mid-sized companies and set them up.'}
                value={product}
                problem={problems.words}
                onValue={fill('words', setProduct)}
              />
              <Go><T en="Continue" de="Weiter" /></Go>
              <Back onBack={goBack} />
            </>
          ) : null}

          {step === 5 ? (
            <>
              <Words
                label={{ en: 'Your ideal customer', de: 'Deine idealen Kunden' }}
                example={lang === 'de' ? 'z. B. Marketingleitungen, die zwei- bis dreimal im Jahr ausstellen.' : 'e.g. Heads of marketing who exhibit two or three times a year.'}
                value={icp}
                problem={problems.words}
                onValue={fill('words', setIcp)}
              />
              <Chips label={{ en: 'Role', de: 'Position' }} options={ROLES} selected={selectedRoles} onToggle={(v) => toggleChip(v, selectedRoles, setSelectedRoles)} />
              <Chips label={{ en: 'Industry', de: 'Branche' }} options={INDUSTRIES} selected={selectedIndustries} onToggle={(v) => toggleChip(v, selectedIndustries, setSelectedIndustries)} />
              <Chips label={{ en: 'Company size', de: 'Firmengröße' }} options={SIZES} selected={selectedSizes} onToggle={(v) => toggleChip(v, selectedSizes, setSelectedSizes)} />
              <Chips label={{ en: 'Region', de: 'Region' }} options={REGIONS} selected={selectedRegions} onToggle={(v) => toggleChip(v, selectedRegions, setSelectedRegions)} />
              <Go><T en="Continue" de="Weiter" /></Go>
              <Back onBack={goBack} />
            </>
          ) : null}

          {step === 6 ? (
            <>
              <Choice label={{ en: 'Tone', de: 'Ton' }} options={labelled(TONES, TONE_LABELS)} value={tone} onValue={setTone} />
              <Choice label={{ en: 'Language of your messages', de: 'Sprache deiner Nachrichten' }} options={labelled(MESSAGE_LANGUAGES, LANGUAGE_LABELS)} value={language} onValue={setLanguage} />
              <Sample lines={draftSample(tone, language, messageLength, goal)} lang={SPOKEN[language]} />
              <Go><T en="Continue" de="Weiter" /></Go>
              <Back onBack={goBack} />
            </>
          ) : null}

          {step === 7 ? (
            <>
              <Choice label={{ en: 'Length', de: 'Länge' }} options={labelled(LENGTHS, LENGTH_LABELS)} value={messageLength} onValue={setMessageLength} />
              <Choice label={{ en: 'What a message should lead to', de: 'Wohin eine Nachricht führen soll' }} options={labelled(GOALS, GOAL_LABELS)} value={goal} onValue={setGoal} />
              <Sample lines={draftSample(tone, language, messageLength, goal)} lang={SPOKEN[language]} />
              {error ? <Notice tone="error">{say(error, lang)}</Notice> : null}
              <Go busy={submitting} working={<T en="Saving…" de="Wird gespeichert …" />}>
                {isEditing ? <T en="Save changes" de="Änderungen speichern" /> : <T en="Save and scan a contact" de="Speichern und scannen" />}
              </Go>
              <Back onBack={goBack} disabled={submitting} />
            </>
          ) : null}
        </form>
      </div>
    </main>
  )
}

function Back({ onBack, disabled }: { onBack: () => void; disabled?: boolean }) {
  return <button type="button" className="undo" onClick={onBack} disabled={disabled}><T en="Back" de="Zurück" /></button>
}

function Words({ label, example, value, problem, onValue }: { label: Said; example: string; value: string; problem?: Said; onValue: (value: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="words"><T {...label} /></label>
      <textarea id="words" rows={4} value={value} placeholder={example} aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'words-problem' : undefined} onChange={(event) => onValue(event.target.value)} />
      {problem ? <p id="words-problem" className="problem"><T {...problem} /></p> : null}
    </div>
  )
}

/** What the choices above do to a message. Written by hand, about nobody. */
function Sample({ lines, lang }: { lines: string[]; lang: string }) {
  return (
    <figure className="draft">
      <figcaption>
        <b><T en="Example" de="Beispiel" /></b>
        <T en="Your own drafts come from your own notes." de="Deine Vorschläge entstehen aus deinen eigenen Notizen." />
      </figcaption>
      <p lang={lang} aria-live="polite">{lines.map((part) => <span key={part}>{part} </span>)}</p>
    </figure>
  )
}
