export const categories = ['Groceries', 'Dining', 'Shopping', 'Utilities', 'Transport', 'Other'] as const
export type Category = typeof categories[number]

export interface Expense {
  id: string
  category: Category
  cents: number
  date: string
  note: string
}

export type Limits = Partial<Record<Category, number>>

export interface BudgetData {
  version: 2
  limits: Record<string, Limits>
  expenses: Expense[]
}

const maxCents = 99_999_999
const currency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
const wholeCurrency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
const monthFormat = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' })

export const emptyBudget = (): BudgetData => ({ version: 2, limits: {}, expenses: [] })
export const money = (cents: number) => (cents % 100 === 0 ? wholeCurrency : currency).format(cents / 100)
export const amountInput = (cents: number) => (cents / 100).toFixed(2)
export const monthLabel = (month: string) => monthFormat.format(new Date(`${month}-01T12:00:00`))
export const dayLabel = (date: string) => dayFormat.format(new Date(`${date}T12:00:00`))

export function localDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

// Inclusive of today: on Jan 28 there are 4 days to go (28th-31st), so "$42 left" can be judged against time left.
export function daysLeftInMonth(date = new Date()) {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  return lastDay - date.getDate() + 1
}

export function daysLeftLabel(date = new Date()) {
  const days = daysLeftInMonth(date)
  return days === 1 ? 'last day' : `${days} days to go`
}

export function daysLeftSentence(date = new Date()) {
  return daysLeftInMonth(date) === 1 ? 'on the last day of the month' : `with ${daysLeftLabel(date)}`
}

export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !isMonth(value.slice(0, 7))) return false
  const date = new Date(`${value}T12:00:00`)
  return !Number.isNaN(date.getTime()) && localDate(date) === value
}

export function isCategory(value: unknown): value is Category {
  return categories.some(category => category === value)
}

function isAmount(cents: unknown): cents is number {
  return typeof cents === 'number' && Number.isInteger(cents) && cents > 0 && cents <= maxCents
}

export function parseAmount(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  const match = /^(\d{0,6})(?:\.(\d{1,2}))?$/.exec(normalized)
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return isAmount(cents) ? cents : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isExpense(value: unknown): value is Expense {
  return isRecord(value) && typeof value.id === 'string' && value.id.length > 0
    && isCategory(value.category) && isAmount(value.cents) && isDate(value.date)
    && typeof value.note === 'string' && value.note.length <= 80
}

function isLimits(value: unknown): value is Limits {
  return isRecord(value) && Object.entries(value).every(([name, cents]) => isCategory(name) && isAmount(cents))
}

function areExpenses(value: unknown): value is Expense[] {
  return Array.isArray(value) && value.every(isExpense)
    && new Set(value.map(expense => expense.id)).size === value.length
}

export function readBudget(raw: string | null): BudgetData {
  if (!raw) return emptyBudget()
  const value: unknown = JSON.parse(raw)
  if (!isRecord(value) || value.version !== 2 || !isRecord(value.limits)
    || !Object.entries(value.limits).every(([month, limits]) => isMonth(month) && isLimits(limits))
    || !areExpenses(value.expenses)) {
    throw new Error('Invalid saved budget')
  }
  return { version: 2, limits: value.limits as Record<string, Limits>, expenses: value.expenses }
}

// Version 1 had one total per month, which can't be split into category limits, so only expenses carry over.
export function readVersion1(raw: string | null): BudgetData {
  if (!raw) return emptyBudget()
  const value: unknown = JSON.parse(raw)
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.expenses)) throw new Error('Invalid saved budget')
  const expenses: unknown = value.expenses.map((expense: unknown) => {
    if (!isRecord(expense)) return expense
    if (expense.category === 'Transportation') return { ...expense, category: 'Transport' }
    if (expense.category === 'Entertainment') return { ...expense, category: 'Other', note: expense.note || 'Entertainment' }
    return expense
  })
  if (!areExpenses(expenses)) throw new Error('Invalid saved budget')
  return { ...emptyBudget(), expenses }
}

export function newExpenseId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

// A month without its own limits uses the most recent earlier ones.
export function limitsFor(data: BudgetData, month: string): Limits {
  const latest = Object.keys(data.limits).filter(key => key <= month).sort().at(-1)
  return latest === undefined ? {} : data.limits[latest]
}

export function summarize(data: BudgetData, month: string) {
  const limits = limitsFor(data, month)
  const expenses = data.expenses.filter(expense => expense.date.startsWith(month))
    .reverse().sort((a, b) => b.date.localeCompare(a.date))
  const byCategory = categories.map(name => {
    const limit = limits[name] ?? null
    const spent = expenses.reduce((sum, expense) => expense.category === name ? sum + expense.cents : sum, 0)
    return { name, limit, spent, remaining: limit === null ? null : limit - spent,
      ratio: limit === null ? null : spent / limit }
  })
  const spent = byCategory.reduce((sum, item) => sum + item.spent, 0)
  const budget = byCategory.reduce((sum, item) => sum + (item.limit ?? 0), 0) || null
  return { month, budget, spent, remaining: budget === null ? null : budget - spent,
    ratio: budget === null ? null : spent / budget, byCategory, expenses }
}

export type Summary = ReturnType<typeof summarize>
export type CategorySummary = Summary['byCategory'][number]
