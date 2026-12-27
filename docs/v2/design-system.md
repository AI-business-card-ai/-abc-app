# ABC Card V2: design system

Approved direction: palette 03 Limetková. Replaces section 3 of [plan.md](plan.md), which described graphite, ivory and gold.

## 1. The idea

One flat colour from edge to edge, one real object on it, one thing to press. The colour does the work that gradients, glows and glass did before. Objects are things people hold at a fair (a paper card, a phone, a hall plan), lit from above with a real shadow.

## 2. Colour

| Token | Value | Is |
| --- | --- | --- |
| `--brand-lime` | `#DFFF54` | The brand surface: the site's opening, Home's band, the header of a digital card, a person's initials |
| `--brand-ink` | `#101315` | Headings, text, icons, main buttons, the camera and the full-screen QR |
| `--brand-ground` | `#F6F6EF` | The ground of working screens, and panels inside a card |
| `--brand-paper` | `#FFFFFF` | Contacts, forms, the body of a card, the ground of every QR code |

Steps between them, for what is quieter than a heading:

| Token | Value | On the ground | Use |
| --- | --- | --- | --- |
| `--brand-ink-2` | `#454B4E` | 8.4 : 1 | Secondary text |
| `--brand-ink-3` | `#5F6568` | 5.5 : 1 | Labels, dates, placeholders |
| `--brand-edge` | `#868B86` | 3.2 : 1 | The edge of a field or a secondary button. Never text |
| `--brand-line` | `#DCDDD2` | decorative | Dividers |

On ink the same roles are `--brand-night-ink-2`, `--brand-night-ink-3` and `--brand-night-edge`.

Rules:

- **No white type on lime. No lime type on white or on the ground.** Lime type and lines appear on ink only.
- Text reaches 4.5 : 1, large text and the edges of controls 3 : 1.
- Colour is never the only sign. A selected filter also has a tick, a status also has a word.
- Red, orange and green mean overdue, today and done, nothing else.

The colours are in [`app/brand.css`](../../app/brand.css), loaded everywhere. What the app's screens do with them is in [`app/palette-lime.css`](../../app/palette-lime.css), loaded only by the routes that wear the palette. A screen joins it in three steps: import that file in the route's `layout.tsx`, add one line to `LIME_SCREENS` in [`AppShell.tsx`](../../components/layout/AppShell.tsx), then change whatever the screen draws with fixed colours. A sheet drawn on `<body>` takes the palette with `paletteOnPage()` from [`lib/ui/palette.ts`](../../lib/ui/palette.ts).

Write rules as `[data-abc-palette] .thing`. Never `:root:has(…)` or `:has(…) *`: with either, the browser restyles the page each time an element is added to it. Contacts spent seven times more on styles that way before it was found.

## 3. Type

| Where | Face | Sizes |
| --- | --- | --- |
| Public site and the way in, headings | Barlow Condensed 700 italic, capitals | 48 to 184 px |
| Public site and the way in, text | DM Sans | 16 to 20 px, notes 14 |
| App | Inter | 28 to 52 px page title, 21 card title, 15 heading inside a card, 13 to 16 text |

- There is no small label above a heading and no spaced capitals. Large headings of the public site are set in capitals by the style sheet; the text itself is written normally.
- The two public faces are loaded by those pages only. The app must open fast at a fair and stays on one face.

## 4. Shape and space

- Radius: 12 to 14 px for a control, 20 to 22 for a card, 26 to 28 for a stage, full for a filter or a person.
- One level of card. A panel inside a card is the ground colour with a line, not a second card.
- Touch targets are at least 44 px. The main action on Home is 68.
- Shadow belongs to objects on the public site and to sheets. App cards have a line.

## 5. Controls

| Control | Looks like | Notes |
| --- | --- | --- |
| Main action | Ink, lime text. White text on the public card | One per screen |
| Secondary | Paper, `--brand-edge` line, ink text | Grey fills read as switched off and are not used |
| Filter | Pill. Selected: ink with a tick | `aria-pressed` |
| Field | Paper with `--brand-edge` line, 16 px text | Smaller text makes iOS zoom. `globals.css` holds every field to it on touch screens |
| Text link | Ink or underlined | `.abc-touch` makes it 44 px tall to a finger without moving what is round it. `1rem` is 14 px on a phone, so `h-11` alone is 39 px |
| Sheet | Paper, from the bottom edge, grip on touch screens | Pull down, Escape, Close and the scrim all close it |
| Undo | Ink bar above the menu, a lime line that runs for five seconds | One bar per change. Cmd/Ctrl+Z takes back the last one |
| Save bar | Paper bar above the menu, only when there is something to save | [`SaveBar`](../../components/ui/abc/SaveBar.tsx): the state in words, Undo, Save. An error keeps the text and the button becomes "Try again" |
| Leaving unsaved work | A sheet: save and leave, leave, or stay | [`LeaveGuard`](../../components/ui/abc/LeaveGuard.tsx) with [`useDraft`](../../lib/ui/useDraft.ts). The browser's Back is not held up: the draft waits in memory and is offered again |
| Settings row | Icon, name, present value | What is set can be read without opening anything |
| Choice | Pills, one of them ink with a tick | [`Choice`](../../components/ui/abc/Choice.tsx). Arrow keys move, as with radio buttons |
| Lateness | Red triangle and "3 days late"; brown clock for today | Never the colour alone |
| QR | Black on white with its quiet zone | Never tinted, never moving while it can be scanned |

## 6. The screens

| Screen | Lime | First thing to reach |
| --- | --- | --- |
| Landing | Opening, CRM, card and closing chapters | Get started free |
| Home | Header and greeting band | Scan a contact, Show my QR, Follow-ups (phone and tablet) |
| Smart Scan | Guide corners with an ink outline, chosen mode, shutter | The shutter |
| Contacts and one contact | People's initials | Search; on a contact, call and write |
| Follow-ups | Header with the next eight days | Write to the first person |
| My Card | The person's own card, the chip "Live" | Show QR |
| Settings | Header band | The row that is looked for, with its value |
| Batch review | Count of cards that are ready | The first card that needs somebody |
| Events, one event | What is on now or next; the header band | Before: goals. At the fair: companies by hall. After: what is owed |
| Card editor | Header band, "Not saved" | The first field, with the card beside it |
| Public card | Header | Save contact, kept in reach until the card's own button is on the screen |

Work screens (settings, batches, events, the editor) share [`app/work.css`](../../app/work.css): band, group, row, field, note, save bar. Each adds only what is its own: `.st-`, `.bc-`, `.ev-`, `.ed-`.

Other card themes chosen by users (graphite, light) are not touched. Lime is a new choice beside them; no saved card has been changed.

## 7. Media

Every photograph, recording and screenshot has a place declared in [`lib/landing/media.ts`](../../lib/landing/media.ts) with its brief. While a place is empty the page shows what the last column says. To fill one, put the file in `public/` and set `src`, `width`, `height` and `alt` (a video also needs `poster`).

| Place | Wanted | Until then |
| --- | --- | --- |
| `logo` | Approved logo, SVG | Working mark with the name on the landing, "ABC." on the other public pages; in the app, the old mark in ink and lime |
| `hero-recording` | Scan to CRM in one take, demo account, phone portrait. Under the demo | Nothing; the demo stands alone |
| `screen-event`, `screen-smart-scan`, `screen-follow-up` | Real screens, one in each moment of "One show. One plan." | Text |
| `screen-card` | A real demo card | The card that turns |
| `screen-crm` | A real export result, in the answer about CRM | List of exports |
| `hero`, `smart-scan`, `follow-up-crm`, `event-workspace`, `event-intelligence`, `final-cta` | Briefs without a place on the present page | – |

The portraits and the stand on the landing are supplied demonstration pictures of invented people, in `public/noprecache/landing`.

Outside this list: PWA icons, the maskable icon, the iOS launch image and the share image still show the old identity.
