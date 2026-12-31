import assert from 'node:assert/strict'
import test from 'node:test'
import { daysLeftInMonth, daysLeftLabel } from '../src/budget.ts'
import { describe, understand } from '../voice/parse.ts'

const at = (year, month, day) => new Date(year, month - 1, day, 12)

test('days left is inclusive of today', () => {
  assert.equal(daysLeftInMonth(at(2027, 1, 28)), 4)
  assert.equal(daysLeftLabel(at(2027, 1, 28)), '4 days to go')
  assert.equal(daysLeftInMonth(at(2027, 1, 3)), 29)
})

test('month boundaries and leap years', () => {
  assert.equal(daysLeftLabel(at(2027, 1, 31)), 'last day')
  assert.equal(daysLeftInMonth(at(2028, 2, 28)), 2)
  assert.equal(daysLeftLabel(at(2028, 2, 29)), 'last day')
  assert.equal(daysLeftInMonth(at(2027, 4, 30)), 1)
})

test('voice remaining and afford replies include days left', () => {
  const date = at(2027, 1, 28)
  assert.equal(
    describe('Dining', { limit: true, remaining: 4200 }, date),
    'Dining has $42 left, with 4 days to go.',
  )
  assert.deepEqual(
    understand('can I afford 5 dollars of dining', { Dining: { limit: true, remaining: 4200 } }, {}, date),
    { type: 'say', text: "Yes. You'd have $37 left for Dining, with 4 days to go." },
  )
  assert.equal(
    describe('Dining', { limit: true, remaining: 4200 }, at(2027, 1, 31)),
    'Dining has $42 left, on the last day of the month.',
  )
})
