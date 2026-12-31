# Software Factory

Test how a development workflow decides when to start, hold, retry and integrate a change. The lab runs ten synthetic tickets against two temporary Git repositories. It needs no credentials, hosted runners or product checkout.

## How the lab works

The [CLI](cli.mjs) and the [T3 Code workflow](t3/software-factory-lab.ts) both call [`runLab()`](src/lab.mjs). The CLI reads this checkout. T3 runs the copy installed under `software-factory-lab/v1`. Each run creates a temporary Git repository for each example project, `alpha` and `beta`.

```mermaid
flowchart TD
    cli["node cli.mjs lab"] --> lab["runLab() · 10 synthetic tickets"]
    t3["T3 Code · software-factory-lab"] --> lab
    lab --> seen{"Already processed<br/>in this project?"}
    seen -->|Yes| skip["Skip duplicate"]
    seen -->|No| ready{"Fits project goals<br/>and rules?"}
    ready -->|No| hold["Hold and report the reason"]
    ready -->|Yes| prepare["Prepare a local change and run checks"]
    prepare --> gate{"All requirements met<br/>for this revision?"}
    gate -->|No| hold
    gate -->|Yes| apply["Update local main and<br/>record the ticket together"]
```

Before integration, the lab checks the changed paths, independent review, required approvals, and test results against the same revision. A retry must supply a complete set of checks from one attempt.

The lab checks the outcome and commit count after each ticket. A hold or duplicate must leave `main` unchanged. If a successful update loses its response, the next attempt finds the ticket receipt and skips the write.

The CLI prints the report as JSON. T3 shows it in Workflows. Both paths remove the temporary repositories when the batch ends.

## What T3 runs

The `software-factory-lab` workflow runs the same batch as `node cli.mjs lab` when the installed files match this checkout. The [installation steps](#optional-t3-code-workflow) copy the workflow, source, and examples. Editing the checkout leaves the installed copy unchanged.

| Part of the run | What the lab does |
| --- | --- |
| Tickets and policies | Loads example project rules and runs ten predefined scenarios. |
| Reviews and approvals | Checks simulated decisions against the proposed revision. |
| Checks and retries | Runs arithmetic checks locally and simulates a temporary failure in one scenario. |
| Git integration | Updates a real branch and records a receipt in a temporary repository. |

Project-specific T3 workflows run separately. A passing lab run leaves live issues and pull requests untouched. To verify a project's delivery process, check its own review records, required CI results, and post-merge checks on `main`.

## Run locally

Use Node.js 24 or newer and Git 2.40 or newer on macOS or Linux. There are no package dependencies. From the checkout, run

```sh
node cli.mjs check examples/alpha.json
node cli.mjs lab
npm test
```

The first command prints an admission decision. It exits with 0 for a ready proposal, 1 for a hold and 2 for an invalid configuration or command. The batch exits unsuccessfully if a decision, commit count or branch state differs from the expected result.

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

The lab creates real Git objects. A single reference transaction advances the local branch and records the ticket receipt. A separate race test submits two updates based on the same parent. Each run removes its temporary repositories. The expected total is four new commits, five holds and one duplicate.

The lab trusts the supplied reviews, approvals, and conflict flags. It cannot authenticate an approver, infer whether prose reflects a principle or verify the provenance of a measurement. A live adapter would need to obtain these records independently. There is no live GitHub integration, deployment or automatic scheduling.

## Optional T3 Code workflow

For a fresh installation, copy the versioned modules first and install the workflow file last. Run from the repository root with T3 Code workflows enabled.

```sh
(
  set -eu
  dest="${T3CODE_WORKFLOWS:-$HOME/.t3/workflows}"
  test ! -e "$dest/software-factory-lab.ts"
  test ! -e "$dest/software-factory-lab"
  mkdir -p "$dest/software-factory-lab/v1"
  cp -R src examples "$dest/software-factory-lab/v1/"
  cp t3/software-factory-lab.ts "$dest/"
)
```

After the server loads the definition, run

```sh
t3 workflow start software-factory-lab --input '{}' --key lab-001
```

Use a fresh key for a new batch. The same key refers to the existing run. Inspect the result in Workflows. The adapter accepts no repository path or remote.

## License

[MIT](LICENSE).
