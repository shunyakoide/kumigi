import { readFileSync } from 'node:fs'
import { revision } from '../src/direction.mjs'
const example = JSON.parse(readFileSync(new URL('../examples/alpha.json', import.meta.url)))
const direction = { ...example.direction, project: 'demo' }
const proposal = { ...example.proposal, project: 'demo' }
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decide, policy } from '../src/policy.mjs'

const base = '1'.repeat(40),
  head = '2'.repeat(40)
const rules = {
  direction,
  project: 'demo',
  checks: ['build', 'unit'],
  allowed: ['lib/'],
  approval: 'required',
}
function evidence() {
  const scope = { directionRevision: revision(direction), project: 'demo', issue: 1, base, head }
  return {
    ...scope,
    proposal,
    open: true,
    ready: true,
    conflict: false,
    main: base,
    paths: ['lib/demo.js'],
    author: 'builder',
    review: { ...scope, by: 'peer', verdict: 'pass' },
    approval: { ...scope, by: 'owner', verdict: 'approve' },
    checks: rules.checks.map((name) => ({ ...scope, name, result: 'success', attempt: 1 })),
    attempt: 1,
  }
}
test('only a current change with complete evidence can integrate', () => {
  const c = evidence()
  assert.equal(decide(policy(rules), c), 'integrate')
  assert.equal(decide(policy({ ...rules, approval: 'optional' }), { ...c, approval: null }), 'integrate')
})
test('invalid configuration cannot silently relax a gate', () => {
  for (const patch of [
    { checks: [] },
    { checks: ['lint', 'lint'] },
    { allowed: ['../'] },
    { allowed: ['/'] },
    { approval: 'yes' },
    { project: '../example' },
    { skip: true },
  ]) {
    assert.throws(() => policy({ ...rules, ...patch }))
  }
})
test('each evidence source must match project, issue, base and head', () => {
  for (const key of ['review', 'approval', 'checks']) {
    for (const field of ['project', 'issue', 'base', 'head', 'directionRevision']) {
      const c = evidence()
      const record = key === 'checks' ? c.checks[0] : c[key]
      record[field] = field === 'issue' ? 2 : '3'.repeat(40)
      assert.notEqual(decide(policy(rules), c), 'integrate', key + ' ' + field)
    }
  }
})
test('missing fields, stale CI and changed scope fail closed', () => {
  const c = evidence()
  for (const patch of [
    { main: head },
    { issue: 0 },
    { head: base },
    { ready: false },
    { conflict: true },
    { review: null },
    { author: '' },
    { review: { ...c.review, by: c.author } },
    { approval: { ...c.approval, verdict: 'deny' } },
    { approval: null },
    { checks: [] },
    { checks: [c.checks[0], c.checks[0]] },
    { checks: [...c.checks, { ...c.checks[0], result: 'failure' }] },
    { checks: [...c.checks, { ...c.checks[0], name: 'extra', result: 'failure' }] },
    { attempt: 2 },
    { paths: [] },
    { paths: ['lib/../private'] },
    { paths: ['lib-old/file'] },
    { paths: ['lib/file', 'admin/config'] },
  ]) {
    assert.notEqual(decide(policy(rules), { ...c, ...patch }), 'integrate', JSON.stringify(patch))
  }
})
test('a retry requires a new complete CI attempt', () => {
  const c = evidence()
  const previous = structuredClone(c.checks)
  c.checks[0].result = 'failure'
  assert.equal(decide(policy(rules), c), 'ci-failed')
  c.attempt++
  c.checks = [{ ...previous[0], attempt: 2 }, previous[1]]
  assert.equal(decide(policy(rules), c), 'ci-incomplete')
  c.checks[1].attempt = 2
  assert.equal(decide(policy(rules), c), 'integrate')
})

test('omitting project direction never permits a merge', () => {
  const { direction, ...missing } = rules
  assert.equal(decide(missing, evidence()), 'owner')
})
