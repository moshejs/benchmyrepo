# Changelog

## 0.1.1 (not yet published)

### Added
- `run --repeats N`: N attempts per task and agent, the solve rate with a 95% range, and "too close to call" instead of a rank when ranges overlap. Reports of runs without it are unchanged.
- `benchmyrepo readme`: writes a run's card and a short results table into your README, between two marker comments.
- A GitHub Action (`action.yml`, example in `examples/benchmyrepo.yml`) that reruns the benchmark when a coding agent ships a new release and updates the card. Tested locally only; it has not yet run on GitHub-hosted runners.
- `init` prints how many PRs were dropped at each step and keeps the logs of rejected candidates in `.benchmyrepo/rejected/`.
- `doctor` shows CLI versions and whether `claude` is signed in. Each run records the tool and CLI versions, and the report shows them.

### Fixed
These came out of the first real run, on [pallets/click](docs/first-run.md).

- PRs that merge one branch into another ("Merge stable into main") are skipped instead of becoming tasks.
- Only files a test runner would pick up are run as tests. Helper files under `tests/` used to be run too, which rejected valid tasks.
- An agent that commits its work is graded on that work. It used to score as "no changes".
- Agents started from inside another agent session no longer inherit that session's environment variables.
- Claude runs without your personal `CLAUDE.md`, hooks and plugins, so they can't change the result.
- The card counts the run's tasks, not every task on disk.
- Tied agents share a rank and the highlight, on the card, the badge and the table. The cheaper one used to be shown as the winner.

### Security
- Your tests no longer see agent API keys or tokens. They run code that an agent wrote.

## 0.1.0 (2026-10-26)

First release: mine merged PRs into tasks, check that each PR's tests fail before the fix and pass with it, run the installed agents in copies without git history, and write a report, a card and a badge.
