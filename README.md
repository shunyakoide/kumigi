# Kumigi

An offline lab for testing software delivery rules from the command line or T3 Code.

> [!NOTE]
> **Experimental** — This project is under active development. Workflow behavior and configuration may change.

Try a delivery rule against a failing test, an outdated review or a competing change before you automate it. Kumigi runs 22 synthetic scenarios in two temporary Git repositories. The lab works offline with Node.js and Git.

The lab simulates review and approval decisions. It creates local commits and receipts, then removes its temporary repositories. It cannot publish a pull request or deploy a project.

## Run locally

Use Node.js 24 or later and Git 2.40 or later on macOS or Linux. There are no dependencies to install. From the root of a fresh checkout, run

```sh
node cli.mjs check examples/alpha.json
node cli.mjs lab
npm test
```

The first command prints an admission decision. It exits with 0 for a ready proposal, 1 for a hold and 2 for an invalid configuration or command. The batch exits unsuccessfully if a decision, commit count or branch state differs from the expected result.

A successful batch reports **22 scenarios checked, 9 integrated, 11 held and 2 duplicates**. A correct hold counts as a passing scenario. The lab creates eight commits in `alpha` and one in `beta`.

To try a hold, copy [the first profile](examples/alpha.json) to `trial.local.json`, set `direction.approved` to `false` and run `node cli.mjs check trial.local.json`. The result is `owner` with reason `incomplete-direction` and exit status 1. Checking a profile does not modify the built-in lab scenarios.

## How the lab works

The [CLI](cli.mjs) and the [T3 Code workflow](t3/kumigi-lab.ts) both call [`runLab()`](src/lab.mjs). The CLI reads this checkout. T3 runs the copy installed under `kumigi-lab/v2`. Each run creates a temporary Git repository for each example project, `alpha` and `beta`.

```mermaid
flowchart TD
    cli["node cli.mjs lab"] --> lab["runLab() · 22 synthetic scenarios"]
    t3["T3 Code · kumigi-lab"] --> lab
    lab --> seen{"Already processed<br/>in this project?"}
    seen -->|Yes| skip["Skip duplicate"]
    seen -->|No| ready{"Fits project goals<br/>and rules?"}
    ready -->|No| hold["Hold and report the reason"]
    ready -->|Yes| prepare["Prepare a local change and run checks"]
    prepare --> evidence{"Comparison required<br/>and missing?"}
    evidence -->|Yes| collect["Collect once and check the base again"]
    collect -->|Incomplete or stale| hold
    collect -->|Valid| gate
    evidence -->|No| gate{"All requirements met<br/>for this revision?"}
    gate -->|No| hold
    gate -->|Yes| apply["Update local main and<br/>record the ticket together"]
```

Before integration, the lab checks the changed paths, independent review, required approvals, and test results against the same revision. A retry must supply a complete set of checks from one attempt.

The lab checks the outcome and commit count after each ticket. A hold or duplicate must leave `main` unchanged. If a successful update loses its response, the next attempt finds the ticket receipt and skips the write.

The CLI prints the report as JSON. T3 shows it in Workflows. Both paths remove the temporary repositories when the batch ends.

## What T3 runs

The `kumigi-lab` workflow runs the same batch as `node cli.mjs lab` when the installed files match this checkout. The [installation steps](#optional-t3-code-workflow) copy the workflow, source, and examples. Editing the checkout leaves the installed copy unchanged.

| Part of the run | What the lab does |
| --- | --- |
| Tickets and policies | Loads example project rules and runs 22 predefined scenarios. |
| Reviews and approvals | Checks simulated decisions against the proposed revision. |
| Checks and retries | Runs arithmetic checks locally and simulates a temporary failure in one scenario. |
| Git integration | Updates a real branch and records a receipt in a temporary repository. |

## Define a project

Copy [the first example](examples/alpha.json) to a file ending in `.local.json`. Use [the second example](examples/beta.json) to see a project with an additional check and mandatory approval.

1. State the audience and problem. Write down what should stay true when two solutions compete. List excluded topics and define a measurable goal.
2. Link each proposal to one goal. Record the relevant topics, how the proposal affects each principle and where to find supporting evidence.
3. Run `node cli.mjs check path/to/project.local.json`. An unclear principle returns `owner`, excluded work returns `outside`, and insufficient evidence returns `research`. A new idea requires a measurement that meets the stated minimum. An improvement may reuse a passing test for the same metric.
4. At integration, recheck the decision against the current direction, exact base and head, changed paths, independent review, approval policy and a complete check attempt. A direction change invalidates old evidence.

[The authoring guide](docs/direction.md) shows how to turn a trade-off into a test.

## What the batch proves

| Scenario | Expected result |
| --- | --- |
| Reviewed change with passing checks | Integrate |
| Incorrect total | Hold on a failed check |
| Reviewer requests changes | Hold |
| Conflicting change | Hold |
| Missing owner approval | Hold |
| Review on a different revision | Hold |
| Lost response after a successful write | Recover the receipt without another commit |
| Already processed ticket | Skip without preparing a change |
| Failed attempt followed by a complete passing attempt | Integrate once |
| Same issue number in a different project | Decide independently |
| Reviewer reproduces the sum mismatch on the original candidate and passes the corrected candidate | Integrate once |
| The original candidate passes, comparison data is invalid, or the corrected candidate still fails | Hold without updating the branch |
| Independent comparison is missing, then supplied for a different commit, then supplied for the recorded commits | Keep the first two reviews on hold, then integrate once |
| Main advances during a review hold | Reject the old base and comparison, then integrate the rechecked candidate once |
| A missing comparison is collected on the same base | Recheck once, then integrate |
| The comparison is still missing after collection | Hold without another attempt |
| The operands change even though the total is correct | Hold |

### Follow one review

In `collect-once`, the first revision gives 6 for 2 + 3. The corrected revision gives 5. The first review has no comparison, so the lab reads both Git objects and checks the base again. The report records `["review-evidence-needed", "pass"]`. Ordinary review, approval and check requirements still apply.

The [review rule](src/review.mjs) matches the project, ticket, direction revision, base, check, input conditions and both commit IDs. In `changed-inputs`, the corrected revision adds 1 + 4. Although the sum is correct, the inputs differ and the comparison cannot justify integration. A supplied but invalid comparison never triggers a retry.

The lab creates real Git objects. A single reference transaction advances the local branch and records the ticket receipt. A separate race test submits two updates based on the same parent. Each run removes its temporary repositories.

The lab trusts the supplied reviews, approvals, and conflict flags. It cannot authenticate an approver, infer whether prose reflects a principle or verify the provenance of a measurement. A live adapter would need to obtain these records independently. There is no live GitHub integration, deployment or automatic scheduling.

## Optional T3 Code workflow

For a fresh installation, copy the versioned modules first and install the workflow file last. The example installs only the two synthetic profiles. Run from the repository root with T3 Code workflows enabled.

```sh
(
  set -eu
  dest="${T3CODE_WORKFLOWS:-$HOME/.t3/workflows}"
  test ! -e "$dest/kumigi-lab.ts"
  test ! -e "$dest/kumigi-lab"
  lab="$dest/kumigi-lab/v2"
  mkdir -p "$lab/src" "$lab/examples"
  cp src/direction.mjs src/lab.mjs src/policy.mjs src/review.mjs src/sandbox.mjs "$lab/src/"
  cp examples/alpha.json examples/beta.json "$lab/examples/"
  cp t3/kumigi-lab.ts "$dest/"
)
```

The installer stops if a previous copy exists. Keep older files while any run still uses them. After the server loads version 3, run

```sh
t3 workflow start kumigi-lab --input '{}' --key lab-001
```

Use a fresh key for a new batch. The same key refers to the existing run. Inspect the result in Workflows. The adapter accepts no repository path or remote.

### Use a Kumigi decision in a workflow

The [check example](t3/kumigi-check-example.ts) calls the CLI in one T3 step. T3 continues on `ready` and stops with the reason on a hold. It uses two synthetic profiles and runs without a coding agent.

From the repository root, install the example in a T3 workflows directory where it is absent.

```sh
(
  set -eu
  dest="${T3CODE_WORKFLOWS:-$HOME/.t3/workflows}"
  data="$dest/kumigi-check-example-data"
  test ! -e "$dest/kumigi-check-example.ts"
  mkdir -p "$dest"
  mkdir "$data"
  mkdir "$data/examples"
  cp cli.mjs "$data/"
  cp -R src "$data/"
  cp examples/alpha.json "$data/examples/"
  node --input-type=module -e '
    import { readFileSync, writeFileSync } from "node:fs"
    const profile = JSON.parse(readFileSync("examples/alpha.json", "utf8"))
    profile.direction.approved = false
    writeFileSync(process.argv[1], JSON.stringify(profile))
  ' "$data/examples/hold.json"
  cp t3/kumigi-check-example.ts "$dest/"
)
```

After T3 loads the definition, start each profile with its own key.

```sh
t3 workflow start kumigi-check-example --input '{"profile":"ready"}' --key check-ready-001
t3 workflow start kumigi-check-example --input '{"profile":"hold"}' --key check-hold-001
```

The ready run completes with `{"decision":"ready"}`. The hold run stops with `Kumigi decision: owner`. Use fresh keys to run the examples again.

### Test a workflow question in a chat

This separate experiment uses a configured model and may consume tokens. For a fresh install, copy [the helper](t3/question-relay.mjs) and then [the question workflow](t3/kumigi-question-lab.ts) to the workflows directory. Check that neither filename is already in use. Use an existing thread reserved for the lab. The workflow starts an agent turn in that thread to display a synthetic question.

```sh
t3 workflow start kumigi-question-lab --key question-lab-001 \
  --input '{"threadId":"YOUR_LAB_THREAD_ID"}'
```

Inspect the run for `relayed: true` and follow `questionRunId` to see the recorded choice. The same question is available under **Needs you** if the chat form cannot be answered. A buffered signal does not count as delivery. The chat turn has an eight-minute timeout and the question expires after ten minutes. A chat response never authorizes a real change. A new test needs a fresh key.

## Contributing

See the [contribution guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities using the [security policy](SECURITY.md). Changes are listed in the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE).
