# Kumigi

A local-first test harness for project-specific software delivery rules.

> [!NOTE]
> **Experimental.** Workflow behavior and configuration may change.

Kumigi checks when a change should proceed, pause, or be skipped. Its lab runs 22 synthetic scenarios in temporary Git repositories, including stale reviews, failed checks, and retries after a successful write.

## How it works

Kumigi checks the proposal against project rules, then checks that review, required approvals, and test results match the candidate revision. When the lab integrates a change, it updates the target branch and records the ticket in one Git transaction. That record lets a retry skip a ticket already integrated. The CLI and T3 Code run the same lab.

## Quick start

Use Node.js 24+ and Git 2.40+ on macOS or Linux. Run from the repository root.

```sh
node cli.mjs check examples/alpha.json
node cli.mjs lab
npm test
```

`check` evaluates whether a proposal is ready. `lab` verifies the built-in scenarios and should report 9 integrations, 11 holds, and 2 duplicates.

## Guides

- [Run Kumigi in T3 Code](docs/t3.md), including a minimal workflow that branches on a Kumigi decision.
- [Write project rules](docs/direction.md). Copy [the sample profile](examples/alpha.json) to `project.local.json`, edit it, and run `node cli.mjs check project.local.json`.

[Contributing](CONTRIBUTING.md) · [Conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)
