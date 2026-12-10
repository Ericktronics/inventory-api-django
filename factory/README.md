# Software factory

Drop a plain text request into `factory/inbox/`. Several Claude Code agents, each in its own
container, plan it, build it, review each other's work and merge it into one branch.
Every agent is a senior engineer who covers backend, frontend, DevOps and QA.

Requires Docker and Node 24 or newer on the host, which runs the TypeScript sources directly. The
image uses Node 24. To check a change to the factory: `cd factory && npm ci && npm test`.

## Use

```bash
node factory/factory.ts build
cp factory/.env.example factory/.env      # add an API key or OAuth token
node factory/factory.ts watch            # then copy a .txt file into factory/inbox/
# or run one file directly:
node factory/factory.ts run factory/examples/request.txt
# or several in order, each starting from what the one before merged:
node factory/factory.ts run first.txt second.txt
```

Add `--fake` to `run` or `watch` to rehearse the whole flow with a scripted stand-in for
Claude. It needs no credentials, has no network access and costs nothing. It ignores the
request text and only retitles the README, so do not merge its result.

| Command | Effect |
|---|---|
| `status <run id>` | tasks, file locks and recent messages of a run |
| `collect <run id>` | create local branch `factory/<run id>` from the result |
| `pr <run id>` | push that branch and open a pull request to `main` |

When several files are given to `run`, all but the last need `deliver: merge`, and the chain
stops at the first run that fails.

## Request file

```text
agents: 2
budget: 5
deliver: pr

What you want built, in plain words.
```

All header lines are optional. `model` overrides the model in `config.json` for one run. `agents` is 1-4, or `auto`: as many as the plan can build at once, between 2
and `maxAutoAgents` in `config.json`. `budget` is the US dollar ceiling for the
whole run. If everything passes, `deliver: branch` creates the local branch and `deliver: pr` also
pushes it and opens a pull request. Pull requests need the GitHub CLI (`gh auth login`) on the
host, and are filled from `.github/pull_request_template.md`. Containers never get GitHub access.
A `--fake` run never opens one.

`deliver: merge` opens the pull request and merges it once the gates and the pull request's CI
checks pass, **with nobody reviewing
the diff**. It merges with `gh pr merge --admin`, so your GitHub login must be allowed to bypass the
rules on `main`. It only starts from a clean `main` checkout that matches `origin/main`, and
fast-forwards that checkout after merging. Gates cannot judge design or whether every acceptance
criterion was met.

### Planning ahead

Agents run on a small model (`model` in `config.json`). For better results, plan in your own
Claude Code session with a stronger model and append the plan to the request file. The factory
then skips its planning session. See `examples/planned.txt`. In Claude Code,
`/add-task <description>` does this: it plans the work, checks the file and asks before queuing it.

```text
--- plan ---
[{"id": "kebab-id", "title": "...", "description": "...", "after": []}]
```

Write each `description` so it can be followed without guessing: files to change, the approach,
decisions already made and acceptance checks. Keep tasks small. Tasks that edit the same files
belong together or must be ordered with `after`, which may only name earlier tasks.

## How a run works

1. The committed `HEAD` is bundled into a new Docker volume holding a bare "hub" repository
   and the shared board. Uncommitted changes are not included.
2. If the request file has no plan, one agent writes it. Agents then claim tasks whose
   dependencies are merged.
3. The author builds on `task/<id>` and runs `bus submit`, which rebases, runs the gates and
   hands the task to a peer.
4. The peer reviews and runs `bus approve` (rebase, gates, merge into `integration`) or
   `bus reject`.
5. A clean container reruns the gates and writes `factory/runs/<run id>/report.md`.

The gates expect `backend/`, `frontend/`, `bruno/` and `e2e/`. `examples/fullstack.txt` is a request that creates all three. In a real run the
final verification container has network access, so npm can install packages.

Gates, model and limits are in `config.json`. Rebuild the image after changing anything under
`factory/` except `factory.ts`. Rebuild also after changing `pyproject.toml` or `uv.lock`.

## How agents talk

- `bus post`, `bus inbox` and `bus wait` use a shared message log. A hook delivers new
  messages to a running session after each tool call.
- Editing a file locks it. A peer who tries to edit it is refused and told who holds it.
  Locks are released when the task is submitted.
- Merge conflicts are posted to everyone and sent back to the author to resolve.

## Safety limits

- Agents run with `--dangerously-skip-permissions`. The container is the boundary: no host
  directory is mounted, all Linux capabilities are dropped and the user is not root.
- Containers in a real run have unrestricted outbound network access and hold your credential
  in their environment. Only run requests and repositories you trust.
- Agents share one writable volume, so the board and gates guard against mistakes, not
  against a hostile agent. Read the diff before merging.
- Commits carry no `Co-Authored-By` or AI attribution lines. A git hook strips them, and
  `submit`, `approve` and `collect` refuse any commit that still has one.
- Only `deliver: pr`, `deliver: merge` and the `pr` command push anything, and only the
  `factory/<run id>` branch. Nothing is pushed to `main` directly. Only `deliver: merge` merges.
- Volumes are kept after a run. Remove one with `docker volume rm factory-<run id>`.
