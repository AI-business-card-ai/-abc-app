'use client'

import Field from '@/components/ui/abc/Field'
import type { Patch } from '@/lib/card/editor-draft'
import type { EditorForm } from '@/lib/card/editor-form'

export default function IdentitySection({ form, patch }: { form: EditorForm; patch: (patch: Patch) => void }) {
  return (
    <div className="ed-fields">
      <Field label="Name" value={form.full_name} onChange={(full_name) => patch({ full_name })} placeholder="Jane Doe" autoComplete="name" />
      <div className="ed-two">
        <Field label="Job title" value={form.job_title} onChange={(job_title) => patch({ job_title })} placeholder="Sales director" autoComplete="organization-title" />
        <Field label="Company" value={form.company_name} onChange={(company_name) => patch({ company_name })} placeholder="Acme" autoComplete="organization" />
      </div>
      <Field
        label="Tagline"
        value={form.card_tagline}
        onChange={(card_tagline) => patch({ card_tagline })}
        placeholder="One line people remember you by"
        maxLength={80}
        hint={`Under your name. ${form.card_tagline.length} of 80 characters.`}
      />
      <div data-shows="about">
        <Field
          label="About"
          value={form.what_i_do}
          onChange={(what_i_do) => patch({ what_i_do })}
          placeholder="What you do, in a sentence or two."
          maxLength={300}
          rows={3}
          hint={`${form.what_i_do.length} of 300 characters.`}
        />
      </div>
    </div>
  )
}
