export const categories = ['Groceries', 'Dining', 'Entertainment', 'Utilities', 'Transportation', 'Other'] as const
export type Category = typeof categories[number]

export interface Expense {
  id: string
  category: Category
  cents: number
  date: string
  note: string
}

export interface BudgetData {
  version: 1
  budgets: Record<string, number>
  expenses: Expense[]
}

const maxCents = 99_999_999
const currency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
const wholeCurrency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
const monthFormat = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' })

export const emptyBudget = (): BudgetData => ({ version: 1, budgets: {}, expenses: [] })
export const money = (cents: number) => (cents % 100 === 0 ? wholeCurrency : currency).format(cents / 100)
export const amountInput = (cents: number) => (cents / 100).toFixed(2)
export const monthLabel = (month: string) => monthFormat.format(new Date(`${month}-01T12:00:00`))
export const dayLabel = (date: string) => dayFormat.format(new Date(`${date}T12:00:00`))

export function localDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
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

export function readBudget(raw: string | null): BudgetData {
  if (!raw) return emptyBudget()
  const value: unknown = JSON.parse(raw)
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.budgets)
    || !Object.entries(value.budgets).every(([month, cents]) => isMonth(month) && isAmount(cents))
    || !Array.isArray(value.expenses) || !value.expenses.every(isExpense)
    || new Set(value.expenses.map(expense => expense.id)).size !== value.expenses.length) {
    throw new Error('Invalid saved budget')
  }
  return { version: 1, budgets: value.budgets as Record<string, number>, expenses: value.expenses }
}

export function newExpenseId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function summarize(data: BudgetData, month: string) {
  const budget = data.budgets[month] ?? null
  const expenses = data.expenses.filter(expense => expense.date.startsWith(month))
    .reverse().sort((a, b) => b.date.localeCompare(a.date))
  const byCategory = new Map<Category, number>(categories.map(category => [category, 0]))
  let spent = 0
  for (const expense of expenses) {
    spent += expense.cents
    byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + expense.cents)
  }
  return { budget, spent, remaining: budget === null ? null : budget - spent,
    ratio: budget === null ? null : spent / budget, byCategory, expenses }
}

export type Summary = ReturnType<typeof summarize>
