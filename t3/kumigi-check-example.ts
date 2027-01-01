import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

T3.workflow(
  'kumigi-check-example',
  {
    version: 1,
    payload: Schema.Struct({ profile: Schema.Literals(['ready', 'hold']) }),
  },
  Effect.fn(function* ({ profile }) {
    const decision = yield* T3.step(
      'check-proposal',
      { returns: Schema.String },
      Effect.sync(() => {
        const root = new URL('./kumigi-check-example-data/', import.meta.url)
        const result = spawnSync(process.execPath, [
          fileURLToPath(new URL('cli.mjs', root)),
          'check',
          fileURLToPath(new URL(profile === 'ready' ? 'examples/alpha.json' : 'examples/hold.json', root)),
        ], { encoding: 'utf8' })
        if (result.status !== 0 && result.status !== 1) {
          throw new Error('Kumigi could not evaluate the proposal.')
        }
        return JSON.parse(result.stdout).status
      }),
    )
    if (decision !== 'ready') return yield* T3.stop(`Kumigi decision: ${decision}`)
    return { decision }
  }),
)
