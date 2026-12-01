# Agent instructions for PorfCode

PorfCode is a fork of [OpenCode](https://github.com/anomalyco/opencode) that CI compiles with [Porffor](https://github.com/CanadaHonk/porffor). The upstream `AGENTS.md` at the repository root still applies to the OpenCode source. These rules cover the fork itself.

## Subagent models

- On Cursor, use Auto or Composer for subagents.
- On Claude, use Haiku 5.5 for subagents, or Sonnet 5.5 when the task is complex.

## Markdown files

Never edit original `.md` files that came with upstream (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, the translated READMEs). Fork-owned docs live in `.github/`.

## Build policy

- Do not compile with Porffor on a developer machine except to debug CI. Every released binary comes from GitHub Actions.
- Never commit signing keys, tokens or other secrets.
- Do not commit lockfile changes made by a local `bun install`.

## Git workflow

- Commit once per change.
- The fork's default branch is `dev`, as upstream. Push small changes straight to `dev`.
- Push big changes to a new branch in a separate worktree and open a PR.
- Only rebase from `anomalyco/opencode` `dev` when syncing upstream.

## CI after a push

Whenever you push, spawn a subagent that waits for CI. If CI fails, it wakes you. Do not wait on the run yourself.

## Workflows

Upstream's own workflows are disabled in this fork. Only `porfcode` should run. Do not re-enable the others.
