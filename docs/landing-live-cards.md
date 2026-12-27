# The landing page: five live cards and the tour

The opening of `/` in English and in German (`?lang=de`), and the section right under it.

| What | Where |
| --- | --- |
| The fan, one click opens a card | `components/landing/hero/ContactDeck.tsx` |
| The large card: words, counter, next, back, pause, close | `components/landing/hero/CardDetail.tsx` |
| What each card does, in its two sizes | `components/landing/hero/Vignette.tsx` (sign), `scenes.tsx` (large) |
| Words of the cards, order, German | `lib/landing/cards.ts` |
| SCAN. // FOLLOW UP. // CRM. // CLOSE. and its switch | `components/landing/hero/Ambient.tsx` |
| The tour, 34 seconds, eight chapters | `components/landing/tour/`, times and words in `lib/landing/tour.ts` |
| Styles and keyframes | `app/live.css`, scoped to `.lp` |

## Rules the code keeps

- A scene is whole in its markup. Its keyframes only take parts away for a while, so with motion off, or without scripts, the last picture is what is seen.
- The tour is a pure function of time (`draw.ts`). Nothing in it depends on the cards, and the end meets the beginning on the same lime ground.
- Everything rests while it is off the screen or the tab is hidden, and goes on from the same moment. Reduced motion stops all of it; the switch in the opening and at the foot of the page does too.
- The large card has a pause of its own and never moves on to the next person by itself. The page scrolls freely unless a card is open.
- Opening a card changes no style outside it, apart from resting the opening. Locking the scroll with `overflow: hidden` made the browser work out the whole page again, so the dialog, as large as the screen, holds wheel, touch and keys itself.
- Event & Expo Intelligence says "Coming soon" / "Demnächst" in every place, and its data says "Example" / "Beispiel". Direct CRM sync is only offered where the deployment has it configured.
- The three films are untouched. No film or landing picture is in the offline list.

## Checks

`npm run test:landing-story` (75 checks: words in both languages, the order, what is promised, the times of the tour, scoping of the styles).
