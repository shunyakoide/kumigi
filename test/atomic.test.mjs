import test from 'node:test'
import assert from 'node:assert/strict'
import { withRepositories } from '../src/sandbox.mjs'
test('a competing write cannot leave a partial receipt', () =>
  withRepositories((make) => {
    const r = make('race')
    const first = r.prepare(1, 'lib/', { total: 3 })
    const other = r.prepare(2, 'lib/', { total: 5 })
    r.apply({ ...first, issue: 1 })
    assert.throws(() => r.apply({ ...other, issue: 2 }))
    assert.equal(r.lookup(2), null)
    assert.equal(r.main(), first.head)
    assert.equal(r.count(), 1)
  }))
