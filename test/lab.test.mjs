import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runLab } from '../src/lab.mjs'

test('ten tickets run unattended in isolated local Git repositories', () => {
  const r = runLab()
  assert.equal(r.passed, 10)
  assert.equal(r.integrated, 4)
  assert.equal(r.held, 5)
  assert.equal(r.duplicates, 1)
  assert.deepEqual(
    r.cases.map((x) => x.outcome),
    [
      'integrated',
      'ci-failed',
      'changes-requested',
      'conflict',
      'approval-needed',
      'stale-review',
      'integrated',
      'duplicate',
      'integrated',
      'integrated',
    ],
  )
  assert.equal(r.cases[6].recovered, true)
  assert.equal(r.cases[8].attempt, 2)
  assert.deepEqual(r.commits, { alpha: 3, beta: 1 })
  assert.equal(r.cases[9].issue, r.cases[0].issue)
  assert.notEqual(r.cases[9].project, r.cases[0].project)
  assert.equal(r.cases[7].created, 0)
  assert.ok(r.cases.every((c) => c.created === (c.outcome === 'integrated' ? 1 : 0)))
})
test('a fresh run has no prior state', () => assert.deepEqual(runLab(), runLab()))
