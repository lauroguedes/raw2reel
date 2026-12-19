#!/usr/bin/env node
// raw2reel installer: copies the skill into your project (or ~/.claude/skills) so Claude Code can run it.
//   npx --allow-git=root github:lauroguedes/raw2reel                 install into ./.claude/skills/raw2reel
//                                                    --global        install into ~/.claude/skills/raw2reel (every project)
//                                                    --dir <path>    install into <path>/raw2reel (other agents' skill folders)
//                                                    --setup         install, then run the one-time setup (Python env + models)
//                                                    doctor | setup  run those on an existing install
// (--allow-git=root: npm 12 refuses packages from git unless allowed for the command; older npm ignores it)
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(PKG, 'skills', 'raw2reel');
const VERSION = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8')).version;
const argv = process.argv.slice(2);
const has = k => argv.includes(`--${k}`);
const opt = k => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const sub = argv.find(a => !a.startsWith('--') && a !== opt('dir'));
const say = m => console.log(m);
const tilde = p => p.startsWith(homedir()) ? '~' + p.slice(homedir().length) : p;

if (has('help') || sub === 'help') {
  say(`raw2reel ${VERSION}: raw talking-head video + a theme -> a finished reel, as a Claude Code skill

usage: npx --allow-git=root github:lauroguedes/raw2reel [--global | --dir <path>] [--setup]
       npx --allow-git=root github:lauroguedes/raw2reel doctor | setup

  (no flags)   install into ./.claude/skills/raw2reel (this project)
  --global     install into ~/.claude/skills/raw2reel (all your projects)
  --dir <path> install into <path>/raw2reel
  --setup      also run the one-time setup: Python env, SAM 2, BEN2, Whisper, renderer (~3.5 GB in ~/.raw2reel)
  doctor       check the tools and models
  setup        run the one-time setup`);
  process.exit(0);
}

const major = +process.versions.node.split('.')[0];
if (major < 18) { console.error(`raw2reel needs Node.js 18 or newer (this is ${process.versions.node})`); process.exit(1); }

const base = opt('dir') ? resolve(opt('dir')) : has('global') ? join(homedir(), '.claude', 'skills') : resolve('.claude', 'skills');
const target = join(base, 'raw2reel');
const cli = join(target, 'scripts', 'r2r.mjs');
const runCli = (...args) => { const r = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' }); process.exit(r.status ?? 1); };

if (sub === 'doctor' || sub === 'setup') {
  if (!existsSync(cli)) { console.error(`raw2reel is not installed at ${tilde(target)}: run npx --allow-git=root github:lauroguedes/raw2reel first`); process.exit(1); }
  runCli(sub, ...argv.filter(a => a !== sub));
}
if (sub) { console.error(`unknown command "${sub}" (try --help)`); process.exit(1); }

if (existsSync(target) && readdirSync(target).length) {
  const skill = existsSync(join(target, 'SKILL.md')) ? readFileSync(join(target, 'SKILL.md'), 'utf8') : '';
  if (!/^name:\s*raw2reel\s*$/m.test(skill) && !has('force')) {
    console.error(`${tilde(target)} exists and is not raw2reel; use --force to install over it`);
    process.exit(1);
  }
  say(`updating raw2reel in ${tilde(target)}`);
} else say(`installing raw2reel ${VERSION} into ${tilde(target)}`);
mkdirSync(target, { recursive: true });
cpSync(SRC, target, { recursive: true, force: true });

const shown = has('global') || opt('dir') ? tilde(cli) : relative(process.cwd(), cli);
say(`
done. Next:
  1. one-time setup (Python env + models, ~3.5 GB in ~/.raw2reel, 5-15 min):
       node ${shown} setup
  2. put your raw recording in a folder, open Claude Code there and type:
       /raw2reel my-video.mp4 the video explains <your theme>
     Claude edits it and writes out/<slug>-vertical.mp4 and out/<slug>-landscape.mp4.
docs: https://github.com/lauroguedes/raw2reel`);
if (has('setup')) runCli('setup', ...(has('clap') ? ['--clap'] : []));
