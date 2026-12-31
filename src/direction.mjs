import { createHash } from 'node:crypto'

const text = (s) => typeof s === 'string' && s.trim().length > 0
const lines = (a) => Array.isArray(a) && a.length > 0 && a.every(text)
export const revision = (direction) =>
  createHash('sha256').update(JSON.stringify(direction)).digest('hex')

// Input is an owner-reviewed decision record. Matching words cannot establish agreement.
export function assess(project, d, p) {
  const owner = (reason) => ({ status: 'owner', reason })
  const research = (reason) => ({ status: 'research', reason })
  if (
    !text(project) ||
    d?.project !== project ||
    d.approved !== true ||
    !text(d.audience) ||
    !text(d.problem) ||
    !lines(d.excludes) ||
    !lines(d.allowedTopics) ||
    !lines(d.principles) ||
    !Array.isArray(d.goals) ||
    !d.goals.length ||
    !d.goals.every((g) => text(g?.id) && text(g.metric) && Number.isFinite(g.minimum)) ||
    new Set(d.goals.map((g) => g.id)).size !== d.goals.length
  )
    return owner('incomplete-direction')
  if (!p || p.project !== project || !lines(p.topics) || !['new', 'improvement'].includes(p.kind))
    return owner('incomplete-proposal')
  if (p.topics.some((t) => d.excludes.includes(t))) return { status: 'outside', reason: 'excluded-topic' }
  if (p.topics.some((t) => !d.allowedTopics.includes(t))) return owner('unknown-topic')
  const goal = d.goals.find((g) => g.id === p.goal)
  if (!goal) return owner('unknown-goal')
  for (const key of d.principles) {
    if (p.principles?.[key] !== 'preserved') return owner('check-principle:' + key)
  }
  const e = p.evidence
  if (!text(e?.source) || e.metric !== goal.metric) return research('missing-evidence')
  if (e.type === 'measurement') {
    if (!Number.isFinite(e.value) || e.value < goal.minimum) return research('target-not-met')
  } else if (e.type !== 'test' || e.passed !== true || p.kind !== 'improvement')
    return research('measurement-required')
  return { status: 'ready', goal: goal.id, source: e.source, directionRevision: revision(d) }
}
