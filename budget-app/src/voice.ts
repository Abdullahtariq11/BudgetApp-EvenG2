import type { Category, Expense } from './budget'

export type VoiceEntry = { seq: number, type: 'add' | 'remove', expense: Expense }
export type Balances = Partial<Record<Category, { limit: boolean, remaining: number }>>

// Collects expenses said to Even AI. The voice server only runs with `npm run dev`.
export function syncVoice(
  report: () => { month: string, balances: Balances },
  readCursor: () => Promise<string | null>,
  saveCursor: (cursor: string) => Promise<unknown>,
  apply: (entries: VoiceEntry[]) => Promise<boolean>,
) {
  let after: number | null | undefined
  async function sync() {
    if (after === undefined) {
      const saved = await readCursor()
      after = saved ? Number(saved) : null
    }
    const response = await fetch('/voice/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Budget-App': '1' },
      body: JSON.stringify({ after, ...report() }),
    })
    if (!response.ok) return
    const { latest, entries } = await response.json() as { latest: number, entries: VoiceEntry[] }
    if (latest === after || (entries.length > 0 && !await apply(entries))) return
    after = latest
    await saveCursor(String(latest))
  }
  async function loop() {
    // Failing to reach the Mac is normal when it's asleep, so just try again.
    await sync().catch(() => undefined)
    window.setTimeout(() => void loop(), 2000)
  }
  void loop()
}
