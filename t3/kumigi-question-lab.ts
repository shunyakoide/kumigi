import { answerSignal } from './question-relay.mjs'

const kind = 'synthetic-decision'
const wait = 'decision'
const title = 'Kumigi lab: should the synthetic ticket proceed?'
const choices = ['Proceed', 'Hold'] as const

const question = T3.workflow(
  'kumigi-question-lab-wait',
  { version: 1, payload: Schema.Struct({}), asks: { [kind]: 'Synthetic lab decision' } },
  Effect.fn(function* () {
    const answer = yield* T3.ask(wait, { title, kind, choices: [...choices], timeout: '10 minutes' })
    return { answer: Option.getOrNull(answer) }
  }),
)

T3.workflow(
  'kumigi-question-lab',
  { version: 3, payload: Schema.Struct({ threadId: Schema.String }), resumeAfter: [] },
  Effect.fn(function* ({ threadId }, run) {
    const subject = { threadId }
    yield* T3.subject(subject)
    const runId = yield* T3.step('start-question', { returns: Schema.String }, Effect.gen(function* () {
      const child = yield* T3.start(question, {}, { key: run.id, subject })
      return child.runId
    }))
    const target = { runId, wait }
    const isOpen = Effect.gen(function* () {
      const runs = yield* T3.runs({ workflow: question, subject, kind })
      return runs.some((entry) => entry.id === runId)
    })

    const open = yield* T3.step('question-open', { returns: Schema.Boolean }, Effect.gen(function* () {
      for (let attempt = 0; attempt < 10; attempt++) {
        if (yield* isOpen) return true
        yield* Effect.sleep('1 second')
      }
      return false
    }))
    if (!open) return { questionRunId: runId, relayed: false }

    const response = yield* T3.agent.try('chat-question', {
      thread: { threadId, environmentId: null },
      brief: `This is a synthetic lab test. Use the interactive question form to ask exactly: ${title} Use the options Proceed and Hold. Return the user's actual choice only after they answer this form. If the form is unavailable or the user does not answer, return unavailable. Do not infer a choice, edit files, or perform any other action.`,
      returns: Schema.Struct({ choice: Schema.Literals([...choices, 'unavailable']) }),
      timeout: '8 minutes',
    })
    if (response.outcome !== 'done') return { questionRunId: runId, relayed: false }

    const relayed = yield* T3.step('relay-answer', { returns: Schema.Boolean }, Effect.gen(function* () {
      const signal = answerSignal({ target, choices }, response.value.choice, yield* isOpen)
      if (!signal) return false
      return (yield* T3.signal(...signal)) === 'delivered'
    }))
    return { questionRunId: runId, relayed }
  }),
)
