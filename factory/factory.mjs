// Host side of the factory: turns a plain text request into a run of agent containers.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ATTRIBUTION } from './lib/attribution.mjs';
import { initialState, setPlan } from './lib/board.mjs';
import { renderPr, SECRET } from './lib/pr.mjs';

const here = import.meta.dirname;
const root = path.dirname(here);
// Overridable, so that a change to the factory can be rehearsed without touching the live image.
const IMAGE = process.env.FACTORY_IMAGE || 'inventory-factory';
const BASE_BRANCH = 'main';
const AUTH = ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN'];
const config = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));

const docker = (args, options = {}) =>
  execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 200 * 1024 * 1024, ...options });
const mount = (id) => ['-v', `factory-${id}:/run/factory`];
const runDir = (id) => path.join(here, 'runs', id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A plan written in advance spares the factory its own planning session. It is validated here,
// so a bad one fails before any container or volume exists.
function parsePlan(json) {
  const tasks = JSON.parse(json);
  setPlan(initialState({}), tasks);
  return tasks;
}

// The most tasks that sit at the same dependency depth, which is how many can be built at once.
export function planWidth(tasks) {
  const depth = new Map();
  for (const task of tasks) {
    depth.set(task.id, 1 + Math.max(0, ...(task.after ?? []).map((id) => depth.get(id))));
  }
  const levels = [...depth.values()];
  return Math.max(...levels.map((level) => levels.filter((other) => other === level).length));
}

// Two is the floor because nobody reviews their own work.
function sizeFor(tasks) {
  if (!tasks) return config.agents;
  return Math.min(config.maxAutoAgents, Math.max(2, planWidth(tasks)));
}

// Optional "key: value" header lines, the request in plain words, then an optional plan.
export function parseRequest(text) {
  const options = { agents: config.agents, budgetUsd: config.budgetUsd, deliver: 'none' };
  const lines = text.replace(/\r/g, '').split('\n');
  while (lines.length) {
    const header = /^(agents|budget|deliver|model):\s*(\S+)\s*$/.exec(lines[0]);
    if (!header) break;
    const [, key, value] = header;
    if (key === 'agents') options.agents = value === 'auto' ? value : Number(value);
    if (key === 'budget') options.budgetUsd = Number(value);
    if (key === 'deliver') options.deliver = value;
    if (key === 'model') options.model = value;
    lines.shift();
  }
  const [body, plan, ...extra] = lines.join('\n').split(/^--- plan ---$/m);
  if (extra.length) throw new Error('the request file may contain only one plan');
  const request = body.trim();
  if (!request) throw new Error('the request file has no request text');
  const tasks = plan === undefined ? undefined : parsePlan(plan);
  if (options.agents === 'auto') options.agents = sizeFor(tasks);
  if (!Number.isInteger(options.agents) || options.agents < 1 || options.agents > config.maxAgents) {
    throw new Error(`agents must be "auto" or 1-${config.maxAgents}`);
  }
  if (options.model && !/^claude-[a-z0-9-]+$/.test(options.model)) {
    throw new Error('model must be a Claude model id');
  }
  if (!(options.budgetUsd > 0)) throw new Error('budget must be a positive number of US dollars');
  if (!['none', 'branch', 'pr', 'merge'].includes(options.deliver)) {
    throw new Error('deliver must be "none", "branch", "pr" or "merge"');
  }
  return { ...options, request, ...(tasks && { tasks }) };
}

const git = (...args) => execFileSync('git', ['-C', root, ...args],
  { encoding: 'utf8', maxBuffer: 200 * 1024 * 1024 });
const publishes = (job) => ['pr', 'merge'].includes(job.deliver);

// A run starts from HEAD, so a merging run must start from exactly what is already on main.
// Anything else in HEAD would reach main without anyone having asked for it.
function assertOnBase() {
  git('fetch', '--quiet', 'origin', BASE_BRANCH);
  if (git('branch', '--show-current').trim() !== BASE_BRANCH
    || git('status', '--porcelain', '--untracked-files=no').trim()
    || git('rev-parse', 'HEAD') !== git('rev-parse', `origin/${BASE_BRANCH}`)) {
    throw new Error(
      `deliver: merge needs a clean "${BASE_BRANCH}" checkout that matches origin/${BASE_BRANCH}`);
  }
}

// The repository's own CI sees a different machine than the factory does, so wait for it too.
// Waiting on "any check" is not enough: a third-party check can pass before CI has even started.
// So wait for the workflow runs of exactly this commit, then for whatever else is attached.
export async function waitForChecks(url, sha, { attempts = 60, delayMs = 5000 } = {}) {
  if (!fs.existsSync(path.join(root, '.github', 'workflows'))) return;
  const gh = (args, options) => spawnSync('gh', args, { cwd: root, encoding: 'utf8', ...options });
  const passes = (args) => gh(args, { stdio: 'inherit' }).status === 0;
  const listRuns = () => JSON.parse(gh(['run', 'list', '--commit', sha, '--event', 'pull_request',
    '--json', 'databaseId']).stdout || '[]');
  let runs = listRuns();
  for (let attempt = 1; !runs.length; attempt += 1) {
    if (attempt >= attempts) throw new Error(`not merged: CI never started for ${url}`);
    await sleep(delayMs);
    runs = listRuns();
  }
  const green = runs.every((run) => passes(['run', 'watch', String(run.databaseId), '--exit-status']))
    && passes(['pr', 'checks', url, '--watch', '--fail-fast']);
  if (!green) throw new Error(`not merged: CI did not pass for ${url}`);
}

// Merges exactly the commit that passed the gates, then brings the checkout up to date.
async function merge(id, url) {
  const head = git('rev-parse', `factory/${id}`).trim();
  await waitForChecks(url, head);
  execFileSync('gh', ['pr', 'merge', url, '--merge', '--admin', '--match-head-commit', head],
    { cwd: root, stdio: 'inherit' });
  git('pull', '--quiet', '--ff-only', 'origin', BASE_BRANCH);
  console.log(`merged into ${BASE_BRANCH}: ${url}`);
}

function build() {
  const backend = fs.existsSync(path.join(root, 'backend', 'pyproject.toml')) ? 'backend' : '.';
  docker(['build', '-f', path.join(here, 'Dockerfile'), '--build-arg', `BACKEND_DIR=${backend}`,
    '-t', IMAGE, root], { stdio: 'inherit' });
}

// A short-lived offline container with the run volume mounted.
const once = (id, command, options = {}, extra = []) => docker(
  ['run', '--rm', '-i', '--network', 'none', ...mount(id), ...extra, IMAGE, ...command], options);

function assertRunId(id) {
  if (!/^\d{14}$/.test(id ?? '')) throw new Error('expected a run id, such as 20260101120000');
}

async function run(file, { fake = false } = {}) {
  const job = parseRequest(fs.readFileSync(file, 'utf8'));
  const envFile = path.join(here, '.env');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const auth = AUTH.filter((name) => process.env[name]);
  if (!fake && !auth.length) throw new Error(`set ${AUTH.join(' or ')} in factory/.env`);
  // Find a missing GitHub login now, not after the run has been paid for.
  if (!fake && publishes(job)) execFileSync('gh', ['auth', 'status'], { stdio: 'ignore' });
  if (!fake && job.deliver === 'merge') assertOnBase();

  const id = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const out = runDir(id);
  fs.mkdirSync(out, { recursive: true });
  console.log(`run ${id}: ${job.agents} agents, budget $${job.budgetUsd}${fake ? ' (fake claude)' : ''}`);

  // Agents start from the committed HEAD. Uncommitted and ignored files never leave the host.
  const base = path.join(out, 'base.bundle');
  execFileSync('git', ['-C', root, 'bundle', 'create', '--quiet', base, 'HEAD']);
  docker(['volume', 'create', `factory-${id}`]);
  const seed = {
    request: job.request, tasks: job.tasks, agents: job.agents,
    budgetUsd: job.budgetUsd, maxAttempts: config.maxAttempts,
  };
  once(id, ['node', '/opt/factory/agent/init.mjs'], { input: fs.readFileSync(base) },
    ['-e', `FACTORY_RUN=${JSON.stringify(seed)}`]);

  // A name identifies an agent everywhere: container, log file, messages and commits.
  const agents = config.agentNames.slice(0, job.agents);
  const names = agents.map((agent) => `factory-${id}-${agent}`);
  const stop = () => {
    spawnSync('docker', ['rm', '-f', ...names]);
    process.exit(130);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  const exits = names.map((name, i) => {
    // "-e NAME" without a value keeps the credential out of the process list.
    const access = fake
      ? ['--network', 'none', '-e', 'CLAUDE_BIN=/opt/factory/test/fake-claude.mjs',
        '-e', 'FACTORY_POLL_MS=500']
      : auth.flatMap((key) => ['-e', key]);
    if (job.model) access.push('-e', `FACTORY_MODEL=${job.model}`);
    docker(['run', '-d', '--name', name, '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
      '--memory', '4g', '--pids-limit', '512', ...mount(id),
      '-e', `FACTORY_AGENT=${agents[i]}`, ...access, IMAGE]);
    const logs = spawn('docker', ['logs', '-f', name]);
    const sink = fs.createWriteStream(path.join(out, `${agents[i]}.log`));
    for (const stream of [logs.stdout, logs.stderr]) {
      stream.on('data', (chunk) => {
        sink.write(chunk);
        process.stdout.write(chunk);
      });
    }
    return new Promise((resolve) => logs.on('close', resolve));
  });
  await Promise.all(exits);
  process.off('SIGINT', stop);
  process.off('SIGTERM', stop);
  docker(['rm', '-f', ...names]);

  // The final gates may need npm to install packages. This container gets no credential.
  const report = spawnSync('docker', ['run', '--rm', ...(fake ? ['--network', 'none'] : []),
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', ...mount(id),
    '-e', 'FACTORY_AGENT=verifier', IMAGE, 'node', '/opt/factory/agent/report.mjs'],
  { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  const reportFile = path.join(out, 'report.md');
  fs.writeFileSync(reportFile, report.stdout + report.stderr);
  console.log(`\n${report.stdout.split('\n')[0]}\nreport: ${path.relative(root, reportFile)}`);
  // A rehearsal with the fake agent must never publish anything.
  if (publishes(job) && report.status === 0 && !fake) {
    const url = openPr(id);
    if (job.deliver === 'merge') await merge(id, url);
  } else if (job.deliver === 'branch' && report.status === 0) collect(id);
  else console.log(`bring the code over with: node factory/factory.mjs collect ${id}`);
  return report.status;
}

// Runs requests one after another, each starting from what the one before merged. Every file is
// checked first, and the chain stops at the first run that fails.
async function chain(files, flags) {
  if (!files.length) throw new Error('usage: run <request.txt> [more.txt ...] [--fake]');
  const jobs = files.map((file) => parseRequest(fs.readFileSync(file, 'utf8')));
  if (jobs.slice(0, -1).some((job) => job.deliver !== 'merge')) {
    throw new Error('to run several requests, all but the last need "deliver: merge"');
  }
  for (const file of files) {
    const status = await run(file, flags);
    if (status !== 0) return status;
  }
  return 0;
}

// Copies the integration branch into a new local branch. Nothing is pushed or merged.
function collect(id) {
  assertRunId(id);
  const bundle = path.join(runDir(id), 'result.bundle');
  const data = once(id, ['git', '-C', '/run/factory/hub.git', 'bundle', 'create', '-', 'integration'],
    { encoding: 'buffer' });
  fs.mkdirSync(runDir(id), { recursive: true });
  fs.writeFileSync(bundle, data);
  git('fetch', '--quiet', bundle, 'integration');
  if (ATTRIBUTION.test(git('log', '--format=%B', 'HEAD..FETCH_HEAD'))) {
    throw new Error('refusing to create the branch: a commit has a Co-Authored-By or attribution line');
  }
  git('branch', `factory/${id}`, 'FETCH_HEAD');
  console.log(`created local branch factory/${id}`);
}

// Publishes a successful run as a pull request. Only the run's own branch is ever pushed.
function openPr(id) {
  assertRunId(id);
  const reportFile = path.join(runDir(id), 'report.md');
  const passed = fs.existsSync(reportFile)
    && fs.readFileSync(reportFile, 'utf8').startsWith('# Factory run: success, gates passed');
  if (!passed) throw new Error(`run ${id} has not finished successfully, so no pull request`);

  const branch = `factory/${id}`;
  if (!git('branch', '--list', branch).trim()) collect(id);
  git('fetch', '--quiet', 'origin', BASE_BRANCH);
  const changes = git('log', '-p', '--format=%B', `origin/${BASE_BRANCH}..${branch}`);

  const state = JSON.parse(once(id, ['cat', '/run/factory/state.json']));
  const template = fs.readFileSync(path.join(root, '.github', 'pull_request_template.md'), 'utf8');
  const { title, body } = renderPr(template, state, id);
  if (SECRET.test(changes) || SECRET.test(body)) {
    throw new Error('refusing to publish: the changes contain what looks like an Anthropic credential');
  }
  const bodyFile = path.join(runDir(id), 'pr.md');
  fs.writeFileSync(bodyFile, body);

  git('push', '--quiet', 'origin', `refs/heads/${branch}:refs/heads/${branch}`);
  const url = execFileSync('gh', ['pr', 'create', '--base', BASE_BRANCH, '--head', branch,
    '--title', title, '--body-file', bodyFile],
  { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
  console.log(url);
  return url;
}

function status(id) {
  assertRunId(id);
  console.log(once(id, ['sh', '-c', 'bus status; echo; bus log'], {}, ['-e', 'FACTORY_AGENT=host']));
}

// Polls instead of using fs.watch, so a file is only picked up once it has stopped changing.
async function watch(flags) {
  const inbox = path.join(here, 'inbox');
  const processed = path.join(inbox, 'processed');
  fs.mkdirSync(processed, { recursive: true });
  console.log(`watching ${path.relative(root, inbox)}/*.txt`);
  for (;;) {
    const ready = fs.readdirSync(inbox).sort().find((name) => name.endsWith('.txt')
      && Date.now() - fs.statSync(path.join(inbox, name)).mtimeMs > 3000);
    if (ready) {
      // Move it first, so a request that fails is not retried forever and billed again.
      const taken = path.join(processed, `${Date.now()}-${ready}`);
      fs.renameSync(path.join(inbox, ready), taken);
      try {
        await run(taken, flags);
      } catch (error) {
        console.error(`${ready}: ${error.message}`);
      }
    }
    await sleep(2000);
  }
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals } = parseArgs(
    { allowPositionals: true, options: { fake: { type: 'boolean' } } });
  const [name, ...rest] = positionals;
  const [argument] = rest;
  const commands = {
    build,
    run: async () => { process.exitCode = await chain(rest, values); },
    watch: () => watch(values),
    status: () => status(argument),
    collect: () => collect(argument),
    pr: () => openPr(argument),
  };
  try {
    if (!Object.hasOwn(commands, name)) throw new Error(`commands: ${Object.keys(commands).join(', ')}`);
    await commands[name]();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
