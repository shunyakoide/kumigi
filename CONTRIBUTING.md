# Contributing

Use Git 2.40 or later and Node.js 24 or later on macOS or Linux. There are no packages to install. You can run the entire test suite without T3 Code, network access or a GitHub account.

## Change a rule

1. Start with a small failing example. Include a near miss, such as a passing review for the wrong revision.
2. Keep decision functions in `src/` free of file, network and workflow calls. Keep the sample policies in `examples/` and host integration in `t3/`.
3. Check both the decision and the effects. A rejected ticket must leave the temporary branch and receipt unchanged. A successful delivery creates one commit even if its response is lost.
4. Run the commands below from the repository root. If you change the scenario list, update the documented totals and the adapter tests.

```sh
npm test
npm run lab
git diff --check
```

## Submit a patch

Describe the failure, the decision you expect and how you verified it. Include the smallest synthetic input that reproduces the issue. Keep private project data, credentials, local paths and generated reports out of the patch. Use a file ending in `.local.json` for personal experiments.

Version changes to workflow bodies and keep modules needed by unfinished runs. The adapter tests use a small host substitute. Mention separately if you tested a real host.

See [project direction](docs/direction.md), [conduct](CODE_OF_CONDUCT.md) and [security reporting](SECURITY.md).
