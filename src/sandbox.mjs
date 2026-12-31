import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// Never inherit the caller's repository, index, credentials or hooks.
export function withRepositories(run) {
  const root = mkdtempSync(join(tmpdir(), 'factory-lab-'))
  const identity = { name: 'Fixture', email: 'fixture@example.invalid' }
  const env = {
    PATH: process.env.PATH,
    HOME: root,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: identity.name,
    GIT_AUTHOR_EMAIL: identity.email,
    GIT_COMMITTER_NAME: identity.name,
    GIT_COMMITTER_EMAIL: identity.email,
    GIT_AUTHOR_DATE: '2001-01-01T00:00:00Z',
    GIT_COMMITTER_DATE: '2001-01-01T00:00:00Z',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ALLOW_PROTOCOL: '',
  }
  try {
    return run((name) => {
      assert.match(name, /^[a-z][a-z0-9-]+$/)
      const cwd = join(root, name)
      mkdirSync(cwd)
      const git = (args, input = '') =>
        execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
          cwd,
          env,
          input,
          encoding: 'utf8',
          stdio: 'pipe',
          timeout: 10000,
        }).trim()
      git(['init', '--bare', '--initial-branch=main', '--object-format=sha1', '--template='])
      const main = () => git(['rev-parse', 'refs/heads/main'])
      const receipt = (issue) => {
        assert.ok(Number.isSafeInteger(issue) && issue > 0)
        return 'refs/processed/' + issue
      }
      const lookup = (issue) => git(['for-each-ref', '--format=%(objectname)', receipt(issue)]) || null
      const tree = (line) => git(['mktree'], line)
      const initial = git(['commit-tree', tree(''), '-m', 'Baseline'])
      git(['update-ref', 'refs/heads/main', initial])
      // A previously delivered ticket provides a real duplicate at the start of a batch.
      git(['update-ref', receipt(8), initial])
      const prepare = (issue, folder, data) => {
        assert.match(folder, /^[a-z]+\/$/)
        const base = main()
        const filename = 'item-' + issue + '.json'
        const blob = git(['hash-object', '-w', '--stdin'], JSON.stringify(data))
        const previous = git(['ls-tree', base])
          .split('\n')
          .find((line) => line.endsWith('\t' + folder.slice(0, -1)))
        const entries = previous ? git(['ls-tree', base + ':' + folder.slice(0, -1)]) + '\n' : ''
        const sub = tree(entries + '100644 blob ' + blob + '\t' + filename + '\n')
        const head = git([
          'commit-tree',
          tree('040000 tree ' + sub + '\t' + folder.slice(0, -1) + '\n'),
          '-p',
          base,
          '-m',
          'Change ' + issue,
        ])
        return { base, head, paths: git(['diff', '--name-only', base, head]).split('\n') }
      }
      const apply = ({ head, base, issue }) => {
        assert.equal(git(['rev-parse', head + '^']), base)
        // The receipt and branch update commit together, even if the response is lost.
        git(
          ['update-ref', '--stdin'],
          [
            'start',
            'update refs/heads/main ' + head + ' ' + base,
            'create ' + receipt(issue) + ' ' + head,
            'prepare',
            'commit',
            '',
          ].join('\n'),
        )
      }
      return {
        main,
        lookup,
        prepare,
        apply,
        count: () => Number(git(['rev-list', '--count', 'main'])) - 1,
        read: ({ head, paths }) => JSON.parse(git(['show', head + ':' + paths[0]])),
      }
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}
