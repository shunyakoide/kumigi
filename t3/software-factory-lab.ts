import { runLab } from './software-factory-lab/v1/src/lab.mjs'

// This workflow has no schedule, network access requirement or product repository input.
T3.workflow(
  'software-factory-lab',
  {
    version: 1,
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
      `Factory Lab · ${report.passed} checked · ${report.integrated} integrated · ${report.held} held · ${report.duplicates} duplicate`,
    )
    return report
  }),
)
