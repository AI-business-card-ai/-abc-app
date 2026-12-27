'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent } from 'react'
import Link from 'next/link'
import {
  IconAddressBook,
  IconAlertTriangle,
  IconArrowBackUp,
  IconBrandLinkedin,
  IconCalendarEvent,
  IconCheck,
  IconChevronLeft,
  IconCopy,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconLink,
  IconPalette,
  IconPencil,
  IconPhoto,
  IconPhotoPlus,
  IconQrcode,
  IconTarget,
  IconUser,
  IconWorld,
} from '@tabler/icons-react'
import CardQrModal from '@/components/card/CardQrModal'
import AppearanceSection from '@/components/card/editor/AppearanceSection'
import EditorLoading from '@/components/card/editor/EditorLoading'
import CardPreview from '@/components/card/editor/CardPreview'
import ContactSection from '@/components/card/editor/ContactSection'
import EventsSection from '@/components/card/editor/EventsSection'
import type { Settle } from '@/components/card/editor/HeroCanvas'
import IdentitySection from '@/components/card/editor/IdentitySection'
import LinksSection from '@/components/card/editor/LinksSection'
import MediaSection from '@/components/card/editor/MediaSection'
import PublishSection, { type SlugStatus } from '@/components/card/editor/PublishSection'
import ShowcaseSection from '@/components/card/editor/ShowcaseSection'
import SocialSection from '@/components/card/editor/SocialSection'
import { Chip, Section } from '@/components/card/editor/EditorPrimitives'
import Button from '@/components/ui/abc/Button'
import Field from '@/components/ui/abc/Field'
import LeaveGuard from '@/components/ui/abc/LeaveGuard'
import SaveBar, { type SaveStatus } from '@/components/ui/abc/SaveBar'
import {
  PARTS,
  changedParts,
  phoneProblem,
  picturesOf,
  showsEvent,
  summaryOf,
  unusedPictures,
  type CardDraft,
  type PartId,
  type Patch,
  type Problem,
} from '@/lib/card/editor-draft'
import { formToProfileRow, profileToForm } from '@/lib/card/editor-form'
import { removeCardMedia } from '@/lib/card/media'
import { mapProfileToCardData } from '@/lib/card/public-data'
import { CardSaveError, isMissing, saveCard, type Stored } from '@/lib/card/save-card'
import { normalizeShowcaseRow, sortShowcaseItems, type ShowcaseItem } from '@/lib/card/showcase'
import { isValidCardSlug, normalizeCardSlug } from '@/lib/card/slug'
import {
  CARD_PUBLIC_BASE,
  LOOKING_FOR_SUGGESTIONS,
  canPersistHero,
  isPendingCutoutUrl,
  normalizeCardEventRow,
  type CardLink,
} from '@/lib/card/types'
import { useNativeBackHandler } from '@/lib/native/back-handlers'
import { PROFILE_SAFE_COLUMNS } from '@/lib/profile-defaults'
import { createClientComponent } from '@/lib/supabase'
import { useDraft } from '@/lib/ui/useDraft'

type Loaded = { userId: string; card: CardDraft; stored: Stored }

/** Loads the card, then hands it to the editor whole: nothing below has to ask whether it is there yet. */
export default function CardEditorShell() {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const supabase = createClientComponent()
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (cancelled) return
        if (!user) return setLoadError('You are signed out. Sign in and try again.')

        const [profileRes, linkRes, eventRes, showcaseRes] = await Promise.all([
          supabase.from('abc_profiles').select(PROFILE_SAFE_COLUMNS).eq('id', user.id).maybeSingle(),
          supabase.from('card_links').select('*').eq('user_id', user.id).order('sort_order', { ascending: true }),
          supabase.from('card_events').select('*').eq('user_id', user.id).order('date_from', { ascending: true }),
          supabase.from('card_showcase_items').select('*').eq('user_id', user.id).order('sort_order', { ascending: true }),
        ])
        if (cancelled) return

        /*
          Links, events and pictures came with later migrations: a database
          without one still opens the editor. Any other failure stops here,
          because a list that did not load looks exactly like an empty one.
        */
        if (profileRes.error) throw profileRes.error
        for (const { error } of [linkRes, eventRes, showcaseRes]) {
          if (error && !isMissing(error)) throw error
        }

        setLoaded({
          userId: user.id,
          card: {
            form: profileToForm((profileRes.data || {}) as Record<string, unknown>),
            links: (linkRes.data || []) as CardLink[],
            events: (eventRes.data || []).map((row) => normalizeCardEventRow(row as Record<string, unknown>)),
            showcase: sortShowcaseItems((showcaseRes.data || []).map((row) => normalizeShowcaseRow(row as Record<string, unknown>))),
          },
          stored: { framing: true, hero: true, showcase: !showcaseRes.error },
        })
      } catch (err) {
        console.error('[card-editor] load failed:', err)
        if (!cancelled) setLoadError('Check your connection and try again. Nothing on your card has changed.')
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  if (loadError) {
    return (
      <div className="wk ed">
        <div className="wk-panel wk-pad ed-failed">
          <IconAlertTriangle size={26} stroke={1.8} aria-hidden="true" />
          <h1>Your card did not load</h1>
          <p className="wk-lede">{loadError}</p>
          <div className="wk-actions">
            <Button onClick={() => window.location.reload()} size="lg">
              Try again
            </Button>
          </div>
        </div>
      </div>
    )
  }
  if (!loaded) return <EditorLoading />
  return <Editor {...loaded} />
}

function Editor({ userId, card: first, stored: firstStored }: Loaded) {
  const [draft, setDraft] = useState<CardDraft>(first)
  const [saved, setSaved] = useState<CardDraft>(first)
  const [stored, setStored] = useState<Stored>(firstStored)
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const { form, links, events, showcase } = draft

  const changed = useMemo(() => changedParts(saved, draft), [saved, draft])
  const dirty = changed.size > 0

  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle')
  const [slugMessage, setSlugMessage] = useState<string | null>(null)
  const [open, setOpen] = useState<Partial<Record<PartId, boolean>>>({ identity: true })
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [shows, setShows] = useState<{ part: string | null; turn: number }>({ part: null, turn: 0 })
  const [qrOpen, setQrOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const today = new Date().toISOString().slice(0, 10)
  const saving = useRef(false)

  /* ── Changing ── */
  const change = useCallback((next: (now: CardDraft) => CardDraft) => {
    setDraft(next)
    setStatus('idle')
  }, [])
  const patch = useCallback(
    (next: Patch) => change((now) => ({ ...now, form: { ...now.form, ...(typeof next === 'function' ? next(now.form) : next) } })),
    [change]
  )
  // The hero's canvas rewrites older numbers without moving anything. That is
  // nobody's change, so it goes into what is saved as well.
  const settle = useCallback<Settle>((layer, before, after) => {
    const write = (c: CardDraft): CardDraft =>
      JSON.stringify(c.form.card_media_transforms[layer]) === JSON.stringify(before)
        ? { ...c, form: { ...c.form, card_media_transforms: { ...c.form.card_media_transforms, [layer]: after } } }
        : c
    setDraft(write)
    setSaved(write)
  }, [])

  // Every picture this card has pointed at here. See unusedPictures.
  const seen = useRef(new Set<string>())
  useEffect(() => {
    for (const url of picturesOf(draft)) seen.current.add(url)
  }, [draft])

  const { back, drop } = useDraft(`card:${userId}`, draft, dirty, (was) => {
    setDraft(was)
    setOpen((o) => ({ ...o, ...Object.fromEntries([...changedParts(first, was)].map((part) => [part, true])) }))
  })

  /* ── Slug availability ── */
  const savedSlug = normalizeCardSlug(saved.form.card_slug)
  useEffect(() => {
    const slug = normalizeCardSlug(form.card_slug)
    // The card's own address is its own; there is nothing to ask about.
    if (!slug || slug === savedSlug) {
      setSlugStatus('idle')
      setSlugMessage(null)
      return
    }
    if (!isValidCardSlug(slug)) {
      setSlugStatus('bad')
      setSlugMessage('Use 3 to 40 letters, numbers and dashes.')
      return
    }

    setSlugStatus('checking')
    const gone = new AbortController()
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/card/slug-check?slug=${encodeURIComponent(slug)}`, { signal: gone.signal })
          const json = (await res.json().catch(() => ({}))) as { available?: boolean }
          if (gone.signal.aborted) return
          /*
            A check that failed says nothing about the address. Unknown leaves
            the button free, and the unique index still refuses a real clash
            when the card is saved.
          */
          if (!res.ok) {
            setSlugStatus('idle')
            setSlugMessage(null)
          } else if (json.available === false) {
            setSlugStatus('bad')
            setSlugMessage('This address belongs to somebody else.')
          } else {
            setSlugStatus('ok')
            setSlugMessage(null)
          }
        } catch (err) {
          if (gone.signal.aborted) return
          console.error('[card-editor] slug check failed:', err)
          setSlugStatus('idle')
          setSlugMessage(null)
        }
      })()
    }, 450)

    return () => {
      window.clearTimeout(timer)
      gone.abort()
    }
  }, [form.card_slug, savedSlug])

  /* ── Going to a part ── */
  const goal = useRef<{ part: PartId; field?: string } | null>(null)
  const goTo = useCallback((part: PartId, field?: string) => {
    goal.current = { part, field }
    setView('edit')
    setOpen((o) => ({ ...o, [part]: true }))
    setShows((s) => ({ part, turn: s.turn + 1 }))
  }, [])
  useEffect(() => {
    const to = goal.current
    if (!to) return
    goal.current = null
    const part = document.querySelector<HTMLElement>(`[data-section="${to.part}"]`)
    const field = to.field ? document.getElementById(to.field) : null
    if (field) field.focus()
    else part?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    ;(field ?? part)?.scrollIntoView({ block: 'start' })
  }, [open, shows.turn])

  // A link can name a part (/settings/card#contact), also while the editor is open.
  useEffect(() => {
    const look = () => {
      const part = window.location.hash.slice(1) as PartId
      if (PARTS.includes(part)) goTo(part)
    }
    look()
    window.addEventListener('hashchange', look)
    return () => window.removeEventListener('hashchange', look)
  }, [goTo])

  /* ── Save ── */
  const save = useCallback(async (): Promise<boolean> => {
    if (saving.current) return false
    const stop = (problem: Problem) => {
      setStatus('error')
      setError(problem.text)
      goTo(problem.part, problem.field)
      return false
    }

    const phone = phoneProblem(form)
    if (phone) return stop(phone)
    if (form.card_published && !isValidCardSlug(normalizeCardSlug(form.card_slug))) {
      return stop({ part: 'publish', field: 'card-slug', text: 'Your card needs an address before others can see it.' })
    }
    if (form.card_published && slugStatus === 'bad') {
      return stop({ part: 'publish', field: 'card-slug', text: 'This card address is not free. Choose another one.' })
    }
    /*
      Hero without somebody in it would put the owner's name on a card with a
      hole. The save waits and says why; what was set stays as it was set.
    */
    const { portrait } = form.card_media_transforms
    if (!canPersistHero(portrait)) {
      return stop({
        part: 'media',
        text: isPendingCutoutUrl(portrait.cutoutUrl)
          ? 'Your new portrait is not kept yet. Choose “Keep it”, then save.'
          : 'Hero needs a picture of you without its background. Make one, or choose Classic.',
      })
    }

    saving.current = true
    setStatus('saving')
    setError(null)
    const sent = draft
    try {
      const { saved: next, stored: kept } = await saveCard(createClientComponent(), userId, sent, saved)
      setSaved(next)
      setStored(kept)
      // What was typed while the save was on its way stays, and stays unsaved.
      setDraft((now) => (now === sent ? next : now))
      setStatus('saved')
      window.setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), 2500)

      // Only now may the pictures the card let go of be deleted, and only when
      // every part that could still point at one was really stored.
      if (kept.hero && kept.showcase) {
        const unused = unusedPictures(seen.current, next)
        for (const url of unused) {
          seen.current.delete(url)
          void removeCardMedia(url)
        }
      }
      return true
    } catch (err) {
      console.error('[card-editor] save failed:', err)
      const { wrote, taken } = err instanceof CardSaveError ? err : { wrote: false, taken: false }
      if (taken) {
        setSlugStatus('bad')
        setSlugMessage('This address belongs to somebody else.')
        return stop({ part: 'publish', field: 'card-slug', text: 'Somebody has taken this card address. Choose another one.' })
      }
      setStatus('error')
      setError(wrote ? 'Only a part of your card was saved. Try again.' : 'Nothing was saved. Check your connection and try again.')
      return false
    } finally {
      saving.current = false
    }
  }, [draft, form, goTo, saved, slugStatus, userId])

  /* ── The card ── */
  const previewCard = useMemo(
    () => mapProfileToCardData(formToProfileRow(form, userId), links, events.filter((e) => showsEvent(e, today)), showcase),
    [events, form, links, showcase, today, userId]
  )
  const point = useCallback((part: string) => setShows((s) => ({ part, turn: s.turn + 1 })), [])
  const follow = (e: FocusEvent) => {
    const part = (e.target as HTMLElement).closest<HTMLElement>('[data-shows]')?.dataset.shows
    if (part && part !== shows.part) point(part)
  }

  // The phone shows one of the two. Coming back lands where the work was.
  const place = useRef(0)
  function swap() {
    if (view === 'edit') place.current = window.scrollY
    setView(view === 'edit' ? 'preview' : 'edit')
  }
  const wasView = useRef(view)
  useLayoutEffect(() => {
    if (wasView.current === view) return
    wasView.current = view
    // At once: the page scrolls smoothly by itself, and this is a switch.
    if (!goal.current) window.scrollTo({ top: view === 'preview' ? 0 : place.current, behavior: 'instant' })
  }, [view])
  useNativeBackHandler(view === 'preview', () => setView('edit'))

  // With the keyboard up there is no room for both, and the text is in the field.
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const seenPart = window.visualViewport
    if (!seenPart) return
    const look = () => setTyping(window.innerHeight - seenPart.height * seenPart.scale > 160)
    seenPart.addEventListener('resize', look)
    return () => seenPart.removeEventListener('resize', look)
  }, [])

  /* ── The address ── */
  const slug = normalizeCardSlug(form.card_slug)
  const publicUrl = slug ? `${CARD_PUBLIC_BASE}/${slug}` : ''
  const address = publicUrl.replace(/^https?:\/\/(www\.)?/, '')
  // What others can open is what is saved, not what is being typed.
  const live = saved.form.card_published && Boolean(savedSlug)
  const liveUrl = `${CARD_PUBLIC_BASE}/${savedSlug}`

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(liveUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('[card-editor] copy failed:', err)
    }
  }

  const row = (id: PartId) => ({
    open: Boolean(open[id]),
    changed: changed.has(id),
    value: summaryOf(id, draft, address, today),
    onToggle: () => {
      setOpen((o) => ({ ...o, [id]: !o[id] }))
      if (!open[id]) point(id)
    },
  })
  const setList = <K extends 'links' | 'events' | 'showcase'>(key: K) => (next: (now: CardDraft[K]) => CardDraft[K]) =>
    change((now) => ({ ...now, [key]: next(now[key]) }))

  return (
    <div className="wk ed" data-view={view} data-typing={typing || undefined}>
      <div className="ed-desk">
        <div className="wk-band ed-band">
          <Link href="/settings" className="wk-back abc-focus-ring">
            <IconChevronLeft size={20} stroke={2} aria-hidden="true" />
            Settings
          </Link>
          <h1>Edit my card</h1>
          <p className="wk-lede ed-live">
            {live ? <IconEye size={18} stroke={1.9} aria-hidden="true" /> : <IconEyeOff size={18} stroke={1.9} aria-hidden="true" />}
            <span>{live ? `Live at ${liveUrl.replace(/^https?:\/\/(www\.)?/, '')}` : 'Draft. Only you can see it.'}</span>
          </p>
          <div className="wk-actions">
            {live ? (
              <>
                <button type="button" onClick={() => void copyLink()} className="wk-button abc-focus-ring">
                  {copied ? <IconCheck size={18} stroke={2.4} aria-hidden="true" className="m-pop" /> : <IconCopy size={18} stroke={1.8} aria-hidden="true" />}
                  <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
                </button>
                <button type="button" onClick={() => setQrOpen(true)} className="wk-button abc-focus-ring">
                  <IconQrcode size={18} stroke={1.8} aria-hidden="true" />
                  QR code
                </button>
                <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="wk-button abc-focus-ring">
                  <IconExternalLink size={18} stroke={1.8} aria-hidden="true" />
                  Open
                </a>
              </>
            ) : (
              <button type="button" onClick={() => goTo('publish')} className="wk-button abc-focus-ring">
                <IconWorld size={18} stroke={1.8} aria-hidden="true" />
                Show it to others
              </button>
            )}
          </div>
        </div>

        <aside className="ed-stage" aria-label="Preview">
          <CardPreview card={previewCard} shows={shows.part} turn={shows.turn} onPart={(part) => goTo(part as PartId)} />
        </aside>

        <div className="ed-form" onFocusCapture={follow}>
          {back ? (
            <p className="wk-note ed-back" data-tone="lime" role="status">
              <IconArrowBackUp size={19} stroke={1.9} aria-hidden="true" />
              <span>Your changes from before are back. They are not saved yet.</span>
            </p>
          ) : null}

          <div className="wk-group">
            <h2 className="wk-h2">About you</h2>
            <div className="wk-panel">
              <Section id="identity" title="Name and company" icon={IconUser} {...row('identity')}>
                <IdentitySection form={form} patch={patch} />
              </Section>
              <Section id="contact" title="Contact" icon={IconAddressBook} {...row('contact')}>
                <ContactSection form={form} patch={patch} />
              </Section>
              <Section id="social" title="Social profiles" icon={IconBrandLinkedin} {...row('social')}>
                <SocialSection form={form} patch={patch} />
              </Section>
              <Section id="looking" title="Looking for" icon={IconTarget} {...row('looking')}>
                <Field
                  label="What you are looking for"
                  value={form.looking_for}
                  onChange={(looking_for) => patch({ looking_for })}
                  placeholder="Distributors in Germany, a technical co-founder"
                  maxLength={200}
                  rows={2}
                  hint={`People at a fair know at once whether they can help. ${form.looking_for.length} of 200 characters.`}
                />
                <div className="wk-chips">
                  {LOOKING_FOR_SUGGESTIONS.map((suggestion) => (
                    <Chip
                      key={suggestion}
                      ariaLabel={`Add ${suggestion}`}
                      onClick={() =>
                        patch((now) => {
                          const text = now.looking_for.trim()
                          if (text.toLowerCase().includes(suggestion.toLowerCase())) return {}
                          return { looking_for: (text ? `${text}, ${suggestion}` : suggestion).slice(0, 200) }
                        })
                      }
                    >
                      + {suggestion}
                    </Chip>
                  ))}
                </div>
              </Section>
            </div>
          </div>

          <div className="wk-group">
            <h2 className="wk-h2">How it looks</h2>
            <div className="wk-panel">
              <Section id="media" title="Photos and logo" icon={IconPhoto} {...row('media')}>
                <MediaSection form={form} previewCard={previewCard} onChange={patch} onSettle={settle} />
                {!stored.framing || !stored.hero ? <NotStored what="How your pictures are placed" /> : null}
              </Section>
              <Section id="appearance" title="Theme and colour" icon={IconPalette} {...row('appearance')}>
                <AppearanceSection form={form} patch={patch} />
              </Section>
            </div>
          </div>

          <div className="wk-group">
            <h2 className="wk-h2">What else it shows</h2>
            <div className="wk-panel">
              <Section id="showcase" title="Showcase" icon={IconPhotoPlus} {...row('showcase')}>
                <ShowcaseSection
                  enabled={form.showcase_enabled}
                  title={form.showcase_title}
                  items={showcase}
                  userId={userId}
                  onToggle={(showcase_enabled) => patch({ showcase_enabled })}
                  onTitle={(showcase_title) => patch({ showcase_title })}
                  onItems={setList('showcase') as (next: (now: ShowcaseItem[]) => ShowcaseItem[]) => void}
                />
                {!stored.showcase ? <NotStored what="The showcase" /> : null}
              </Section>
              <Section id="links" title="Links" icon={IconLink} {...row('links')}>
                <LinksSection links={links} onChange={setList('links')} />
              </Section>
              <Section id="events" title="Where to meet me" icon={IconCalendarEvent} {...row('events')}>
                <EventsSection events={events} today={today} onChange={setList('events')} />
              </Section>
            </div>
          </div>

          <div className="wk-group">
            <h2 className="wk-h2">Who can see it</h2>
            <div className="wk-panel">
              <Section id="publish" title="Address and visibility" icon={IconWorld} {...row('publish')}>
                <PublishSection form={form} savedSlug={savedSlug} patch={patch} slugStatus={slugStatus} slugMessage={slugMessage} />
              </Section>
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="wk-clear" />

        <SaveBar
          dirty={dirty}
          status={status}
          error={error}
          onSave={() => void save()}
          onDiscard={() => {
            setDraft(saved)
            setStatus('idle')
          }}
          lead={
            <button type="button" className="ed-swap abc-focus-ring" onClick={swap}>
              {view === 'edit' ? <IconEye size={19} stroke={1.9} aria-hidden="true" /> : <IconPencil size={19} stroke={1.9} aria-hidden="true" />}
              {view === 'edit' ? 'Preview' : 'Edit'}
            </button>
          }
        />
      </div>

      <LeaveGuard dirty={dirty} what="your card" onSave={save} onDrop={drop} />

      {live ? (
        <CardQrModal slug={savedSlug} open={qrOpen} onClose={() => setQrOpen(false)} name={saved.form.full_name} company={saved.form.company_name} />
      ) : null}
    </div>
  )
}

function NotStored({ what }: { what: string }) {
  return (
    <p className="wk-note" style={{ marginTop: 16 }}>
      <IconAlertTriangle size={18} stroke={1.9} aria-hidden="true" />
      <span>{what} could not be saved here. Everything else on your card was.</span>
    </p>
  )
}
