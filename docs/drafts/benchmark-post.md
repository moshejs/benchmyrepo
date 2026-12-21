<!--
DRAFT for the owner. Not published anywhere.
Meant for the AI-engineering page on quentin.software. Every number comes from docs/first-run.md.
Before publishing: publish benchmyrepo 0.1.1 to npm (0.1.0 lacks the fixes this post describes), and
check that the models named here are still worth writing about.
Suggested title (54 characters): I benchmarked three AI models on a real repo's own PRs
Suggested description (147 characters): Eight merged pull requests from pallets/click, three Claude models, and the PRs' own tests as the judge. Two models solved 2 of 8. One solved none.
-->

# I benchmarked three AI models on a real repo's own PRs

Public leaderboards tell you how a coding agent does on someone else's code. I wanted to know how it does on a given repo, so I built [benchmyrepo](https://github.com/moshejs/benchmyrepo). It takes pull requests the repo has already merged, gives each description to an agent, and grades the result with the tests that shipped with the PR.

The first real run was on [click](https://github.com/pallets/click), the Python command-line library.

| Model | Solved | Reported cost | Median time |
|---|---|---|---|
| Claude Sonnet 5.5 | 2 of 8 | $0.89 | 23 s |
| Claude Opus 5.5 | 2 of 8 | $2.94 | 59 s |
| Claude Haiku 5.5 | 0 of 8 | $0.10 | 48 s |

That is one run on eight tasks, on 12 November 2026. It can't rank these models. Sonnet and Opus solved the same two tasks, and a rerun could move any of them by one or two. The costs are Claude Code's own API-price estimates.

## How a task is graded

A pull request becomes a task only if its tests fail on the code before the fix and pass with the real fix, on my machine. The agent gets a copy of the repo from before the fix, without git history, and the PR's description. Its result passes or fails the maintainers' tests. No model judges another.

All eight pull requests were merged after 1 September 2026, later than the June 2026 knowledge cutoff Anthropic documents for Opus 5.5. I found no published cutoff for the other two.

I regraded all 24 attempts by hand, without the tool. Every grade matched.

## Why most attempts failed

Twenty of the 24 attempts failed, and several were near misses. On one task, all three models merged a setting that was passed twice. The hidden tests wanted an error, and the description never said so. On another, Haiku fixed one of the two places that needed the change and missed the second.

So a low score here often means "didn't match what the maintainers decided", not "wrote broken code". The agents also couldn't run commands, so they never ran the test suite. Allowing that might raise the scores. I haven't measured it.

## What the run fixed in my own tool

The run exposed seven bugs in benchmyrepo. The worst would have changed results without anyone noticing. An agent that committed its work was scored as having done nothing. Agents also picked up my personal Claude settings, so I would have been testing my setup along with the model.

I'd check for both in any agent benchmark, including one you write yourself.

## What I'd take from it

- Run a benchmark on your own code before you choose a model by its public score.
- Read the failures. The count told me little; the 20 failed attempts told me what the descriptions had left out.
- If an agent works from your tickets, write down the edge cases. In this run, that is where several attempts broke.

The [full run](https://github.com/moshejs/benchmyrepo/blob/main/docs/first-run.md) has the task list, the setup, the hand check and the limits.
