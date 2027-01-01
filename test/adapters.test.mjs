import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Exercise the actual adapter bodies with no T3 server, model or network.
function runtime() {
  const definitions = new Map()
  const value = function* (x) { return x }
  const T3 = {
    workflow(name, options, run) {
      const entry = { name, ...options, run }
      definitions.set(name, entry)
      return entry
    },
    step: (_name, _options, op) => op, title: value, subject: value,
    start: () => value({ runId: 'case' }),
  }
  const Effect = {
    fn: f => f, sync: f => value(f()), sleep: () => value(),
    gen: f => ({ [Symbol.iterator]: f }),
  }
  const Schema = { Struct: x => x, Literals: x => x }
  Object.assign(globalThis, { T3, Effect, Schema })
  return { T3, definitions }
}

test('question workflow rechecks the open run and reports only delivered answers', async () => {
  const { T3, definitions } = runtime()
  await import('../t3/kumigi-question-lab.ts')
  const relay = definitions.get('kumigi-question-lab')
  for (const scenario of ['answered', 'closed', 'failed', 'unavailable', 'buffered']) {
    const signals = []
    let reads = 0
    T3.runs = function* () { return ++reads > 1 && scenario === 'closed' ? [] : [{ id: 'case' }] }
    T3.agent = { try: function* () {
      return scenario === 'failed' ? { outcome: 'failed' } :
        { outcome: 'done', value: { choice: scenario === 'unavailable' ? scenario : 'Hold' } }
    }}
    T3.signal = function* (...args) {
      signals.push(args)
      return scenario === 'buffered' ? 'buffered' : 'delivered'
    }
    const result = relay.run({ threadId: 'synthetic' }, { id: 'parent' }).next().value
    assert.equal(result.relayed, scenario === 'answered')
    assert.equal(signals.length, ['answered', 'buffered'].includes(scenario) ? 1 : 0)
    if (signals.length) assert.deepEqual(signals[0], [
      { runId: 'case', wait: 'decision' }, { choice: 'Hold' }, { id: 'case/decision/chat' },
    ])
  }
})

test('the documented T3 layout loads the batch and returns its report', async t => {
  const { definitions } = runtime()
  const dir = mkdtempSync(join(tmpdir(), 'factory-adapter-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'kumigi-lab/v2')
  for (const name of ['src', 'examples']) mkdirSync(join(root, name), { recursive: true })
  for (const file of ['src/lab.mjs', 'src/policy.mjs', 'src/direction.mjs', 'src/sandbox.mjs',
    'src/review.mjs', 'examples/alpha.json', 'examples/beta.json'])
    cpSync(new URL('../' + file, import.meta.url), join(root, file))
  const dest = join(dir, 'kumigi-lab.ts')
  cpSync(new URL('../t3/kumigi-lab.ts', import.meta.url), dest)
  await import(pathToFileURL(dest))
  const adapter = definitions.get('kumigi-lab')
  assert.equal(adapter.version, 3)
  assert.equal(adapter.run().next().value.passed, 22)
})
