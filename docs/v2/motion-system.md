# ABC Card V2: motion system

Values and primitives: [`app/motion.css`](../../app/motion.css). The landing: [`app/landing.css`](../../app/landing.css) and [`components/landing/motion`](../../components/landing/motion). `/pricing` adds [`app/pricing/pricing.css`](../../app/pricing/pricing.css).

## 1. Rules

1. **Movement explains something**: what was pressed, where a thing came from, what changed. If the sentence cannot be finished, there is no movement.
2. **In the app nothing waits for it.** 360 ms is the longest, and content can be read and pressed from its first frame.
3. **Only transform and opacity move.** Colour may change. Size and position in the layout may not.
4. **The page someone opens is simply there.** Only a page reached from another one arrives.
5. **Leaving is faster than arriving.**
6. **Reduced motion keeps the feedback and drops the travel.**
7. **A QR code does not move** while someone can point a camera at it.

## 2. Values

| Token | Value | For |
| --- | --- | --- |
| `--m-instant` | 90 ms | A press going down |
| `--m-fast` | 140 ms | Colour, focus, a press coming back, a small thing leaving |
| `--m-base` | 220 ms | A state, a tab, a screen arriving |
| `--m-slow` | 360 ms | A sheet, a dialog, one confirmation |
| `--m-scene` | 720 ms | Public site only: one step of a story |

| Curve | For |
| --- | --- |
| `--ease-out` | Arriving |
| `--ease-in` | Leaving |
| `--ease-move` | From one place to another |
| `--ease-sheet` | A full-width sheet |

## 3. Library

| Situation | Use | Why it moves |
| --- | --- | --- |
| Page transition | `data-abc-motion` on the shell, set by `AppShell` | Says that this is a new screen. A record comes from the side it will go back to |
| Press, hover, focus | `.m-press` | Answers the finger within 90 ms. Hover changes colour only |
| Tab bar | `.m-press` and the filled tab | The place you are in is marked, not animated |
| Phone gesture | [`useDragDismiss`](../../lib/ui/useDragDismiss.ts) | A sheet follows the finger one to one and closes after 120 px or a flick |
| Sheet and dialog | `.m-scrim` with `.m-sheet` or `.m-dialog` | Shows which edge it belongs to |
| Row leaves, others move up | [`Reflow`](../../components/ui/abc/Reflow.tsx), `data-flow` on each row | Shows where the row went and that the rest is the same list |
| Card and QR code | [`TurnCard`](../../components/my-card/TurnCard.tsx) | Two sides of one object. Follows the finger; flat, without a transform, once it rests |
| Save bar | Rises when there is something to save, sinks when there is not | Says that the page noticed the change |
| Live card in the editor | Scrolls to the edited part and rings it once, 1.5 s | Shows where on the card the field is. With reduced motion it is there at once instead of scrolling |
| Card preview on a phone | Slides up out of the way while the keyboard is open | The room belongs to the field. Transform only, so nothing below moves |
| Batch card settled | The next card that needs somebody opens | Shows that the work goes on by itself |
| Undo | A line that shortens for five seconds | Says how long there is |
| Menu, notice | `.m-menu`, `.m-fade` | Grows from the button that opened it |
| List that has loaded | `.m-list` | First eight rows, 28 ms apart |
| Loading | `Skeleton`, `data-loading` on the root of `loading.tsx` | The shape of what is coming. The placeholder does not arrive, the page does |
| Success | [`SuccessTick`](../../components/ui/abc/SuccessTick.tsx) | A disc arrives, the tick is drawn, once |
| Error | `.m-nudge` beside a message that says why | One nudge, never repeated |
| Form | Focus ring and border at `--m-fast` | Shows where typing goes |
| Card | `.abc-lift` on Home | Comes forward under the pointer |
| Scanning | Corner guides and the reading line in `palette-lime.css` | Corners close in when the camera is ready. The line runs for as long as the picture is being read |
| Empty state | `.m-pop` on its icon | Once |

The scanner's components are held byte for byte by a release test, so its movement is written in CSS alone.

## 4. The public site

The landing is a story that moves while somebody scrolls through it. Behind the text words, waves and lines of light keep moving, slowly.

- The server sends the finished picture. Movement is `from` keyframes and transitions that end in the element's own styles, so stopping at any moment leaves a correct page.
- Scrolling is never taken over: nothing is pinned, nothing waits. Movement tied to the scroll is CSS (`animation-timeline: view()`); a browser without it shows the finished picture.
- What repeats is decoration, never text to be read. It runs while it is on screen, rests outside it and in a tab that is not in front, and "Pause motion", in the opening and in the footer, stops it for good.
- With reduced motion every change is immediate, nothing repeats, the film shows its still, and all content is there.
- **It must not cost the scroll.** Only `transform` and `opacity` of a whole box move. A drawing that moves inside its SVG, a `clip-path` or a custom property set in every frame is painted again each time. Those three took a slowed phone from 59 frames a second to 47.

| Mark in the HTML | Set by | Meaning |
| --- | --- | --- |
| `data-loop="on"`, `"off"` | [`Movement`](../../components/landing/motion/Movement.tsx) | Keeps moving while it is seen. The HTML starts with `off` |
| `data-once="armed"`, `"seen"`, `"here"` | the same | Plays once when it comes into view. `here` was on screen from the start and does not play |
| `data-motion="off"` on `<html>` | [`useMotionSwitch`](../../components/landing/motion/useMotionSwitch.ts) | The visitor stopped all movement. Remembered on this device |

| Moment | What it explains |
| --- | --- |
| The fan opens once | There are five people here, and you can choose |
| Cards change places | The one you chose is in front |
| The three films: before, at and after the fair, as one loop | What the product does, in three times seventeen seconds. Any film and chapter can be chosen, one film hands over to the next without a gap, and the page can be left at any moment |
| A line crosses the front card, then the page goes to the demo | The card was read, and this is the result |
| A thread runs from section to section | The same contact goes through all of them |
| The words of the draft arrive one after another | The note became the draft |
| The sample card turns, then stands flat and still | The QR is on the other side, and can be read |

## 5. Which technique

| Need | Technique |
| --- | --- |
| State, press, arrival, scene | CSS |
| Following scroll | CSS scroll timeline, with a static fallback |
| Following a finger, springing back | Pointer events and the Web Animations API |
| Drawn line, hall, tick | SVG with CSS |
| CRM dialogs | Framer Motion stays until those screens are redone. Sign-in and onboarding left it in Sprint 2D |

Framer Motion is not loaded by the landing or by the app screens in the new design. Everything here is done by the browser itself, which costs no download.

## 6. Before a movement ships

- Finish the sentence "it moves because…".
- Watch it with reduced motion, with the site's movement stopped, and with scripts off.
- Record it on a phone width with the processor slowed four times.
- Check that nothing keeps a transform afterwards: it would trap fixed sheets inside it.
