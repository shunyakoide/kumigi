import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runLab } from '../src/lab.mjs'

const report = runLab()

test('twenty-two scenarios run unattended in isolated local Git repositories', () => {
  const r = report
  assert.equal(r.passed, 22)
  assert.equal(r.integrated, 9)
  assert.equal(r.held, 11)
  assert.equal(r.duplicates, 2)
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
      'integrated',
      'review-evidence-needed',
      'review-evidence-needed',
      'review-evidence-needed',
      'integrated',
      'review-evidence-needed',
      'integrated',
      'integrated',
      'duplicate',
      'integrated',
      'review-evidence-needed',
      'review-evidence-needed',
    ],
  )
  assert.deepEqual(r.cases[19].reviewAttempts, ['review-evidence-needed', 'pass'])
  assert.deepEqual(r.cases[20].reviewAttempts, ['review-evidence-needed', 'review-evidence-needed'])
  assert.equal(r.cases[21].comparison.conditions, null)
  assert.equal(r.cases[6].recovered, true)
  assert.equal(r.cases[8].attempt, 2)
  assert.deepEqual(r.commits, { alpha: 8, beta: 1 })
  assert.equal(r.cases[9].issue, r.cases[0].issue)
  assert.notEqual(r.cases[9].project, r.cases[0].project)
  assert.equal(r.cases[7].created, 0)
  assert.ok(r.cases.every((c) => c.created === (c.outcome === 'integrated' ? 1 : 0)))
})
test('a fresh run has no prior state', () => assert.deepEqual(runLab(), report))

test('independent review requires the targeted failure and success on the corrected head', () => {
  const { cases } = report
  const byScenario = (name) => cases.find((entry) => entry.scenario === name)
  const good = byScenario('reproduced-fix')
  assert.equal(good?.outcome, 'integrated')
  assert.equal(good.created, 1)
  assert.equal(good.comparison.before.result, 'sum-mismatch')
  assert.equal(good.comparison.after.result, 'pass')
  assert.notEqual(good.comparison.before.head, good.comparison.after.head)
  for (const name of ['passing-control', 'unavailable-control', 'still-failing']) {
    const entry = byScenario(name)
    assert.equal(entry.outcome, 'review-evidence-needed')
    assert.equal(entry.created, 0)
  }
})

test('a held review resumes only with evidence for the original comparison', () => {
  const entry = report.cases.find((item) => item.scenario === 'resume-review')
  assert.equal(entry?.outcome, 'integrated')
  assert.equal(entry.created, 1)
  assert.deepEqual(entry.reviewAttempts, ['review-evidence-needed', 'review-evidence-needed', 'pass'])
  assert.equal(entry.handoff.beforeHead, entry.comparison.before.head)
  assert.equal(entry.handoff.afterHead, entry.comparison.after.head)
  assert.equal(entry.handoff.check, 'sum')
  assert.equal(entry.handoff.missing, 'independent-comparison')
  assert.equal(entry.handoff.next, 'rerun-sum-on-both-revisions')
})

test('a main advance invalidates a held comparison before one new-base integration', () => {
  const { cases } = report
  const held = cases.find((entry) => entry.scenario === 'base-change-hold')
  const resumed = cases.find((entry) => entry.scenario === 'resume-new-base')
  assert.equal(held?.outcome, 'review-evidence-needed')
  assert.equal(held.created, 0)
  assert.equal(resumed.issue, held.issue)
  assert.notEqual(resumed.handoff.base, held.handoff.base)
  assert.notEqual(resumed.handoff.afterHead, held.handoff.afterHead)
  assert.deepEqual(resumed.reviewAttempts, ['stale-base', 'review-evidence-needed', 'pass'])
  assert.equal(resumed.comparison.before.result, 'sum-mismatch')
  assert.equal(resumed.comparison.after.result, 'pass')
  assert.equal(resumed.created, 1)
  const replay = cases.find((entry) => entry.scenario === 'repeat-after-rebase')
  assert.equal(replay.issue, resumed.issue)
  assert.equal(replay.outcome, 'duplicate')
  assert.equal(replay.created, 0)
})
