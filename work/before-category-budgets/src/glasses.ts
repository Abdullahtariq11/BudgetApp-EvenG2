import {
  CreateStartUpPageContainer,
  type EvenAppBridge,
  OsEventTypeList,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import { money, type Summary } from './budget'

const header = { containerID: 3, containerName: 'appHeader', xPosition: 16, yPosition: 12, width: 544, height: 40 }
const budget = { containerID: 1, containerName: 'leftContainer', xPosition: 16, yPosition: 56, width: 216, height: 216 }
const category = { containerID: 2, containerName: 'rightContainer', xPosition: 248, yPosition: 56, width: 312, height: 216 }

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
      const timer = window.setTimeout(ready, 1000)
      window.addEventListener('flutterInAppWebViewPlatformReady', ready)
    })
  }
  return hasEvenHost() ? waitForEvenAppBridge() : null
}

const compactAmount = new Intl.NumberFormat('en-CA', { notation: 'compact', maximumFractionDigits: 1 })
function displayMoney(cents: number) {
  return cents >= 10_000_000 ? `$${compactAmount.format(cents / 100)}` : money(cents)
}

export function glassesText(summary: Summary) {
  const { budget, spent, remaining, ratio, byCategory } = summary
  const filled = Math.min(8, Math.round((ratio ?? 0) * 8))
  const gauge = '━'.repeat(filled) + '─'.repeat(8 - filled)
  const balance = remaining === null ? 'Set budget on phone'
    : `${displayMoney(Math.abs(remaining))} ${remaining < 0 ? 'over budget' : 'remaining'}`
  return {
    budget: [
      'MONTHLY BUDGET', ...(balance.length > 18 ? [] : ['']), balance, gauge,
      ratio === null ? 'No budget set' : `${Math.round(ratio * 100)}% spent`,
      `${displayMoney(spent)} spent`, budget === null ? '' : `of ${displayMoney(budget)}`,
    ].join('\n'),
    categories: ['SPENDING BY CATEGORY', ...Array.from(byCategory, ([name, cents]) => (
      `${name === 'Transportation' ? 'Transport' : name}: ${displayMoney(cents)}`
    ))].join('\n'),
  }
}

export function glassesDashboard(bridge: EvenAppBridge, onStatus: (status: string) => void) {
  let started = false
  let closed = false
  let pending: ReturnType<typeof glassesText> | undefined
  let sending = false
  const unsubscribe = bridge.onEvenHubEvent(event => {
    const system = event.sysEvent?.eventType
    const text = event.textEvent?.eventType
    if (system === OsEventTypeList.SYSTEM_EXIT_EVENT || system === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
      closed = true
      unsubscribe()
      onStatus('Glasses display closed')
    } else if (started && (system === OsEventTypeList.DOUBLE_CLICK_EVENT || text === OsEventTypeList.DOUBLE_CLICK_EVENT)) {
      void bridge.shutDownPageContainer(1).catch(() => onStatus('Could not open exit confirmation'))
    }
  })

  async function send() {
    sending = true
    try {
      while (!closed && pending) {
        const next = pending
        pending = undefined
        try {
          if (started) {
            const left = await bridge.textContainerUpgrade(new TextContainerUpgrade({
              containerID: budget.containerID, containerName: budget.containerName, content: next.budget,
            }))
            if (closed) return
            const right = await bridge.textContainerUpgrade(new TextContainerUpgrade({
              containerID: category.containerID, containerName: category.containerName, content: next.categories,
            }))
            if (!left || !right) throw new Error('Glasses update failed')
          } else {
            const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
              containerTotalNum: 3,
              textObject: [
                new TextContainerProperty({ ...header, paddingLength: 4, content: 'BUDGET APP', isEventCapture: 0 }),
                new TextContainerProperty({ ...budget, paddingLength: 4, content: next.budget, isEventCapture: 1 }),
                new TextContainerProperty({ ...category, paddingLength: 4, content: next.categories, isEventCapture: 0 }),
              ],
            }))
            if (result !== 0) throw new Error(`Glasses startup failed (${result})`)
            started = true
          }
          if (!closed) onStatus('Glasses display active')
        } catch {
          if (!closed) onStatus('Glasses display unavailable')
        }
      }
    } finally {
      sending = false
    }
  }

  return {
    render(summary: Summary) {
      if (closed) return
      pending = glassesText(summary)
      if (!sending) void send()
    },
  }
}
