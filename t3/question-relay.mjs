export function answerSignal({ target, choices }, choice, open) {
  if (!open || !choices.includes(choice)) return null
  return [target, { choice }, { id: `${target.runId}/${target.wait}/chat` }]
}
