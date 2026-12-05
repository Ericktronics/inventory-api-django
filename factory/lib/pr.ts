import type { State, Task } from "./types.ts";

// Fills the repository's pull request template from a finished run's board.
const BODY_LIMIT = 60_000; // GitHub rejects bodies over 65536 characters

// Anthropic credentials all start like this. Agents hold one, so check before publishing.
export const SECRET = /sk-ant-[A-Za-z0-9_-]{20,}/;

// GitHub notifies whoever follows a bare "@", which package names and decorators would trigger.
const quiet = (text: string) => text.replace(/@(?=\w)/g, "@​");

export function renderPr(
  template: string,
  state: Pick<State, "request"> & {
    tasks: Pick<Task, "id" | "title" | "state" | "summary">[];
  },
  runId: string,
) {
  const headline = (
    state.request.split("\n").find((line) => line.trim()) ?? ""
  ).trim();
  const sections: Record<string, string> = {
    summary: state.request,
    tasks: state.tasks
      .map((t) => `- **${t.title}** (\`${t.id}\`): ${t.summary ?? t.state}`)
      .join("\n"),
    verification: [
      `Factory run \`${runId}\`: every task was reviewed by an agent, and the gates passed on the`,
      "merged result in a clean container. A person has not reviewed it yet.",
    ].join("\n"),
  };
  const body = template.replace(
    /<!-- factory:(\w+) -->(\n<!--.*?-->)?/g,
    (marker: string, name: string) => {
      const section = Object.hasOwn(sections, name)
        ? sections[name]
        : undefined;
      return section === undefined ? marker : quiet(section);
    },
  );
  return {
    title: quiet(`factory: ${headline}`).slice(0, 100),
    body: body.slice(0, BODY_LIMIT),
  };
}
