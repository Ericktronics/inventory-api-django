---
name: add-task
description: Use when the user wants to add a task, feature or fix for this repository's software factory, send or queue work to the factory, or write a request file for factory/inbox/.
---

# Add a factory task

You plan the work in this session and write one request file. Factory agents run on a small
model and see only that file and the committed code. `factory/README.md` documents the format.

## Steps

1. Read the code the request touches, so every file and function you name exists.
2. Split it into tasks and write a draft to a temporary file **outside** `factory/inbox/`.
3. Check the draft with the factory's own parser, from the repository root (Node 24):

   ```bash
   node -e 'import("./factory/factory.ts").then(({ parseRequest }) => console.log(parseRequest(require("node:fs").readFileSync(process.argv[1], "utf8"))))' DRAFT.txt
   ```

4. Show the user the draft and say that queuing it can start a live run that uses their plan
   limits. Ask before going on.
5. After a yes, move the draft to `factory/inbox/<short-name>.txt` in the main checkout, not in
   a worktree. A running watcher starts it within seconds.

## Request file

```text
agents: auto
budget: 5
deliver: pr

What the user wants, in plain words.

--- plan ---
[
  {"id": "kebab-id", "title": "...", "description": "...", "after": []}
]
```

`factory/examples/planned.txt` is a complete small example.

Keep `deliver: pr`, so the result can be checked against the acceptance criteria before any
merge. `deliver: merge` merges with nobody reviewing; use it only if the user asks for it.

## Task rules

- `description` states the files to change, the approach, the decisions already made and the
  acceptance checks. The agent must not have to guess.
- Keep tasks small. Work that edits the same files is one task, or is ordered with `after`.
- `after` may name only earlier tasks. `id` is lowercase letters, digits and hyphens, 40 at most.
- Acceptance checks name commands from `CLAUDE.md`. An API change also needs
  `cd bruno && npm run generate`.
- The run starts from the committed `HEAD`. Tell the user about uncommitted changes, or commits
  not on `main`, that the task depends on or would carry along.
