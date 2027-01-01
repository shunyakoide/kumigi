import { assess } from './direction.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decide, policy } from './policy.mjs'
import { reviewCycle, reviewVerdict } from './review.mjs'
import { withRepositories } from './sandbox.mjs'

function example(name) {
  return JSON.parse(readFileSync(new URL('../examples/' + name + '.json', import.meta.url), 'utf8'))
}
const cases = [
  ['alpha', 1, 'normal', 'integrated'],
  ['alpha', 2, 'wrong-sum', 'ci-failed'],
  ['alpha', 3, 'review', 'changes-requested'],
  ['alpha', 4, 'conflict', 'conflict'],
  ['beta', 5, 'no-approval', 'approval-needed'],
  ['alpha', 6, 'old-review', 'stale-review'],
  ['alpha', 7, 'lost-response', 'integrated'],
  ['alpha', 8, 'repeat', 'duplicate'],
  ['alpha', 9, 'retry', 'integrated'],
  ['beta', 1, 'independent', 'integrated'],
  ['alpha', 11, 'reproduced-fix', 'integrated'],
  ['alpha', 12, 'passing-control', 'review-evidence-needed'],
  ['alpha', 13, 'unavailable-control', 'review-evidence-needed'],
  ['alpha', 14, 'still-failing', 'review-evidence-needed'],
  ['alpha', 15, 'resume-review', 'integrated'],
  ['alpha', 16, 'base-change-hold', 'review-evidence-needed'],
  ['alpha', 17, 'intervening-change', 'integrated'],
  ['alpha', 16, 'resume-new-base', 'integrated'],
  ['alpha', 16, 'repeat-after-rebase', 'duplicate'],
  ['alpha', 18, 'collect-once', 'integrated'],
  ['alpha', 19, 'still-missing', 'review-evidence-needed'],
  ['alpha', 20, 'changed-inputs', 'review-evidence-needed'],
]

const comparisons = new Map([
  ['reproduced-fix', { before: 6, after: 5 }],
  ['passing-control', { before: 5, after: 5 }],
  ['unavailable-control', { before: null, after: 5 }],
  ['still-failing', { before: 6, after: 7 }],
  ['resume-review', { before: 6, after: 5 }],
  ['base-change-hold', { before: 6, after: 5 }],
  ['resume-new-base', { before: 6, after: 5 }],
  ['collect-once', { before: 6, after: 5 }],
  ['still-missing', { before: 6, after: 5 }],
  ['changed-inputs', { before: 6, after: 5 }],
])

function reviewComparison(repo, scope, before, after) {
  const reproduce = revision => {
    const { a, b, total } = repo.read(revision)
    const result = ![a, b, total].every(Number.isInteger)
      ? 'unavailable'
      : total === a + b ? 'pass' : 'sum-mismatch'
    return { head: revision.head, inputs: [a, b], result }
  }
  const first = reproduce(before)
  const last = reproduce(after)
  const conditions = first.inputs.join('+') === last.inputs.join('+') ? first.inputs.join('+') : null
  return { ...scope, check: 'sum', conditions, before: first, after: last }
}

function verify(rules, scope, data, attempt, unavailable = false) {
  const tests = {
    schema: () => Number.isInteger(data.total),
    sum: () => data.total === data.a + data.b,
    positive: () => data.total > 0,
  }
  return rules.checks.map((name) => ({
    ...scope,
    name,
    attempt,
    result: tests[name]() && !unavailable ? 'success' : 'failure',
  }))
}

function execute(repo, profile, issue, scenario, heldReview) {
  const { rules, proposal } = profile
  if (repo.lookup(issue)) return { outcome: 'duplicate' }
  const ticket = { project: rules.project, issue, open: true, ready: true, author: 'builder' }
  const admission = assess(rules.project, rules.direction, proposal)
  if (admission.status !== 'ready') return { outcome: admission.status }
  const revisions = comparisons.get(scenario)
  const change = repo.prepare(issue, rules.allowed[0], {
    a: scenario === 'changed-inputs' ? 1 : 2,
    b: scenario === 'changed-inputs' ? 4 : 3,
    total: revisions?.after ?? (scenario === 'wrong-sum' ? 6 : 5),
  })
  const { base, head } = change
  const subject = { project: rules.project, issue, base, directionRevision: admission.directionRevision }
  let reviewEvidence
  if (revisions) {
    // Give even the already-passing control a distinct commit.
    const original = repo.prepare(issue, rules.allowed[0], {
      a: 2, b: 3, total: revisions.before, stage: 'original',
    })
    const handoff = JSON.parse(JSON.stringify({
      ...subject,
      conditions: '2+3',
      beforeHead: original.head,
      afterHead: change.head,
      paths: change.paths,
      check: 'sum',
      missing: 'independent-comparison',
      next: 'rerun-sum-on-both-revisions',
    }))
    const reviewAttempts = []
    if (scenario === 'base-change-hold') {
      const outcome = reviewVerdict(handoff, null, repo.main())
      return { outcome, handoff, reviewAttempts: [outcome] }
    }
    if (scenario === 'resume-new-base') {
      assert.equal(heldReview.project, rules.project)
      assert.equal(heldReview.issue, issue)
      const oldEvidence = reviewComparison(
        repo,
        { ...subject, base: heldReview.base },
        { head: heldReview.beforeHead, paths: heldReview.paths },
        { head: heldReview.afterHead, paths: heldReview.paths },
      )
      const main = repo.main()
      assert.equal(reviewVerdict(heldReview, oldEvidence, heldReview.base), 'pass')
      reviewAttempts.push(reviewVerdict(heldReview, oldEvidence, main))
      reviewAttempts.push(reviewVerdict(handoff, oldEvidence, main))
      assert.deepEqual(reviewAttempts, ['stale-base', 'review-evidence-needed'])
      assert.equal(repo.main(), handoff.base)
      assert.equal(repo.lookup(issue), null)
    }
    if (scenario === 'resume-review') {
      const other = repo.prepare(issue, rules.allowed[0], { a: 3, b: 3, total: 6 })
      for (const evidence of [null, reviewComparison(repo, subject, original, other)]) {
        const verdict = reviewVerdict(handoff, evidence, repo.main())
        assert.equal(verdict, 'review-evidence-needed')
        assert.equal(repo.main(), handoff.base)
        assert.equal(repo.lookup(issue), null)
        reviewAttempts.push(verdict)
      }
    }
    const compare = () => reviewComparison(repo, subject, original, change)
    const missing = scenario === 'collect-once' || scenario === 'still-missing'
    const comparison = missing ? null : compare()
    const cycle = reviewCycle({
      handoff,
      comparison,
      main: repo.main,
      collect: () => {
        assert.equal(repo.lookup(issue), null)
        assert.equal(repo.main(), handoff.base)
        return scenario === 'still-missing' ? null : compare()
      },
    })
    reviewAttempts.push(...cycle.reviewAttempts)
    reviewEvidence = { comparison: cycle.comparison, handoff, reviewAttempts }
    if (cycle.verdict !== 'pass') return { outcome: cycle.verdict, ...reviewEvidence }
  }
  const scope = { ...subject, head }
  const record = {
    ...ticket,
    ...change,
    proposal,
    directionRevision: scope.directionRevision,
    main: repo.main(),
    conflict: scenario === 'conflict',
    attempt: 1,
    review: {
      ...scope,
      head: scenario === 'old-review' ? base : head,
      by: 'peer',
      verdict: scenario === 'review' ? 'request' : 'pass',
    },
    approval: scenario === 'no-approval' ? null : { ...scope, by: 'owner', verdict: 'approve' },
    checks: verify(rules, scope, repo.read(change), 1, scenario === 'retry'),
  }
  if (scenario === 'retry') {
    assert.equal(decide(rules, record), 'ci-failed')
    assert.equal(repo.main(), base)
    record.checks = verify(rules, scope, repo.read(change), ++record.attempt)
  }
  const verdict = decide(rules, record)
  if (verdict !== 'integrate') return { outcome: verdict, attempt: record.attempt }
  repo.apply(record)
  if (scenario === 'lost-response') {
    // On restart the only authoritative record is the repository.
    const recovered = execute(repo, profile, issue, 'normal')
    assert.equal(recovered.outcome, 'duplicate')
    assert.equal(repo.lookup(issue), head)
  }
  assert.equal(repo.main(), head)
  return { outcome: 'integrated', attempt: record.attempt, recovered: scenario === 'lost-response', ...reviewEvidence }
}

export function runLab() {
  return withRepositories((make) => {
    const rules = {}
    for (const project of ['alpha', 'beta']) {
      const { proposal, ...config } = example(project)
      assert.equal(config.project, project)
      rules[project] = { rules: policy(config), proposal }
    }
    const repos = { alpha: make('alpha'), beta: make('beta') }
    const heldReviews = new Map()
    const results = cases.map(([project, issue, scenario, expected]) => {
      const repo = repos[project],
        before = repo.count(),
        base = repo.main()
      const key = `${project}/${issue}`
      const result = execute(repo, rules[project], issue, scenario, heldReviews.get(key))
      if (scenario === 'base-change-hold') heldReviews.set(key, result.handoff)
      const created = repo.count() - before
      assert.equal(result.outcome, expected, scenario)
      assert.equal(created, expected === 'integrated' ? 1 : 0)
      if (!created) assert.equal(repo.main(), base)
      if (expected === 'review-evidence-needed') assert.equal(repo.lookup(issue), null)
      return { project, issue, scenario, ...result, created }
    })
    const integrated = results.filter((r) => r.created).length
    const duplicates = results.filter((r) => r.outcome === 'duplicate').length
    return {
      passed: results.length,
      integrated,
      duplicates,
      held: results.length - integrated - duplicates,
      commits: { alpha: repos.alpha.count(), beta: repos.beta.count() },
      cases: results,
    }
  })
}
