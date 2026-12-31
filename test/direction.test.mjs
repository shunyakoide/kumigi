import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, revision } from '../src/direction.mjs'
import { readFileSync } from 'node:fs'
import { decide } from '../src/policy.mjs'
const { direction, proposal, project } = JSON.parse(
  readFileSync(new URL('../examples/alpha.json', import.meta.url)),
)
test('unsettled intent, owner-only decisions and excluded proposals cannot start', () => {
  const check = (patch) => assess(project, direction, { ...proposal, ...patch })
  assert.equal(check({}).status, 'ready')
  assert.equal(assess(project, { ...direction, approved: false }, proposal).status, 'owner')
  assert.equal(assess('other', direction, proposal).status, 'owner')
  assert.equal(assess(project, { ...direction, problem: '' }, proposal).status, 'owner')
  assert.equal(check({ goal: 'unknown' }).status, 'owner')
  assert.equal(check({ topics: direction.excludes }).status, 'outside')
  assert.equal(check({ principles: {} }).status, 'owner')
  assert.equal(check({ principles: { ...proposal.principles, accuracy: 'conflict' } }).status, 'owner')
})
test('new ideas need measurements, established improvements can reuse matching tests', () => {
  assert.equal(assess(project, direction, { ...proposal, kind: 'new' }).status, 'research')
  const trial = {
    ...proposal,
    kind: 'new',
    evidence: { type: 'measurement', metric: 'correct-sums', value: 100, source: 'lab' },
  }
  assert.equal(assess(project, direction, trial).status, 'ready')
  for (const bad of [{ value: 99 }, { value: null }, { metric: 'throughput' }, { source: '' }]) {
    assert.equal(
      assess(project, direction, { ...trial, evidence: { ...trial.evidence, ...bad } }).status,
      'research',
    )
  }
})
test('changing direction invalidates earlier evidence before integration', () => {
  const input = JSON.parse(readFileSync(new URL('../examples/alpha.json', import.meta.url)))
  const { proposal, ...config } = input
  const old = revision(direction)
  assert.notEqual(old, revision({ ...direction, problem: 'New goal' }))
  assert.equal(decide(config, { proposal, directionRevision: 'obsolete' }), 'direction-changed')
  assert.equal(
    decide(config, { proposal: { ...proposal, goal: 'unknown' }, directionRevision: old }),
    'owner',
  )
})
