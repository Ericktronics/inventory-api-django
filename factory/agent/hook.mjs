// Claude Code hooks: deliver peer messages mid-session and stop two agents editing one file.
import fs from 'node:fs';
import path from 'node:path';
import { lockFiles } from '../lib/board.mjs';
import { board, format, unread } from './bus.mjs';

const { FACTORY_AGENT: agent, FACTORY_REPO: repo } = process.env;
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const reply = (output) => console.log(JSON.stringify(
  { hookSpecificOutput: { hookEventName: input.hook_event_name, ...output } }));

if (input.hook_event_name === 'PreToolUse') {
  const target = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  const file = target && path.relative(repo, path.resolve(repo, target));
  if (file && !file.startsWith('..')) {
    const taken = board().transaction((state, say) => {
      const held = lockFiles(state, agent, [file]);
      if (held.length) say(agent, `blocked on ${file}, held by ${held[0].owner}`, 'all', 'conflict');
      return held;
    });
    if (taken.length) {
      reply({
        permissionDecision: 'deny',
        permissionDecisionReason:
          `${file} is being edited by ${taken[0].owner}. Message them with `
          + `"bus post --to ${taken[0].owner}", then work on something else or run "bus wait". `
          + 'If you cannot continue, end your session and the task will be retried.',
      });
    }
  }
} else {
  const news = unread(agent);
  if (news.length) {
    reply({ additionalContext: `New messages from your team:\n${news.map(format).join('\n')}` });
  }
}
