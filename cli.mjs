import { readFileSync } from 'node:fs'
import { runLab } from './src/lab.mjs'
import { assess } from './src/direction.mjs'
import { policy } from './src/policy.mjs'

const [command, file, ...extra] = process.argv.slice(2)
if (command === 'lab' && !file) {
  console.log(JSON.stringify(runLab(), null, 2))
} else if (command === 'check' && file && !extra.length) {
  try {
    const { proposal, ...config } = JSON.parse(readFileSync(file, 'utf8'))
    const rules = policy(config)
    const result = assess(rules.project, rules.direction, proposal)
    console.log(JSON.stringify(result, null, 2))
    if (result.status !== 'ready') process.exitCode = 1
  } catch {
    console.error('Invalid or unreadable project configuration')
    process.exitCode = 2
  }
} else {
  console.error('Usage: node cli.mjs lab | node cli.mjs check <project.json>')
  process.exitCode = 2
}
