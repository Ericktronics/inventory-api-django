import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { renderPr } from '../lib/pr.mjs';
import { runGates } from '../agent/bus.mjs';
import { parseRequest } from '../factory.mjs';
import { ATTRIBUTION } from '../lib/attribution.mjs';
import {
  claimNext, endClaim, initialState, lockFiles, outcome, setPlan, STALE_MS,
} from '../lib/board.mjs';

const say = () => {};
const fresh = (agents = 2, budgetUsd = 5) =>
  initialState({ request: 'r', agents, budgetUsd, maxAttempts: 2 });
const tasks = [
  { id: 'a', title: 'A', description: 'a' },
  { id: 'b', title: 'B', description: 'b', after: ['a'] },
];

test('only one agent plans', () => {
  const state = fresh();
  assert.equal(claimNext(state, 'agent-1', 1, say).role, 'plan');
  assert.equal(claimNext(state, 'agent-2', 1, say), null);
});

test('dependencies wait and authors do not review themselves', () => {
  const state = fresh();
  setPlan(state, tasks);
  assert.equal(claimNext(state, 'agent-1', 1, say).task, 'a');
  assert.equal(claimNext(state, 'agent-2', 1, say), null);
  state.tasks[0].state = 'review';
  delete state.claims['agent-1'];
  assert.equal(claimNext(state, 'agent-1', 1, say), null);
  assert.equal(claimNext(state, 'agent-2', 1, say).role, 'review');
});

test('the budget caps concurrent sessions', () => {
  const state = fresh(2, 1);
  setPlan(state, [tasks[0], { id: 'c', title: 'C', description: 'c' }]);
  assert.equal(claimNext(state, 'agent-1', 1.5, say).allotUsd, 1);
  assert.equal(claimNext(state, 'agent-2', 1.5, say), null);
  endClaim(state, 'agent-1', null, say);
  assert.equal(state.spentUsd, 1);
});

test('a dead agent loses its claim', () => {
  const state = fresh();
  setPlan(state, tasks);
  claimNext(state, 'agent-1', 1, say, 0);
  assert.equal(claimNext(state, 'agent-2', 1, say, STALE_MS + 1).task, 'a');
  assert.equal(state.tasks[0].author, 'agent-2');
});

test('repeated failure fails the task and ends the run', () => {
  const state = fresh();
  setPlan(state, tasks);
  for (let i = 0; i < 2; i += 1) {
    claimNext(state, 'agent-1', 1, say);
    endClaim(state, 'agent-1', 0, say);
  }
  assert.equal(state.tasks[0].state, 'failed');
  assert.equal(outcome(state), 'incomplete');
});

test('file locks are exclusive and all or nothing', () => {
  const state = fresh();
  assert.deepEqual(lockFiles(state, 'agent-1', ['x']), []);
  assert.deepEqual(lockFiles(state, 'agent-2', ['y', 'x']), [{ file: 'x', owner: 'agent-1' }]);
  assert.equal(state.locks.y, undefined);
});

test('plans reject forward dependencies', () => {
  assert.throws(() => setPlan(fresh(), [tasks[1], tasks[0]]), /earlier task/);
});

test('attribution lines are detected in any commit message', () => {
  assert.match('fix: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>', ATTRIBUTION);
  assert.match('fix: x\n\nco-authored-by: someone <a@b.c>', ATTRIBUTION);
  assert.doesNotMatch('fix: remove the co-authored-by handling', ATTRIBUTION);
});

test('every possible agent has its own safe name', () => {
  const config = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
  assert.equal(new Set(config.agentNames).size, config.agentNames.length);
  assert.ok(config.agentNames.length >= config.maxAgents);
  for (const name of config.agentNames) assert.match(name, /^[a-z][a-z0-9-]*$/);
});

test('request files take optional headers', () => {
  const job = parseRequest('agents: 3\nbudget: 2\ndeliver: branch\n\nAdd a thing');
  assert.deepEqual(job, { agents: 3, budgetUsd: 2, deliver: 'branch', request: 'Add a thing' });
  assert.throws(() => parseRequest('agents: 99\n\nx'), /agents/);
  assert.throws(() => parseRequest('\n'), /no request/);
});

test('the pull request template is filled from the board without mentions', () => {
  const template = readFileSync(new URL('../../.github/pull_request_template.md', import.meta.url), 'utf8');
  const state = {
    request: 'Add a thing\nwith @testing-library',
    tasks: [{ id: 'a', title: 'A', summary: 'costs $1 & $&', state: 'done' }],
  };
  const { title, body } = renderPr(template, state, '20260101000000');
  assert.equal(title, 'factory: Add a thing');
  assert.match(body, /\*\*A\*\* \(`a`\): costs \$1 & \$&/);
  assert.doesNotMatch(body, /@testing|factory:summary|What does this change/);
  assert.match(body, /Reviewer checklist/);
});

test('a request may ask for its result to be merged', () => {
  assert.equal(parseRequest('deliver: merge\n\nx').deliver, 'merge');
  assert.throws(() => parseRequest('deliver: push\n\nx'), /deliver/);
});

test('gates run at the repository root from any subdirectory', () => {
  const repo = mkdtempSync(join(tmpdir(), 'factory-gates-'));
  execFileSync('git', ['init', '--quiet', repo]);
  mkdirSync(join(repo, 'nested'));
  const before = process.cwd();
  process.chdir(join(repo, 'nested'));
  try {
    assert.equal(runGates(['test -d nested']), null);
  } finally {
    process.chdir(before);
    rmSync(repo, { recursive: true });
  }
});

test('agents: auto sizes the run from the width of the plan', () => {
  const plan = (list) => `agents: auto\n\nx\n--- plan ---\n${JSON.stringify(list.map(
    ([id, ...after]) => ({ id, title: id, description: id, after })))}`;
  assert.equal(parseRequest(plan([['a']])).agents, 2);
  assert.equal(parseRequest(plan([['a'], ['b'], ['c', 'a', 'b']])).agents, 2);
  assert.equal(parseRequest(plan([['a'], ['b'], ['c'], ['d'], ['e']])).agents, 3);
});

test('a request may choose its model', () => {
  assert.equal(parseRequest('model: claude-sonnet-5-5\n\nx').model, 'claude-sonnet-5-5');
  assert.throws(() => parseRequest('model: --help\n\nx'), /model/);
});

test('a request file may carry its own plan', () => {
  const file = (plan) => `agents: 2\n\nAdd a thing\n\n--- plan ---\n${JSON.stringify(plan)}`;
  const job = parseRequest(file(tasks));
  assert.equal(job.request, 'Add a thing');
  assert.deepEqual(job.tasks, tasks);
  assert.throws(() => parseRequest(file([])), /non-empty/);
  assert.throws(() => parseRequest('x\n--- plan ---\nnot json'), SyntaxError);
});
