/**
 * Smart Scan against the AI provider: what is sent, what is read, what fails.
 *
 *   npm run test:scan-provider
 *
 * The real extraction code and the real SDK, talking to a server started here
 * on 127.0.0.1. Nothing reaches Anthropic and nothing is billed: the base URL
 * and the key are replaced before the client is created, and the suite fails if
 * a request goes anywhere else. Every person and card in it is invented.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import type { AddressInfo } from 'node:net'

type Reply = { status?: number; body?: unknown; drop?: boolean }
type Sent = { model: string; max_tokens: number; thinking?: unknown; messages: { content: { type: string }[] }[] }

const ROOT = process.cwd()
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

let passed = 0
const failures: string[] = []
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (ok) passed++
  else failures.push(label)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}

const text = (value: unknown, stop = 'end_turn'): Reply => ({
  body: {
    id: 'msg_test', type: 'message', role: 'assistant', model: 'test', stop_reason: stop, stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
    content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
  },
})
const failure = (status: number, type: string, message: string): Reply => ({
  status,
  body: { type: 'error', error: { type, message }, request_id: 'req_test' },
})

const CARD = {
  name: 'Jana Testová', company: 'Example Tools s.r.o.', role: 'Sales', email: 'jana@example.test',
  phone: '+420 555 010 010', website: 'example.test', linkedin_url: null,
}
const EMPTY = { name: null, company: null, role: null, email: null, phone: null, website: null, linkedin_url: null }

async function main() {
  let script: Reply[] = []
  let sent: Sent[] = []
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      sent.push(JSON.parse(raw) as Sent)
      const reply = script.length > 1 ? script.shift()! : script[0]
      if (reply.drop) return void req.socket.destroy()
      // Retries are the SDK's own; the header only keeps their wait out of the suite.
      res.writeHead(reply.status ?? 200, { 'content-type': 'application/json', 'request-id': 'req_test', 'retry-after-ms': '1' })
      res.end(JSON.stringify(reply.body))
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real'
  console.warn = () => {}
  const logged: string[] = []
  console.error = (...args: unknown[]) => void logged.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '))

  const { extractBusinessCardFromImage: one, extractBusinessCardsFromImage: many } = await import('../lib/claude')
  const photo = Buffer.from('synthetic image').toString('base64')
  const run = async <T>(replies: Reply[], fn: () => Promise<T>) => {
    script = replies
    sent = []
    try {
      return { value: await fn(), error: null as null | { name: string; kind?: string } }
    } catch (e) {
      const err = e as Error & { kind?: string }
      return { value: null as T | null, error: { name: err.name, kind: err.kind } }
    }
  }
  const single = (...r: Reply[]) => run(r, () => one(photo, 'image/jpeg'))
  const multi = (...r: Reply[]) => run(r, () => many(photo, 'image/jpeg', 10))

  console.log('\n== A · the request')
  let r: { value: unknown; error: null | { name: string; kind?: string } } = await single(text(CARD))
  check('A1 a card is read', r.value, CARD)
  check('A2 with a model Anthropic still serves', sent.map((s) => s.model), ['claude-sonnet-4-6'])
  check('A3 the photo goes first, then the instruction', sent[0].messages[0].content.map((c) => c.type), ['image', 'text'])

  console.log('\n== B · a retired model does not stop scanning')
  const GONE = failure(404, 'not_found_error', 'model: claude-sonnet-4-6')
  r = await single(GONE, text(CARD))
  check('B1 the next model answers instead', [r.value, sent.map((s) => s.model)], [CARD, ['claude-sonnet-4-6', 'claude-sonnet-5']])
  check('B2 with thinking off, so the token budget is for the answer', sent[1]?.thinking, { type: 'disabled' })
  check('B3 and it is logged as a model problem, with the request id', logged.some((l) => l.includes('model_unavailable') && l.includes('req_test')), true)
  r = await multi(GONE, text([{ ...CARD, confidence: 0.9 }]))
  check('B4 the same for several cards', [(r.value as unknown[] | null)?.length, sent.length], [1, 2])
  r = await single(GONE)
  check('B5 when every model is gone it says so, and stops', [r.error, sent.length], [{ name: 'AiProviderError', kind: 'model_unavailable' }, 2])

  console.log('\n== C · a provider failure is never a verdict on the photo')
  for (const [label, reply, kind, calls] of [
    ['C1 a rejected key', failure(401, 'authentication_error', 'invalid x-api-key'), 'credentials', 1],
    ['C2 no permission', failure(403, 'permission_error', 'not allowed'), 'credentials', 1],
    ['C3 unpaid', failure(402, 'billing_error', 'payment'), 'billing', 1],
    ['C4 credit used up, which arrives as a 400', failure(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'), 'rejected', 1],
    ['C5 rate limited, after a retry', failure(429, 'rate_limit_error', 'slow down'), 'busy', 2],
    ['C6 overloaded, after a retry', failure(529, 'overloaded_error', 'Overloaded'), 'busy', 2],
    ['C7 a provider crash, after a retry', failure(500, 'api_error', 'Internal server error'), 'busy', 2],
    ['C8 a dropped connection, after a retry', { drop: true }, 'unreachable', 2],
    ['C9 the model declined', text('', 'refusal'), 'declined', 1],
  ] as [string, Reply, string, number][]) {
    r = await single(reply)
    check(label, [r.error, sent.length], [{ name: 'AiProviderError', kind }, calls])
  }
  r = await single(failure(529, 'overloaded_error', 'Overloaded'), text(CARD))
  check('C10 one busy moment is absorbed', [r.value, sent.length], [CARD, 2])
  r = await single(failure(400, 'invalid_request_error', 'Could not process image'))
  check('C11 an image the provider cannot open is about the photo', r.error?.name, 'ClaudeVisionError')
  r = await single(failure(413, 'request_too_large', 'Request exceeds the maximum size'))
  check('C12 so is one that is too large', r.error?.name, 'ClaudeVisionError')
  delete process.env.ANTHROPIC_API_KEY
  r = await single(text(CARD))
  check('C14 without a key nothing is sent, and it is not the photo', [r.error, sent.length], [{ name: 'AiProviderError', kind: 'credentials' }, 0])
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real'
  check('C13 no log line carries the photo or the key', logged.some((l) => l.includes(photo) || l.includes('test-key-not-real')), false)

  console.log('\n== D · reading the answer')
  const reads = async (label: string, answer: unknown, want: unknown) => {
    r = await single(text(answer))
    check(label, [r.error, r.value], [null, want])
  }
  await reads('D1 fenced JSON', '```json\n' + JSON.stringify(CARD) + '\n```', CARD)
  await reads('D2 prose with a brace before it', `Here is {the card}:\n${JSON.stringify(CARD)}`, CARD)
  await reads('D3 prose with a brace after it', `${JSON.stringify(CARD)}\nLeft out {logo}.`, CARD)
  await reads('D4 one card inside an array', [CARD], CARD)
  await reads('D5 a brace inside a value', { ...CARD, company: 'Curly } Tools {' }, { ...CARD, company: 'Curly } Tools {' })
  await reads('D6 two phone numbers as a list: the first', { ...CARD, phone: ['+420 555 010 010', '+420 555 010 011'] }, CARD)
  await reads('D7 a phone number as a number', { ...CARD, phone: 420555010010 }, { ...CARD, phone: '420555010010' })
  await reads('D8 "null" and "N/A" are not names', { ...CARD, name: 'null', role: 'N/A' }, { ...CARD, name: null, role: null })
  await reads('D9 an object where text belongs is dropped, never "[object Object]"', { ...CARD, company: { legal: 'x' } }, { ...CARD, company: null })
  await reads('D10 fields nobody asked for do not pass', { ...CARD, plan: 'pro', user_id: 'x' }, CARD)
  r = await single({ body: { ...(text(CARD).body as object), content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify(CARD) }] } })
  check('D11 a thinking block in front of the answer', r.value, CARD)
  r = await single(text('I cannot see a business card in this picture.'))
  check('D12 no card in the photo: empty, asked twice, not an error', [r.error, r.value, sent.length], [null, EMPTY, 2])
  r = await single(text('{"name": "Jana', 'max_tokens'), text(CARD))
  check('D13 an answer cut short is asked again with twice the room', [r.value, sent.map((s) => s.max_tokens)], [CARD, [600, 1200]])
  r = await multi(text('[{"name": "Jana Testová", "company": "A"}, {"name": "Pe', 'max_tokens'))
  check('D14 cut short twice is a failure, not a shorter list of people', r.error, { name: 'AiProviderError', kind: 'cut_short' })

  console.log('\n== E · several cards')
  r = await multi(text([{ ...CARD, confidence: 0.9 }, { ...CARD, name: 'Petr Zkušební', phone: ['+420 555 010 012'], confidence: 7 }, { ...CARD, confidence: 0.1 }, 'noise', null]))
  check('E1 cards are kept, noise and non-cards are not', (r.value as { name: string; phone: string; confidence: number }[] | null)?.map((c) => [c.name, c.phone, c.confidence]), [['Jana Testová', '+420 555 010 010', 0.9], ['Petr Zkušební', '+420 555 010 012', 1]])
  r = await multi(text([]))
  check('E2 an empty photo is an empty list, asked once', [r.value, sent.length], [[], 1])
  r = await multi(text({ ...CARD, confidence: 0.8 }))
  check('E3 a single object is one card', (r.value as unknown[] | null)?.length, 1)
  r = await multi(text(Array.from({ length: 14 }, (_, i) => ({ ...CARD, name: `Person ${i}`, confidence: 0.9 }))))
  check('E4 never more than asked for', (r.value as unknown[] | null)?.length, 10)

  console.log('\n== F · what the person is told')
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  for (const [route, label] of [['app/api/card/scan/route.ts', 'single'], ['app/api/scan/batch/[id]/detect/route.ts', 'several']]) {
    const src = strip(read(route))
    const at = src.indexOf('instanceof AiProviderError')
    const block = src.slice(at, at + 260)
    check(`F1 ${label}: a provider failure answers 503 with the "not completed" sentence`, [at > 0, block.includes('SCAN_NOT_COMPLETED_ERROR'), block.includes('503')], [true, true, true])
    check(`F2 ${label}: and is told apart before the unreadable-photo answer`, at > 0 && at < src.indexOf('instanceof ClaudeVisionError'), true)
  }
  const scan = strip(read('app/api/card/scan/route.ts'))
  check('F3 a credit is spent only after the card was read', scan.indexOf('await chargeAcceptedCards(') > scan.indexOf('await extractBusinessCardFromImage('), true)

  server.close()
  server.closeAllConnections()
  console.log(`\nSmart Scan provider: ${passed}/${passed + failures.length} PASS`)
  process.exit(failures.length ? 1 : 0)
}
void main()
