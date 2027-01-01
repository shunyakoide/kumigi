# Changelog

## Unreleased

- Rename the project to Kumigi. New T3 installations use the `kumigi-lab` and `kumigi-question-lab` workflow IDs.
- Exercise 22 delivery scenarios in two temporary Git repositories.
- Bind comparison evidence to the project, ticket, direction, base, both revisions and test inputs.
- Allow one collection attempt for missing evidence. Reject stale comparisons after the base advances.
- Add an optional T3 chat question example that checks whether the question is still open before sending a choice.
- Add a minimal T3 workflow that branches on the CLI admission decision.
- Test the lab and chat adapters with a simulated host and run the local suite on pull requests.
