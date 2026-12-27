'use client'

import { useEffect, useState } from 'react'
import { IconMoon } from '@tabler/icons-react'
import { chooseAppearance, DEFAULT_APPEARANCE, readAppearance, type Appearance } from '@/lib/ui/appearance'

const LOOKS: { id: Appearance; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'device', label: 'As the device' },
]

/** It belongs to this browser and not to the account, and says so. */
export default function AppearanceSection() {
  const [look, setLook] = useState<Appearance>(DEFAULT_APPEARANCE)
  useEffect(() => setLook(readAppearance()), [])
  return (
    <section className="wk-group" aria-labelledby="st-look">
      <h2 id="st-look" className="wk-h2">Appearance</h2>
      <div className="wk-panel">
        <div className="wk-row st-look-row">
          <IconMoon size={21} stroke={1.8} aria-hidden="true" />
          <span><b>On this device</b><small>Your public card looks the same to everybody.</small></span>
        </div>
        <div className="st-look" role="radiogroup" aria-labelledby="st-look">
          {LOOKS.map(({ id, label }) => (
            <label key={id}>
              <input type="radio" name="look" checked={look === id} onChange={() => { setLook(id); chooseAppearance(id) }} />
              {label}
            </label>
          ))}
        </div>
      </div>
    </section>
  )
}
