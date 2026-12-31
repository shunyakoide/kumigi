import { assess, revision } from './direction.mjs'
const text = (value) => typeof value === 'string' && value.trim() === value && value.length > 0
const safePath = (value) =>
  text(value) &&
  !/[\\\x00-\x1f]/.test(value) &&
  value.split('/').every((part) => !['', '.', '..', '.git'].includes(part))
const unique = (list, predicate) =>
  Array.isArray(list) && list.length > 0 && new Set(list).size === list.length && list.every(predicate)
const oid = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) && !/^0+$/.test(value)

export function policy(config) {
  const { project, checks, allowed, approval } = config
  if (
    Object.keys(config).some(
      (key) => !['project', 'checks', 'allowed', 'approval', 'direction'].includes(key),
    ) ||
    !text(project) ||
    !/^[a-z][a-z0-9-]{0,47}$/.test(project) ||
    !unique(checks, text) ||
    !unique(allowed, (p) => text(p) && p.endsWith('/') && safePath(p.slice(0, -1))) ||
    !['required', 'optional'].includes(approval)
  )
    throw new TypeError('Invalid project policy')
  return Object.freeze({
    project,
    direction: config.direction,
    checks: Object.freeze([...checks]),
    allowed: Object.freeze([...allowed]),
    approval,
  })
}

// The caller supplies trusted snapshots. This function performs no I/O or writes.
export function decide(config, change) {
  const rules = policy(config)
  if (!rules.direction) return 'owner'
  if (change?.directionRevision !== revision(rules.direction)) return 'direction-changed'
  const decision = assess(rules.project, rules.direction, change.proposal)
  if (decision.status !== 'ready') return decision.status
  if (
    !change ||
    change.project !== rules.project ||
    !Number.isSafeInteger(change.issue) ||
    change.issue < 1 ||
    change.open !== true ||
    change.ready !== true ||
    !text(change.author)
  )
    return 'not-ready'
  const { base, head, review, approval, checks, attempt, paths } = change
  if (!oid(head) || !oid(base) || head === base || base !== change.main) return 'stale-base'
  if (change.conflict !== false) return 'conflict'
  if (!unique(paths, (p) => safePath(p) && rules.allowed.some((prefix) => p.startsWith(prefix))))
    return 'out-of-scope'
  const current = (record) =>
    record?.project === rules.project &&
    record.directionRevision === change.directionRevision &&
    record.issue === change.issue &&
    record.head === head &&
    record.base === base
  if (!current(review)) return 'stale-review'
  if (!text(review.by) || review.by === change.author || review.verdict !== 'pass')
    return 'changes-requested'
  if (rules.approval === 'required' || approval != null) {
    if (
      !current(approval) ||
      !text(approval.by) ||
      approval.by === change.author ||
      approval.verdict !== 'approve'
    )
      return 'approval-needed'
  }
  if (
    !Number.isSafeInteger(attempt) ||
    attempt < 1 ||
    !Array.isArray(checks) ||
    !checks.every((job) => current(job) && job.attempt === attempt) ||
    !unique(
      checks.map((j) => j.name),
      text,
    ) ||
    !rules.checks.every((name) => checks.some((job) => job.name === name))
  )
    return 'ci-incomplete'
  if (checks.some((job) => job.result === 'failure')) return 'ci-failed'
  return checks.every((job) => job.result === 'success') ? 'integrate' : 'ci-incomplete'
}
