/// <reference types="vite/client" />
import {
  amountInput, categories, dayLabel, daysLeftLabel, emptyBudget, isCategory, isDate, isMonth, localDate,
  money, monthLabel, newExpenseId, parseAmount, readBudget, readVersion1, summarize,
  type BudgetData, type Category, type CategorySummary, type Expense, type Limits, type Summary,
} from './budget'
import { findEvenBridge, glassesDashboard, withTimeout } from './glasses'
import { syncVoice, type Balances, type VoiceEntry } from './voice'
import './style.css'

declare const __APP_VERSION__: string
const storageKey = 'budget-app.v2'
const oldStorageKey = 'budget-app.v1'
const voiceKey = 'budget-app.voice'
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const month = element<HTMLInputElement>('month')
const budgetForm = element<HTMLFormElement>('budget-form')
const expenseForm = element<HTMLFormElement>('expense-form')
const limitInputs = new Map<Category, HTMLInputElement>()
const amount = element<HTMLInputElement>('amount')
const category = element<HTMLSelectElement>('category')
const date = element<HTMLInputElement>('date')
const note = element<HTMLInputElement>('note')
const expenses = element<HTMLUListElement>('expenses')
const message = element<HTMLParagraphElement>('message')
let currentMonth = localDate().slice(0, 7)
let selectedMonth = currentMonth
let data = emptyBudget()
let editing: string | undefined
let ready = false
let saving = false
let display: ReturnType<typeof glassesDashboard> | undefined
let saveData: (next: BudgetData) => Promise<void>

function status(text: string, error = false) {
  message.textContent = text
  message.classList.toggle('error', error)
  message.hidden = false
}

function setControls() {
  const disabled = !ready || saving
  month.disabled = disabled
  budgetForm.querySelector('fieldset')!.disabled = disabled
  expenseForm.querySelector('fieldset')!.disabled = disabled
  expenses.querySelectorAll('button').forEach(button => { button.disabled = disabled })
}

function resetExpense() {
  editing = undefined
  expenseForm.reset()
  date.value = selectedMonth === currentMonth ? localDate() : `${selectedMonth}-01`
  element('expense-title').textContent = 'Add expense'
  element('save-expense').textContent = 'Add expense'
  element('cancel-edit').hidden = true
}

function editExpense(expense: Expense) {
  editing = expense.id
  amount.value = amountInput(expense.cents)
  category.value = expense.category
  date.value = expense.date
  note.value = expense.note
  element('expense-title').textContent = 'Edit expense'
  element('save-expense').textContent = 'Save expense'
  element('cancel-edit').hidden = false
  amount.focus()
}

function renderExpenses(summary: Summary) {
  const empty = element('empty')
  empty.textContent = 'No expenses for this month.'
  empty.hidden = summary.expenses.length > 0
  element('expense-count').textContent = `${summary.expenses.length} ${summary.expenses.length === 1 ? 'entry' : 'entries'}`
  expenses.replaceChildren(...summary.expenses.map(expense => {
    const row = document.createElement('li')
    const description = document.createElement('div')
    const title = document.createElement('strong')
    title.textContent = expense.note || expense.category
    const detail = document.createElement('span')
    detail.className = 'expense-detail'
    detail.textContent = expense.note ? `${expense.category} · ${dayLabel(expense.date)}` : dayLabel(expense.date)
    description.append(title, detail)

    const amountLabel = document.createElement('strong')
    amountLabel.className = 'expense-amount'
    amountLabel.textContent = money(expense.cents)
    const actions = document.createElement('div')
    actions.className = 'row-actions'
    for (const [label, action] of [
      ['Edit', () => editExpense(expense)],
      ['Delete', () => {
        if (!window.confirm(`Delete the ${money(expense.cents)} ${expense.category.toLowerCase()} expense?`)) return
        void commit({ ...data, expenses: data.expenses.filter(item => item.id !== expense.id) }, 'Expense deleted.', () => {
          if (editing === expense.id) resetExpense()
        })
      }],
    ] as const) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'secondary'
      button.textContent = label
      button.setAttribute('aria-label', `${label} ${money(expense.cents)} ${expense.category} expense on ${dayLabel(expense.date)}`)
      button.addEventListener('click', action)
      actions.append(button)
    }
    row.append(description, amountLabel, actions)
    return row
  }))
}

function balanceText({ spent, remaining }: CategorySummary) {
  if (remaining === null) return `${money(spent)} spent`
  return `${money(Math.abs(remaining))} ${remaining < 0 ? 'over' : 'left'}`
}

function renderPhone() {
  const summary = summarize(data, selectedMonth)
  const { budget, remaining, spent, ratio, byCategory } = summary
  const balance = element('balance')
  balance.textContent = remaining === null ? '—' : money(Math.abs(remaining))
  balance.classList.toggle('over', remaining !== null && remaining < 0)
  element('balance-label').textContent = remaining === null ? 'No limits set'
    : `${remaining < 0 ? 'Over budget' : 'Left in total'}${selectedMonth === currentMonth ? ` · ${daysLeftLabel()}` : ''}`
  element('usage').hidden = ratio === null
  element<HTMLProgressElement>('progress').value = Math.min(100, (ratio ?? 0) * 100)
  element('percent').textContent = `${Math.round((ratio ?? 0) * 100)}% spent`
  element('spending').textContent = budget === null ? `${money(spent)} spent` : `${money(spent)} spent of ${money(budget)}`
  element('budget-month').textContent = monthLabel(selectedMonth)
  element('categories').replaceChildren(...byCategory.map(item => {
    limitInputs.get(item.name)!.value = item.limit === null ? '' : amountInput(item.limit)
    const row = document.createElement('div')
    const label = document.createElement('dt')
    label.textContent = item.name
    const value = document.createElement('dd')
    value.textContent = balanceText(item)
    value.classList.toggle('over', item.remaining !== null && item.remaining < 0)
    row.append(label, value)
    if (item.ratio !== null && item.limit !== null) {
      const bar = document.createElement('progress')
      bar.max = 100
      bar.value = Math.min(100, item.ratio * 100)
      bar.setAttribute('aria-label', `${item.name}: ${money(item.spent)} spent of ${money(item.limit)}`)
      const cell = document.createElement('dd')
      cell.className = 'bar'
      cell.append(bar)
      row.append(cell)
    }
    return row
  }))
  renderExpenses(summary)
  setControls()
}

function refreshDate() {
  const today = localDate()
  const next = today.slice(0, 7)
  month.max = next
  date.max = today
  if (next === currentMonth) return
  const followingCurrent = selectedMonth === currentMonth
  currentMonth = next
  if (followingCurrent) {
    selectedMonth = next
    month.value = selectedMonth
    resetExpense()
    renderPhone()
  }
  display?.render(summarize(data, currentMonth))
}

async function commit(next: BudgetData, confirmation: string, afterSave?: () => void) {
  if (!ready || saving) return false
  saving = true
  setControls()
  try {
    await saveData(next)
    data = next
  } catch {
    status('Could not save your changes. Try again.', true)
    return false
  } finally {
    saving = false
    setControls()
  }
  afterSave?.()
  renderPhone()
  display?.render(summarize(data, currentMonth))
  status(confirmation)
  return true
}

async function addFromGlasses(category: Category, cents: number) {
  // Wait for a save that's already running, such as a voice expense.
  while (saving) await new Promise(resolve => window.setTimeout(resolve, 100))
  refreshDate()
  const expense = { id: newExpenseId(), category, cents, date: localDate(), note: '' }
  return commit({ ...data, expenses: [...data.expenses, expense] }, `${money(cents)} added to ${category} from your glasses.`)
}

function balances() {
  const result: Balances = {}
  for (const { name, limit, spent, remaining } of summarize(data, currentMonth).byCategory) {
    result[name] = { limit: limit !== null, remaining: remaining ?? -spent }
  }
  return { month: currentMonth, balances: result }
}

function applyVoice(entries: VoiceEntry[]) {
  let next = data.expenses
  for (const { type, expense } of entries) {
    next = next.filter(item => item.id !== expense.id)
    if (type === 'add') next = [...next, expense]
  }
  return commit({ ...data, expenses: next }, 'Updated by voice.', () => {
    if (editing && !next.some(item => item.id === editing)) resetExpense()
  })
}

month.addEventListener('change', () => {
  if (!isMonth(month.value) || month.value > currentMonth) {
    month.value = selectedMonth
    return
  }
  selectedMonth = month.value
  message.hidden = true
  resetExpense()
  renderPhone()
})

budgetForm.addEventListener('submit', event => {
  event.preventDefault()
  const limits: Limits = {}
  for (const [name, input] of limitInputs) {
    if (!input.value.trim()) continue
    const cents = parseAmount(input.value)
    if (cents === null) {
      status(`Enter an amount for ${name} between $0.01 and $999,999.99, or leave it blank.`, true)
      input.focus()
      return
    }
    limits[name] = cents
  }
  void commit({ ...data, limits: { ...data.limits, [selectedMonth]: limits } }, 'Limits saved.')
})

expenseForm.addEventListener('submit', event => {
  event.preventDefault()
  const cents = parseAmount(amount.value)
  if (cents === null) {
    status('Enter an amount between $0.01 and $999,999.99, with up to two decimal places.', true)
    amount.focus()
    return
  }
  if (!isCategory(category.value) || !isDate(date.value) || date.value > localDate()) {
    status('Choose a category and a date no later than today.', true)
    return
  }
  const expense = { id: editing ?? newExpenseId(), category: category.value, cents, date: date.value, note: note.value.trim() }
  const updated = editing ? data.expenses.map(item => item.id === editing ? expense : item) : [...data.expenses, expense]
  void commit({ ...data, expenses: updated }, editing ? 'Expense updated.' : 'Expense added.', () => {
    selectedMonth = expense.date.slice(0, 7)
    month.value = selectedMonth
    resetExpense()
  })
})

element('cancel-edit').addEventListener('click', resetExpense)
element('retry').addEventListener('click', () => window.location.reload())
for (const name of categories) {
  category.add(new Option(name, name))
  const label = document.createElement('label')
  label.textContent = name
  const input = document.createElement('input')
  input.name = name
  input.inputMode = 'decimal'
  input.placeholder = 'No limit'
  label.append(input)
  element('limits').append(label)
  limitInputs.set(name, input)
}
element('version').textContent = `Version ${__APP_VERSION__}`
month.value = selectedMonth
setControls()
refreshDate()
resetExpense()

async function start() {
  const connection = element('connection')
  try {
    const bridge = await findEvenBridge()
    if (bridge) display = glassesDashboard(bridge, label => { connection.textContent = label }, addFromGlasses)
    if (bridge) {
      connection.textContent = 'Connecting to glasses…'
      const saved = await withTimeout(bridge.getLocalStorage(storageKey))
      data = saved ? readBudget(saved) : readVersion1(await withTimeout(bridge.getLocalStorage(oldStorageKey)))
      saveData = async next => {
        if (!await withTimeout(bridge.setLocalStorage(storageKey, JSON.stringify(next)))) throw new Error('Save failed')
      }
    } else {
      connection.textContent = 'Browser preview · local data'
      const saved = localStorage.getItem(storageKey)
      data = saved ? readBudget(saved) : readVersion1(localStorage.getItem(oldStorageKey))
      saveData = async next => { localStorage.setItem(storageKey, JSON.stringify(next)) }
    }
    ready = true
    refreshDate()
    renderPhone()
    display?.render(summarize(data, currentMonth))
    if (import.meta.env.DEV && bridge) {
      syncVoice(balances, () => bridge.getLocalStorage(voiceKey), cursor => bridge.setLocalStorage(voiceKey, cursor), applyVoice)
    }
    window.setInterval(refreshDate, 30_000)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDate() })
  } catch {
    display?.render(summarize(data, currentMonth), 'Could not load your budget. Reopen the app')
    connection.textContent = 'Storage unavailable'
    element('empty').textContent = 'Expenses could not be loaded.'
    element('retry').hidden = false
    status('Could not read your saved budget. Retry loading to try again.', true)
  }
}

void start()
