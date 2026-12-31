import { categories, daysLeftSentence, money, type Category } from '../src/budget.ts'

export type Balance = { limit: boolean, remaining: number }
export type Balances = Partial<Record<Category, Balance>>
export type Draft = { cents?: number, category?: Category, note?: string }
export type Reply =
  | { type: 'say', text: string, draft?: Draft }
  | { type: 'add', cents: number, category: Category, note: string }
  | { type: 'undo' }

const keywords: Record<Category, string[]> = {
  Groceries: ['groceries', 'grocery', 'supermarket', 'costco', 'walmart', 'superstore', 'save on foods', 'milk', 'fruit', 'vegetables'],
  Dining: ['dining', 'restaurant', 'coffee', 'cafe', 'starbucks', 'tim hortons', 'breakfast', 'lunch', 'dinner', 'pizza', 'burger', 'takeout', 'eating out', 'snack'],
  Shopping: ['shopping', 'amazon', 'clothes', 'shoes', 'shirt', 'jacket', 'headphones', 'gift', 'gadget'],
  Utilities: ['utilities', 'utility', 'gas bill', 'phone bill', 'hydro', 'electricity', 'internet', 'water bill', 'heating'],
  Transport: ['transport', 'transportation', 'gas', 'fuel', 'uber', 'lyft', 'taxi', 'bus', 'train', 'skytrain', 'transit', 'parking', 'compass'],
  Other: ['other', 'miscellaneous'],
}
const keywordList = categories
  .flatMap(category => keywords[category].map(word => ({ category, word })))
  .sort((a, b) => b.word.length - a.word.length)

const small = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const tens = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

// "twenty five" is 25, "one hundred and fifty" is 150, and "twelve fifty" is 12.50.
function wordsToDigits(text: string) {
  const word = `(?:${[...small, ...tens, 'hundred'].join('|')})`
  return text.replace(new RegExp(`\\b${word}(?:[\\s-]+(?:and[\\s-]+)?${word})*\\b`, 'g'), phrase => {
    let total = 0
    let cents = ''
    for (const part of phrase.split(/[\s-]+/)) {
      if (part === 'and') continue
      const ten = tens.indexOf(part)
      const unit = small.indexOf(part)
      if (part === 'hundred') total = Math.max(1, total) * 100
      else if (cents) { if (unit > 0 && unit < 10) cents = String(Number(cents) + unit) }
      else if (ten >= 0 && total % 100 !== 0) cents = String((ten + 2) * 10)
      else if (ten >= 0) total += (ten + 2) * 10
      else total += unit
    }
    return cents ? `${total}.${cents}` : String(total)
  })
}

export function findAmount(raw: string): number | undefined {
  const text = wordsToDigits(raw.toLowerCase()).replace(/(\d),(?=\d{3}\b)/g, '$1')
  const split = /(\d+)\s*(?:dollars?|bucks?)\s*(?:and\s*)?(\d{1,2})\s*cents?/.exec(text)
  if (split) return valid(Number(split[1]) * 100 + Number(split[2]))
  const cents = /(\d{1,2})\s*cents?\b/.exec(text)
  if (cents) return valid(Number(cents[1]))
  const number = String.raw`(\d+(?:\.\d{1,2})?)`
  const marked = new RegExp(String.raw`\$\s*${number}|${number}\s*(?:dollars?|bucks?|cad)\b`).exec(text)
  const plain = [...text.matchAll(new RegExp(String.raw`\b${number}\b`, 'g'))].at(-1)
  const found = marked ? marked[1] ?? marked[2] : plain?.[1]
  return found === undefined ? undefined : valid(Math.round(Number(found) * 100))
}

function valid(cents: number) {
  return cents > 0 && cents <= 99_999_999 ? cents : undefined
}

export function findCategory(raw: string) {
  const text = raw.toLowerCase()
  const match = keywordList.find(({ word }) => new RegExp(`\\b${word}s?\\b`).test(text))
  if (!match) return undefined
  const isName = match.word === match.category.toLowerCase()
    || ['grocery', 'utility', 'transportation', 'miscellaneous'].includes(match.word)
  return { category: match.category, note: isName ? '' : match.word[0].toUpperCase() + match.word.slice(1) }
}

export function describe(category: Category, balance: Balance | undefined, date = new Date()) {
  if (!balance) return ''
  if (!balance.limit) return `${category} has no limit.`
  return balance.remaining < 0
    ? `${category} is ${money(-balance.remaining)} over, ${daysLeftSentence(date)}.`
    : `${category} has ${money(balance.remaining)} left, ${daysLeftSentence(date)}.`
}

const openApp = 'Open Bitanry Budget once so I can see your budget.'
const help = 'Try "add 12 dollars for lunch", "can I afford 89 dollars of shopping", or "how much is left for dining".'

export function understand(message: string, balances: Balances, draft: Draft = {}, date = new Date()): Reply {
  const text = message.toLowerCase().replace(/[’]/g, "'")
  const amount = findAmount(text)
  const match = findCategory(text)
  const known = Object.keys(balances).length > 0

  if (/\b(undo|(?:cancel|delete|remove) (?:that|it|last|the last))\b/.test(text)) return { type: 'undo' }

  if (/\b(afford|can i (?:buy|spend|get)|should i (?:buy|spend|get)|enough)\b/.test(text)) {
    if (!known) return { type: 'say', text: openApp }
    if (!amount) return { type: 'say', text: 'How much is it? Say "can I afford 89 dollars of shopping".' }
    const category = match?.category ?? 'Shopping'
    const balance = balances[category]
    if (!balance?.limit) return { type: 'say', text: `${category} has no limit, so I can't tell.` }
    const after = balance.remaining - amount
    return { type: 'say', text: after < 0
      ? `No. ${describe(category, balance, date)} You'd be ${money(-after)} over.`
      : `Yes. You'd have ${money(after)} left for ${category}, ${daysLeftSentence(date)}.` }
  }

  if (/\b(how much|what's left|what is left|left|remaining|balance|status)\b/.test(text) && !amount) {
    if (!known) return { type: 'say', text: openApp }
    if (match) return { type: 'say', text: describe(match.category, balances[match.category], date) }
    return { type: 'say', text: categories.map(name => describe(name, balances[name], date)).filter(Boolean).join('\n') }
  }

  const wantsToAdd = /\b(add|spent|spend|paid|pay|bought|cost|log|record|put)\b/.test(text)
  const answering = draft.cents !== undefined || draft.category !== undefined
  if (!wantsToAdd && !answering && !(amount && match)) return { type: 'say', text: help }
  const cents = amount ?? draft.cents
  const category = match?.category ?? draft.category
  const note = match?.note || draft.note || ''
  if (cents && category) return { type: 'add', cents, category, note }
  if (cents) return { type: 'say', text: `${money(cents)} for what? ${categories.join(', ')}?`, draft: { cents } }
  if (category) return { type: 'say', text: `How much for ${category}?`, draft: { category, note } }
  return { type: 'say', text: help }
}
