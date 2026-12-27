/**
 * The phone layout of the scanner, and the size of what a finger has to hit.
 *
 * app/scan/scan.css keeps the shutter above the bottom menu. It finds two boxes
 * by their inline style, because the files that draw them are pinned by
 * test-multi-card. If one of those styles is renamed, the stylesheet stops
 * matching, nothing else fails, and the shutter is under the menu again.
 *
 * Run: npx tsx scripts/test-mobile-layout.ts
 */
import { readFileSync } from 'node:fs'
import { ABOVE_MOBILE_NAV, CLEARS_MOBILE_NAV, MOBILE_NAV_HEIGHT } from '../lib/ui/layout'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
let failed = 0
function check(name: string, ok: boolean) {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
}

const css = read('app/scan/scan.css')
const entry = read('components/scan/ScanEntry.tsx')
const single = read('components/scan/ScanClient.tsx')
const camera = read('components/scan/CameraStage.tsx')
const multi = read('components/scan/MultiCardClient.tsx')
const globals = read('app/globals.css')

check('S1 the scan route loads its phone layout', read('app/scan/layout.tsx').includes("import './scan.css'"))
check('S2 the single flow carries the class the layout starts from', entry.includes('className="abc-scan-single"') && css.includes('.abc-scan-single {'))
check('S3 the camera box is still found by its height', single.includes("height: 'min(72vh, 640px)'") && css.includes("[style*='72vh']"))
check('S4 the mode row is still found by its class', camera.includes('className="abc-scroll-x ') && css.includes('.abc-scroll-x'))
check('S5 the Multi-Card flow carries its class', entry.includes('className="abc-scan-multi ') && css.includes('.abc-scan-multi:has(video)'))
check('S6 its camera box is still found by its variable', multi.includes("'--abc-sideways-stage': LANDSCAPE_STAGE_HEIGHT") && css.includes("[style*='--abc-sideways-stage']"))
check('S7 the space it counts for the menu is the space <main> keeps', MOBILE_NAV_HEIGHT + 16 === 88 && CLEARS_MOBILE_NAV.includes('88px') && css.split('88px').length === 3)
check('S8 and the menu itself is as tall as the layout says', ABOVE_MOBILE_NAV.includes(`${MOBILE_NAV_HEIGHT}px`))
check('S9 the height is counted with the browser bars showing', css.includes('100svh') && !css.includes('100dvh'))

check('T1 no field is small enough for an iPhone to zoom into', /@media \(pointer: coarse\)[\s\S]*select,\s*textarea \{\s*font-size: 16px !important;/.test(globals))
check('T2 a text link can be 44px tall without moving its neighbours', /\.abc-touch \{[^}]*min-height: 44px;[^}]*margin-block/.test(globals))
check('T3 sign-in errors are readable on the light panel', globals.includes('.auth-bg .text-red-300 { color: #9a1f17; }'))

console.log(failed ? `\n${failed} failed` : '\nAll passed')
process.exit(failed ? 1 : 0)
