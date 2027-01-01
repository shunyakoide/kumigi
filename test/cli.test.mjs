import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url))
test('check reports a decision, a hold or invalid input without echoing malformed data', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'factory-cli-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' })
  const profile = JSON.parse(readFileSync(new URL('../examples/alpha.json', import.meta.url)))
  const file = 'sample.local.json'
  writeFileSync(join(cwd, file), JSON.stringify(profile))
  const ready = run('check', file)
  assert.equal(ready.status, 0)
  assert.equal(JSON.parse(ready.stdout).status, 'ready')
  profile.direction.approved = false
  writeFileSync(join(cwd, file), JSON.stringify(profile))
  const hold = run('check', file)
  assert.equal(hold.status, 1)
  assert.deepEqual(JSON.parse(hold.stdout), { status: 'owner', reason: 'incomplete-direction' })
  writeFileSync(join(cwd, file), 'invalid synthetic contents')
  const bad = run('check', file)
  assert.equal(bad.status, 2)
  assert.equal(bad.stdout, '')
  assert.doesNotMatch(bad.stderr, /synthetic/)
  assert.equal(run('check', 'missing.json').status, 2)
  assert.equal(run('check', file, 'extra').status, 2)
})
