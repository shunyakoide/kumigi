// A comparison is one observation across two revisions. Never splice partial results.
const oid = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) && !/^0+$/.test(value)
const text = value => typeof value === 'string' && value.trim().length > 0

export function reviewVerdict(handoff, comparison, main) {
  if (!oid(main) || handoff?.base !== main) return 'stale-base'
  if (
    !text(handoff.project) || !Number.isSafeInteger(handoff.issue) || handoff.issue < 1 ||
    !text(handoff.directionRevision) || !text(handoff.conditions) || handoff.check !== 'sum' ||
    !oid(handoff.beforeHead) || !oid(handoff.afterHead) ||
    new Set([main, handoff.beforeHead, handoff.afterHead]).size !== 3
  ) return 'invalid-handoff'
  const matches = ['project', 'issue', 'base', 'directionRevision', 'check', 'conditions']
    .every(key => comparison?.[key] === handoff[key])
  const sameInputs = record => Array.isArray(record?.inputs) &&
    record.inputs.length === 2 && record.inputs.every(Number.isInteger) &&
    record.inputs.join('+') === handoff.conditions
  return matches &&
    sameInputs(comparison.before) && sameInputs(comparison.after) &&
    comparison.before?.head === handoff.beforeHead &&
    comparison.after?.head === handoff.afterHead &&
    comparison.before.result === 'sum-mismatch' && comparison.after.result === 'pass'
    ? 'pass' : 'review-evidence-needed'
}

// Only an absent comparison can be collected once. A supplied but invalid result stays held.
export function reviewCycle({ handoff, comparison, main, collect }) {
  const reviewAttempts = [reviewVerdict(handoff, comparison, main())]
  if (reviewAttempts[0] === 'review-evidence-needed' && comparison === null && collect) {
    comparison = collect()
    reviewAttempts.push(reviewVerdict(handoff, comparison, main()))
  }
  return { verdict: reviewAttempts.at(-1), reviewAttempts, comparison }
}
