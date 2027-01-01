import assert from 'node:assert/strict'
import test from 'node:test'
import { reviewCycle } from '../src/review.mjs'

const scope = {
  project: 'alpha', issue: 41, base: 'a'.repeat(40), directionRevision: 'd'.repeat(64),
  check: 'sum', conditions: '2+3',
}
const handoff = { ...scope, beforeHead: 'b'.repeat(40), afterHead: 'c'.repeat(40) }
const proof = {
  ...scope,
  before: { head: handoff.beforeHead, inputs: [2, 3], result: 'sum-mismatch' },
  after: { head: handoff.afterHead, inputs: [2, 3], result: 'pass' },
}
const run = (comparison, collect, main = () => scope.base) =>
  reviewCycle({ handoff, comparison, collect, main })

test('only a missing observation can trigger a single supplement', () => {
  let calls = 0
  const done = run(null, () => { calls++; return proof })
  assert.equal(calls, 1)
  assert.deepEqual(done.reviewAttempts, ['review-evidence-needed', 'pass'])
  assert.equal(done.verdict, 'pass')
  assert.deepEqual(run(proof, assert.fail).reviewAttempts, ['pass'])
  const held = run(null, () => { calls++; return null })
  assert.equal(calls, 2)
  assert.equal(held.verdict, 'review-evidence-needed')
  assert.equal(held.reviewAttempts.length, 2)
})

test('wrong scope, incomplete proof and failed controls never start a retry or pass', () => {
  for (const patch of [
    { project: 'beta' }, { issue: 42 }, { check: 'schema' }, { conditions: '1+4' },
    { directionRevision: 'f'.repeat(64) }, { base: handoff.afterHead },
    { before: null }, { after: null }, { before: { ...proof.before, result: 'pass' } },
    { after: { ...proof.after, head: handoff.beforeHead } },
    { after: { ...proof.after, result: 'sum-mismatch' } },
  ]) {
    assert.equal(run({ ...proof, ...patch }, assert.fail).verdict, 'review-evidence-needed')
  }
})

test('check main before and after collecting evidence', () => {
  let base = scope.base
  const collect = () => { base = handoff.beforeHead; return proof }
  assert.equal(run(null, collect, () => base).verdict, 'stale-base')
  assert.equal(run(null, assert.fail, () => base).verdict, 'stale-base')
})

test('inconsistent arithmetic inputs cannot be hidden by a matching conditions label', () => {
  const wrong = { ...proof, after: { ...proof.after, inputs: [1, 4] } }
  assert.equal(run(wrong, assert.fail).verdict, 'review-evidence-needed')
  assert.equal(run(null, () => wrong).verdict, 'review-evidence-needed')
})
