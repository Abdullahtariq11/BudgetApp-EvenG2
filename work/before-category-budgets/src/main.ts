import {
  amountInput, categories, dayLabel, emptyBudget, isCategory, isDate, isMonth, localDate,
  money, monthLabel, newExpenseId, parseAmount, readBudget, summarize,
  type BudgetData, type Expense, type Summary,
} from './budget'
import { findEvenBridge, glassesDashboard } from './glasses'
import './style.css'

const storageKey = 'budget-app.v1'
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const month = element<HTMLInputElement>('month')
const budgetForm = element<HTMLFormElement>('budget-form')
const expenseForm = element<HTMLFormElement>('expense-form')
const limit = element<HTMLInputElement>('limit')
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

function renderPhone() {
  const summary = summarize(data, selectedMonth)
  const { budget, remaining, spent, ratio, byCategory } = summary
  const balance = element('balance')
  balance.textContent = remaining === null ? '—' : money(Math.abs(remaining))
  balance.classList.toggle('over', remaining !== null && remaining < 0)
  element('balance-label').textContent = remaining === null ? 'No budget set' : remaining < 0 ? 'Over budget' : 'Remaining'
  element('usage').hidden = ratio === null
  element<HTMLProgressElement>('progress').value = Math.min(100, (ratio ?? 0) * 100)
  element('percent').textContent = `${Math.round((ratio ?? 0) * 100)}% spent`
  element('spending').textContent = budget === null ? `${money(spent)} spent` : `${money(spent)} spent of ${money(budget)}`
  element('budget-month').textContent = monthLabel(selectedMonth)
  limit.value = budget === null ? '' : amountInput(budget)
  element('categories').replaceChildren(...Array.from(byCategory, ([name, cents]) => {
    const row = document.createElement('div')
    const label = document.createElement('dt')
    label.textContent = name
    const value = document.createElement('dd')
    value.textContent = money(cents)
    row.append(label, value)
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
  if (!ready || saving) return
  saving = true
  setControls()
  try {
    await saveData(next)
    data = next
  } catch {
    status('Could not save your changes. Try again.', true)
    return
  } finally {
    saving = false
    setControls()
  }
  afterSave?.()
  renderPhone()
  display?.render(summarize(data, currentMonth))
  status(confirmation)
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
  const cents = parseAmount(limit.value)
  if (cents === null) {
    status('Enter a budget between $0.01 and $999,999.99, with up to two decimal places.', true)
    limit.focus()
    return
  }
  void commit({ ...data, budgets: { ...data.budgets, [selectedMonth]: cents } }, 'Monthly budget saved.')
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
for (const name of categories) category.add(new Option(name, name))
month.value = selectedMonth
setControls()
refreshDate()
resetExpense()

async function start() {
  const connection = element('connection')
  try {
    const bridge = await findEvenBridge()
    if (bridge) {
      connection.textContent = 'Connecting to glasses…'
      data = readBudget(await bridge.getLocalStorage(storageKey))
      saveData = async next => {
        if (!await bridge.setLocalStorage(storageKey, JSON.stringify(next))) throw new Error('Save failed')
      }
      display = glassesDashboard(bridge, label => { connection.textContent = label })
    } else {
      connection.textContent = 'Browser preview · local data'
      data = readBudget(localStorage.getItem(storageKey))
      saveData = async next => { localStorage.setItem(storageKey, JSON.stringify(next)) }
    }
    ready = true
    refreshDate()
    renderPhone()
    display?.render(summarize(data, currentMonth))
    window.setInterval(refreshDate, 30_000)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDate() })
  } catch {
    connection.textContent = 'Storage unavailable'
    element('empty').textContent = 'Expenses could not be loaded.'
    element('retry').hidden = false
    status('Could not read your saved budget. Retry loading to try again.', true)
  }
}

void start()
