import assert from 'node:assert/strict'
import test from 'node:test'
import { answerSignal } from '../t3/question-relay.mjs'

test('only an allowed choice for an open question produces a stable, scoped signal', () => {
  const target = { runId: 'lab-run', wait: 'decision' }
  const question = { choices: ['Proceed', 'Hold'], target }

  assert.equal(answerSignal(question, 'Proceed', false), null)
  assert.equal(answerSignal(question, 'Unknown', true), null)
  const expected = [target, { choice: 'Hold' }, { id: 'lab-run/decision/chat' }]
  assert.deepEqual(answerSignal(question, 'Hold', true), expected)
  assert.deepEqual(answerSignal(question, 'Hold', true), expected)
})
