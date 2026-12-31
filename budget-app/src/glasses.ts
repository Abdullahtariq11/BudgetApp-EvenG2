import {
  CreateStartUpPageContainer,
  type EvenAppBridge,
  ImageContainerProperty,
  ImageRawDataUpdate,
  ImageRawDataUpdateResult,
  OsEventTypeList,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import { type Category, type CategorySummary, daysLeftLabel, money, monthLabel, type Summary } from './budget'

// Text on the glasses has a fixed 27px line, so each bar is drawn on the same 27px grid.
const lineHeight = 27
const padding = 4
const rowsTop = 80
const rowsHeight = lineHeight * 6 + padding * 2
const text = {
  month: { containerID: 1, containerName: 'month', xPosition: 16, yPosition: 28, width: 124, height: 36 },
  total: { containerID: 2, containerName: 'total', xPosition: 140, yPosition: 28, width: 420, height: 36 },
  names: { containerID: 3, containerName: 'names', xPosition: 16, yPosition: rowsTop, width: 124, height: rowsHeight },
  amounts: { containerID: 4, containerName: 'amounts', xPosition: 392, yPosition: rowsTop, width: 168, height: rowsHeight },
  hint: { containerID: 7, containerName: 'hint', xPosition: 16, yPosition: rowsTop + rowsHeight, width: 544, height: 36 },
}
// An image can be at most 144px tall, so the six bars are split over two images.
const bars = [0, 3].map((first, index) => ({
  first, containerID: 5 + index, containerName: `bars${index + 1}`,
  xPosition: 144, yPosition: rowsTop + padding + first * lineHeight, width: 232, height: lineHeight * 3,
}))

function hasEvenHost() {
  const host = window as Window & { flutter_inappwebview?: { callHandler?: unknown } }
  return typeof host.flutter_inappwebview?.callHandler === 'function'
}

export async function findEvenBridge() {
  if (!hasEvenHost()) {
    await new Promise<void>(resolve => {
      const ready = () => {
        window.clearTimeout(timer)
        window.removeEventListener('flutterInAppWebViewPlatformReady', ready)
        resolve()
      }
      // A locked phone can be slow to connect, so only the browser preview gives up quickly.
      const timer = window.setTimeout(ready, import.meta.env.DEV ? 1000 : 10_000)
      window.addEventListener('flutterInAppWebViewPlatformReady', ready)
    })
  }
  return hasEvenHost() ? waitForEvenAppBridge() : null
}

// The connection to the glasses or phone can stop answering, and waiting forever would freeze the app.
export function withTimeout<T>(call: Promise<T>, milliseconds = 8000): Promise<T> {
  let timer: number
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('No answer')), milliseconds)
  })
  return Promise.race([call, timeout]).finally(() => window.clearTimeout(timer))
}

const compactAmount = new Intl.NumberFormat('en-CA', { notation: 'compact', maximumFractionDigits: 1 })
function displayMoney(cents: number) {
  return cents >= 10_000_000 ? `$${compactAmount.format(cents / 100)}` : money(cents)
}

function categoryAmount({ spent, remaining }: CategorySummary) {
  if (remaining === null) return spent > 0 ? `${displayMoney(spent)} spent` : '-'
  return `${displayMoney(Math.abs(remaining))} ${remaining < 0 ? 'over' : 'left'}`
}

// Adding an expense: pick a category, pick a rough amount, then adjust it by $1 and save.
type Entry = { step: 'category' | 'amount' | 'adjust' | 'saving', category: number, amount: number }
const quickAmounts = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500]
const startAmount = 10
const roughAmount = (amount: number) => quickAmounts.filter(value => value <= amount).at(-1) ?? quickAmounts[0]
const maxAmount = 999_999
const homeHint = 'Tap to add an expense'

function nextAmount({ step, amount }: Entry, up: 1 | -1) {
  if (step === 'adjust') return Math.max(1, Math.min(maxAmount, amount + up))
  return quickAmounts[quickAmounts.indexOf(amount) + up] ?? amount
}

// Shows the exact amount each swipe gives, because the first amount step jumps and the second moves by $1.
function entryHint(entry: Entry) {
  if (entry.step === 'saving') return 'Saving...'
  if (entry.step === 'category') return 'Swipe: move   Tap: choose   Double-tap: cancel'
  const swipes = ([['Up', 1], ['Down', -1]] as const)
    .map(([label, up]) => ({ label, amount: nextAmount(entry, up) }))
    .filter(({ amount }) => amount !== entry.amount)
    .map(({ label, amount }) => `${label}: ${displayMoney(amount * 100)}`)
  return [...swipes, entry.step === 'adjust' ? 'Tap: save' : 'Tap: fine-tune', 'Double-tap: back'].join('   ')
}

const stepNames = { category: 'STEP 1 OF 3', amount: 'STEP 2 OF 3', adjust: 'STEP 3 OF 3', saving: 'STEP 3 OF 3' }
const amountNames = { amount: 'About how much?', adjust: 'Exact amount:', saving: 'Exact amount:' }

export function glassesText(summary: Summary, entry: Entry | undefined, note: string) {
  const { month, budget, remaining, byCategory } = summary
  const rows = byCategory.map((item, index) => {
    if (!entry || entry.step === 'category' || entry.category !== index) return item
    const cents = entry.amount * 100
    return { ...item, spent: item.spent + cents, remaining: item.remaining === null ? null : item.remaining - cents }
  })
  const total = budget === null || remaining === null ? 'Set limits on phone'
    : `${displayMoney(Math.abs(remaining))} ${remaining < 0 ? 'over' : 'left'} · ${daysLeftLabel()}`
  return {
    month: entry ? stepNames[entry.step] : monthLabel(month).split(' ')[0].toUpperCase(),
    total: !entry ? total : entry.step === 'category' ? 'What did you spend on?'
      : `${amountNames[entry.step]} ${displayMoney(entry.amount * 100)}`,
    names: byCategory.map((item, index) => entry?.category === index ? `> ${item.name}` : item.name).join('\n'),
    amounts: rows.map(categoryAmount).join('\n'),
    hint: note || (entry ? entryHint(entry) : homeHint),
  }
}

async function drawBars(rows: CategorySummary[], width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not draw bars')
  context.fillStyle = '#000'
  context.fillRect(0, 0, width, height)
  // A thick bar on a thin line, because shades of green are hard to tell apart on the glasses.
  context.fillStyle = '#fff'
  const line = 2
  const thickness = 12
  rows.forEach(({ ratio }, index) => {
    if (ratio === null) return
    const middle = Math.floor((index + 0.5) * lineHeight)
    context.fillRect(0, middle - line / 2, width, line)
    if (ratio <= 0) return
    const bar = [0, middle - thickness / 2, Math.max(thickness, Math.min(1, ratio) * width), thickness] as const
    context.beginPath()
    // Older phones can't draw rounded corners.
    if ('roundRect' in context) context.roundRect(...bar, 4)
    else (context as CanvasRenderingContext2D).rect(...bar)
    context.fill()
  })
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Could not draw bars')
  return new Uint8Array(await blob.arrayBuffer())
}

export function glassesDashboard(
  bridge: EvenAppBridge,
  onStatus: (status: string) => void,
  addExpense: (category: Category, cents: number) => Promise<boolean>,
) {
  let started = false
  let closed = false
  let lost = false
  let current: Summary | undefined
  let changed = false
  let entry: Entry | undefined
  let note = ''
  const shown = new Map<number, string>()
  let sending = false
  let failures = 0
  const unsubscribe = bridge.onEvenHubEvent(event => {
    const source = event.textEvent ?? event.sysEvent
    if (!source) return
    // A single tap is event 0, which can arrive with its type left out.
    const type = source.eventType ?? OsEventTypeList.CLICK_EVENT
    if (type === OsEventTypeList.SYSTEM_EXIT_EVENT) {
      closed = true
      unsubscribe()
      onStatus('Glasses display closed')
    } else if (type === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
      // The connection dropped. Stop sending until the app is back on the glasses.
      lost = true
      started = false
      if (entry?.step !== 'saving') entry = undefined
      onStatus('Glasses disconnected')
    } else if (type === OsEventTypeList.FOREGROUND_ENTER_EVENT) {
      // Send everything again after Even AI or another screen covered the app.
      lost = false
      failures = 0
      shown.clear()
      update()
    } else if (started && current && entry?.step !== 'saving') {
      if (type === OsEventTypeList.CLICK_EVENT) tap(current)
      else if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) back()
      else if (type === OsEventTypeList.SCROLL_TOP_EVENT) swipe(1, current)
      else if (type === OsEventTypeList.SCROLL_BOTTOM_EVENT) swipe(-1, current)
    }
  })

  function update() {
    if (closed || lost || !current) return
    changed = true
    if (!sending) void send()
  }

  function tap(summary: Summary) {
    note = ''
    if (!entry) entry = { step: 'category', category: 0, amount: startAmount }
    else if (entry.step === 'category') entry = { ...entry, step: 'amount', amount: startAmount }
    else if (entry.step === 'amount') entry = { ...entry, step: 'adjust' }
    else {
      void save(entry, summary.byCategory[entry.category].name)
      return
    }
    update()
  }

  function back() {
    note = ''
    if (!entry) {
      void bridge.shutDownPageContainer(1).catch(() => onStatus('Could not open exit confirmation'))
      return
    }
    if (entry.step === 'category') entry = undefined
    else if (entry.step === 'amount') entry = { ...entry, step: 'category' }
    else entry = { ...entry, step: 'amount', amount: roughAmount(entry.amount) }
    update()
  }

  function swipe(up: 1 | -1, summary: Summary) {
    if (!entry) return
    note = ''
    if (entry.step === 'category') {
      const count = summary.byCategory.length
      entry = { ...entry, category: (entry.category - up + count) % count }
    } else {
      entry = { ...entry, amount: nextAmount(entry, up) }
    }
    update()
  }

  async function save(adding: Entry, category: Category) {
    entry = { ...adding, step: 'saving' }
    update()
    const cents = adding.amount * 100
    if (await addExpense(category, cents).catch(() => false)) {
      entry = undefined
      note = `Added ${displayMoney(cents)} to ${category}`
    } else {
      entry = adding
      note = 'Could not save. Tap to try again'
    }
    update()
  }

  async function sendText(content: ReturnType<typeof glassesText>) {
    const keys = Object.keys(text) as (keyof typeof text)[]
    if (!started) {
      const page = {
        containerTotalNum: keys.length + bars.length,
        textObject: keys.map(key => new TextContainerProperty({
          ...text[key], paddingLength: padding, content: content[key], isEventCapture: key === 'names' ? 1 : 0,
        })),
        imageObject: bars.map(({ first, ...container }) => new ImageContainerProperty(container)),
      }
      // The glasses create a page only once. If the phone reloaded this app, that page is still there, so replace it.
      const created = await withTimeout(bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page))).catch(() => undefined)
      if (created !== 0 && !await withTimeout(bridge.rebuildPageContainer(new RebuildPageContainer(page)))) {
        throw new Error(`Glasses startup failed (${created})`)
      }
      if (lost) return
      started = true
      shown.clear()
      keys.forEach(key => shown.set(text[key].containerID, content[key]))
      return
    }
    for (const key of keys) {
      const { containerID, containerName } = text[key]
      if (closed || lost || shown.get(containerID) === content[key]) continue
      if (!await withTimeout(bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID, containerName, content: content[key] })))) {
        throw new Error('Glasses update failed')
      }
      shown.set(containerID, content[key])
    }
  }

  // Images go one at a time, and only when a bar changed, because the glasses have little memory.
  async function sendBars(summary: Summary) {
    for (const { first, containerID, containerName, width, height } of bars) {
      const rows = summary.byCategory.slice(first, first + 3)
      const key = JSON.stringify(rows.map(row => row.ratio))
      if (closed || lost || shown.get(containerID) === key) continue
      const imageData = await drawBars(rows, width, height)
      const result = await withTimeout(bridge.updateImageRawData(new ImageRawDataUpdate({ containerID, containerName, imageData })))
      if (result !== ImageRawDataUpdateResult.success) throw new Error(`Glasses image failed (${result})`)
      shown.set(containerID, key)
    }
  }

  async function send() {
    sending = true
    try {
      while (!closed && !lost && changed && current) {
        changed = false
        const summary = current
        try {
          await sendText(glassesText(summary, entry, note))
          await sendBars(summary)
          failures = 0
          if (!closed && !lost) onStatus('Glasses display active')
        } catch {
          if (!closed && !lost) onStatus('Glasses display unavailable')
          // A weak connection can drop a message, so try again a few times.
          if (++failures <= 5) window.setTimeout(update, 1000 * failures)
        }
      }
    } finally {
      sending = false
    }
  }

  return {
    render(summary: Summary, message = '') {
      current = summary
      if (message) note = message
      update()
    },
  }
}
