import { assess } from './direction.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decide, policy } from './policy.mjs'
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
]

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

function execute(repo, profile, issue, scenario) {
  const { rules, proposal } = profile
  if (repo.lookup(issue)) return { outcome: 'duplicate' }
  const ticket = { project: rules.project, issue, open: true, ready: true, author: 'builder' }
  const admission = assess(rules.project, rules.direction, proposal)
  if (admission.status !== 'ready') return { outcome: admission.status }
  const change = repo.prepare(issue, rules.allowed[0], {
    a: 2,
    b: 3,
    total: scenario === 'wrong-sum' ? 6 : 5,
  })
  const { base, head } = change
  const scope = {
    project: rules.project,
    issue,
    base,
    head,
    directionRevision: admission.directionRevision,
  }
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
  return { outcome: 'integrated', attempt: record.attempt, recovered: scenario === 'lost-response' }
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
    const results = cases.map(([project, issue, scenario, expected]) => {
      const repo = repos[project],
        before = repo.count(),
        base = repo.main()
      const result = execute(repo, rules[project], issue, scenario)
      const created = repo.count() - before
      assert.equal(result.outcome, expected, scenario)
      assert.equal(created, expected === 'integrated' ? 1 : 0)
      if (!created) assert.equal(repo.main(), base)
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
