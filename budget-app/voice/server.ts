// Lets Even AI add expenses by voice while `npm run dev` is running.
// Even AI (a custom agent) posts what you said to /v1/chat/completions. The app collects it from /voice/sync.
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { localDate, money, newExpenseId, type Expense } from '../src/budget.ts'
import { describe, understand, type Balances, type Draft } from './parse.ts'

type Entry = { seq: number, type: 'add' | 'remove', expense: Expense }
type Saved = { token: string, entries: Entry[] }

// Outside the project, because Vite would otherwise serve these files and Git could commit them.
const folder = process.env.BUDGET_VOICE_DIR ?? join(homedir(), '.budget-app-voice')
const file = join(folder, 'voice.json')
const draftLifetime = 2 * 60_000

function load(): Saved {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Saved
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return { token: randomBytes(12).toString('hex'), entries: [] }
  }
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  let body = ''
  for await (const chunk of request) {
    body += chunk
    if (body.length > 100_000) throw new Error('Request too large')
  }
  const value: unknown = JSON.parse(body)
  if (typeof value !== 'object' || value === null) throw new Error('Expected an object')
  return value as Record<string, unknown>
}

function send(response: ServerResponse, status: number, body: unknown) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.end(JSON.stringify(body))
}

// Added to the phone page only while this server runs, because voice doesn't work without it.
const help = `<details class="panel help">
        <summary>How to talk to Even AI</summary>
        <p>First, open Even AI and select your budget agent. Then say things like:</p>
        <ul>
          <li><strong>"Add 12 dollars for lunch"</strong> to save an expense</li>
          <li><strong>"Can I afford 89 dollars of shopping?"</strong> before you buy</li>
          <li><strong>"How much is left for dining?"</strong> to check a category</li>
          <li><strong>"Undo"</strong> to remove the last expense you said</li>
        </ul>
        <p>Your Mac must be awake with <strong>npm run dev</strong> running, on the same Wi-Fi as your phone. Terminal shows the URL and token to enter in Even AI &gt; Settings &gt; Agent configuration.</p>
      </details>`

export function voice(): Plugin {
  return {
    name: 'budget-voice',
    apply: 'serve',
    transformIndexHtml: html => html.replace('<!-- voice-help -->', help),
    configureServer(server) {
      const saved = load()
      const save = () => {
        mkdirSync(folder, { recursive: true, mode: 0o700 })
        writeFileSync(file, JSON.stringify(saved), { mode: 0o600 })
      }
      save()
      const latest = () => saved.entries.at(-1)?.seq ?? 0
      let reported: { month: string, after: number, balances: Balances } | undefined
      let draft: { value: Draft, at: number } | undefined

      // The app's last reported balances, plus anything said since that it hasn't collected yet.
      function balances(): Balances {
        const month = localDate().slice(0, 7)
        if (!reported || reported.month !== month) return {}
        const result = structuredClone(reported.balances)
        for (const { seq, type, expense } of saved.entries) {
          const balance = result[expense.category]
          if (seq <= reported.after || !balance || !expense.date.startsWith(month)) continue
          balance.remaining += type === 'add' ? -expense.cents : expense.cents
        }
        return result
      }

      function record(type: Entry['type'], expense: Expense) {
        saved.entries.push({ seq: latest() + 1, type, expense })
        saved.entries = saved.entries.slice(-500)
        save()
      }

      function answer(message: string) {
        const reply = understand(message, balances(), draft && Date.now() - draft.at < draftLifetime ? draft.value : undefined)
        draft = undefined
        if (reply.type === 'say') {
          if (reply.draft) draft = { value: reply.draft, at: Date.now() }
          return reply.text
        }
        if (reply.type === 'undo') {
          const removed = new Set(saved.entries.filter(entry => entry.type === 'remove').map(entry => entry.expense.id))
          const last = saved.entries.findLast(entry => entry.type === 'add' && !removed.has(entry.expense.id))
          if (!last) return 'There is no voice expense to undo.'
          record('remove', last.expense)
          return `Removed ${money(last.expense.cents)} from ${last.expense.category}.`
        }
        const { cents, category, note } = reply
        record('add', { id: newExpenseId(), category, cents, date: localDate(), note })
        return `Added ${money(cents)} to ${category}. ${describe(category, balances()[category])}`.trim()
      }

      function allowed(request: IncomingMessage) {
        const given = Buffer.from(request.headers.authorization ?? '')
        const expected = Buffer.from(`Bearer ${saved.token}`)
        return given.length === expected.length && timingSafeEqual(given, expected)
      }

      async function handle(request: IncomingMessage, response: ServerResponse, path: string) {
        if (path === '/voice/sync') {
          // Other websites can't send this header, so they can't read or change your budget.
          if (request.method !== 'POST' || request.headers['x-budget-app'] !== '1') return send(response, 403, { error: 'Not allowed' })
          const body = await readJson(request)
          const after = typeof body.after === 'number' && body.after <= latest() ? body.after : latest()
          reported = { month: String(body.month), after, balances: body.balances as Balances }
          return send(response, 200, { latest: latest(), entries: saved.entries.filter(entry => entry.seq > after) })
        }
        if (!allowed(request)) return send(response, 401, { error: { message: 'Wrong token' } })
        if (path === '/v1/models' && request.method === 'GET') {
          return send(response, 200, { object: 'list', data: [{ id: 'budget', object: 'model' }] })
        }
        if (path !== '/v1/chat/completions' || request.method !== 'POST') return send(response, 404, { error: { message: 'Not found' } })
        const { messages } = await readJson(request)
        const content: unknown = Array.isArray(messages) ? messages.at(-1)?.content : undefined
        if (typeof content !== 'string') return send(response, 400, { error: { message: 'Expected a text message' } })
        send(response, 200, {
          id: `budget-${Date.now()}`, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: 'budget',
          choices: [{ index: 0, message: { role: 'assistant', content: answer(content) }, finish_reason: 'stop' }],
        })
      }

      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split('?')[0]
        if (path !== '/voice/sync' && !path.startsWith('/v1/')) return next()
        handle(request, response, path).catch(() => send(response, 400, { error: { message: 'Could not read that request' } }))
      })

      server.httpServer?.once('listening', () => {
        const address = Object.values(networkInterfaces()).flat().find(item => item?.family === 'IPv4' && !item.internal)?.address
        const bound = server.httpServer?.address()
        const port = typeof bound === 'object' && bound ? bound.port : 5173
        setTimeout(() => server.config.logger.info([
          '', '  Even AI voice (Even App > Even AI > Settings > Agent configuration > Custom agent)',
          `  URL:   http://${address ?? '<your Mac IP>'}:${port}/v1/chat/completions`, `  Token: ${saved.token}`, '',
        ].join('\n')), 100)
      })
    },
  }
}
