# Software Factory

Use Node.js 24 or later and Git. Run `npm test` and `npm run lab` before submitting changes.
Add a regression test before changing a rule.

- Keep project policies and synthetic proposals in `examples/`.
- Keep decision functions in `src/` independent of the workflow host.
- Keep T3 Code integration in `t3/`. Version workflow changes and preserve unfinished runs.
- Use only generated data and isolated local repositories for tests. Do not contact production services or use personal settings, credentials or product histories.
- Do not weaken checks to make a batch pass. Verify side effects as well as decisions.
- Store research notes, plans and operational handoffs outside this repository.
