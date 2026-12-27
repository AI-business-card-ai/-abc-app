'use client'

import {
  IconBrandFacebook,
  IconBrandGithub,
  IconBrandInstagram,
  IconBrandLinkedin,
  IconBrandThreads,
  IconBrandTiktok,
  IconBrandX,
  IconBrandYoutube,
} from '@tabler/icons-react'
import type { TablerIcon } from '@tabler/icons-react'
import { Toggle } from '@/components/card/editor/EditorPrimitives'
import { SOCIAL_NAMES, type Patch } from '@/lib/card/editor-draft'
import { SOCIAL_FIELD_KEYS, type EditorForm } from '@/lib/card/editor-form'
import type { SocialNetwork } from '@/lib/card/types'

const NETWORKS: { key: SocialNetwork; Icon: TablerIcon; placeholder: string }[] = [
  { key: 'linkedin', Icon: IconBrandLinkedin, placeholder: 'your-name' },
  { key: 'instagram', Icon: IconBrandInstagram, placeholder: 'username' },
  { key: 'x', Icon: IconBrandX, placeholder: 'username' },
  { key: 'facebook', Icon: IconBrandFacebook, placeholder: 'username' },
  { key: 'youtube', Icon: IconBrandYoutube, placeholder: 'channel' },
  { key: 'tiktok', Icon: IconBrandTiktok, placeholder: 'username' },
  { key: 'github', Icon: IconBrandGithub, placeholder: 'username' },
  { key: 'threads', Icon: IconBrandThreads, placeholder: 'username' },
]

export default function SocialSection({ form, patch }: { form: EditorForm; patch: (patch: Patch) => void }) {
  return (
    <div>
      <p className="wk-hint" style={{ margin: '0 0 14px' }}>
        A username or a whole link. A profile you leave empty is not on your card.
      </p>
      <div className="ed-socials">
        {NETWORKS.map(({ key, Icon, placeholder }) => {
          const field = SOCIAL_FIELD_KEYS[key]
          const value = String(form[field] ?? '')
          const id = `card-${key}`
          return (
            <div key={key} className="ed-social" data-shows={key === 'linkedin' ? 'contact' : undefined}>
              <Icon size={22} stroke={1.75} aria-hidden="true" />
              <div>
                <label htmlFor={id} className="wk-label">
                  {SOCIAL_NAMES[key]}
                </label>
                <div className="wk-box">
                  <input
                    id={id}
                    type="text"
                    value={value}
                    placeholder={placeholder}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => patch({ [field]: e.target.value })}
                  />
                </div>
              </div>
              {value.trim() ? (
                <Toggle
                  label={`${SOCIAL_NAMES[key]} on your card`}
                  checked={form.social_enabled[key] !== false}
                  onChange={(on) => patch((now) => ({ social_enabled: { ...now.social_enabled, [key]: on } }))}
                />
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
