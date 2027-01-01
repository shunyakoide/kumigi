import { runLab } from './kumigi-lab/v2/src/lab.mjs'

// This workflow has no schedule, network access requirement or product repository input.
T3.workflow(
  'kumigi-lab',
  {
    version: 3,
    concurrency: 1,
    payload: Schema.Struct({}),
    resumeAfter: [],
  },
  Effect.fn(function* () {
    const serialized = yield* T3.step(
      'isolated-git-batch',
      { returns: Schema.String },
      Effect.sync(() => JSON.stringify(runLab())),
    )
    const report = JSON.parse(serialized)
    yield* T3.title(
      `Kumigi · ${report.passed} checked · ${report.integrated} integrated · ${report.held} held · ${report.duplicates} duplicate`,
    )
    return report
  }),
)
