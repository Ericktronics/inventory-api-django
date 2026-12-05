// Seeds the run volume: a bare hub repository from a git bundle on stdin, plus an empty board.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { initialState, openBoard } from '../lib/board.mjs';

const dir = process.env.FACTORY_DIR;
const hub = path.join(dir, 'hub.git');
const bundle = path.join(dir, 'base.bundle');
fs.writeFileSync(bundle, fs.readFileSync(0));
execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=integration', hub]);
execFileSync('git', ['-C', hub, 'fetch', '--quiet', bundle, 'HEAD:refs/heads/integration']);
openBoard(dir).write(initialState(JSON.parse(process.env.FACTORY_RUN)));
