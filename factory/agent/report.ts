// Final check in a clean container: rerun the gates on integration and summarise the run.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { outcome } from "../lib/board.ts";
import { required } from "../lib/env.ts";
import { board, config, format, runGates } from "./bus.ts";

const dir = required("FACTORY_DIR");
const work = required("FACTORY_WORK");
const repo = path.join(work, `verify-${Date.now()}`);
execFileSync("git", ["clone", "--quiet", path.join(dir, "hub.git"), repo]);
process.chdir(repo);

const failure = runGates(config().gates);
const state = board().read();
const result = outcome(state) ?? "stopped-early";
const commits = execFileSync("git", ["log", "--format=%h %an: %s", "-20"], {
  encoding: "utf8",
});

console.log(
  [
    `# Factory run: ${result}, gates ${failure ? "FAILED" : "passed"}`,
    "",
    `Spent: $${state.spentUsd.toFixed(2)} of $${state.budgetUsd}`,
    "",
    "## Request",
    "",
    state.request,
    "",
    "## Tasks",
    "",
    ...state.tasks.map((t) => `- ${t.id} [${t.state}] ${t.title}`),
    "",
    "## Commits",
    "",
    "```",
    commits.trim(),
    "```",
    "",
    "## Messages",
    "",
    "```",
    ...board().messages().map(format),
    "```",
    ...(failure
      ? [
          "",
          "## Gate failure",
          "",
          failure.command,
          "```",
          failure.output,
          "```",
        ]
      : []),
  ].join("\n"),
);
process.exitCode = failure || result !== "success" ? 1 : 0;
