// Skooliu project history. Install a reviewed copy outside the working tree.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trimEnd();
const marker = '<!-- Skooliu: generated from Git -->';
const installed = 'skooliu-history.mjs';
const events = ['post-commit', 'post-merge', 'post-checkout', 'post-rewrite'];
const target = 'docs/PROJECT-HISTORY.md';

function replace(path, content, mode) {
  const temp = path + '.' + process.pid + '.tmp';
  writeFileSync(temp, content, { flag: 'wx', mode });
  renameSync(temp, path);
}

function install() {
  const config = spawnSync('git', ['config', '--get', 'core.hooksPath']);
  if (config.status !== 1) {
    throw Error('Custom hooksPath exists. Keep the existing hooks and run the log manually.');
  }
  const dir = resolve(git('rev-parse', '--git-common-dir'), 'hooks');
  mkdirSync(dir, { recursive: true });
  const source = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  const shell = [
    '#!/bin/sh',
    '# Skooliu local history',
    'if [ -d docs ] && [ -f docs/PROJECT-LOG.md ]; then',
    '  node "$(dirname "$0")/skooliu-history.mjs" --quiet || echo "Skooliu: refresh project history manually." >&2',
    'fi',
    'exit 0',
    ''
  ].join('\n');
  // Check every destination before writing. Do not replace another tool's hook.
  const files = [[installed, source], ...events.map(name => [name, shell])];
  for (const [name, content] of files) {
    const path = join(dir, name);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || readFileSync(path, 'utf8') !== content)) {
      throw Error('Existing hook or helper preserved: ' + name);
    }
  }
  for (const [name, content] of files) {
    const path = join(dir, name);
    if (!existsSync(path)) writeFileSync(path, content, { flag: 'wx', mode: 0o755 });
    if (name !== installed) chmodSync(path, 0o755);
  }
}

function refresh(quiet) {
  const root = git('rev-parse', '--show-toplevel');
  process.chdir(root);
  if (!lstatSync('docs').isDirectory() || !existsSync('docs/PROJECT-LOG.md')) throw Error('Missing Skooliu log');
  const prior = lstatSync(target, { throwIfNoEntry: false });
  if (prior && (!prior.isFile() || !readFileSync(target, 'utf8').startsWith(marker + '\n'))) {
    throw Error('Refusing to overwrite a manual history file.');
  }
  const history = git('log', '--no-show-signature', '--no-notes', '--no-decorate', '--no-color',
    '--format=%H%x09%cs%x09%s', 'HEAD').split('\n');
  const rows = history.map(line => '    ' + line.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' '));
  const output = [marker, '# سجل تعديلات Skooliu', '',
    'من الأحدث إلى الأقدم في الفرع الحالي. لكل تعديل معرّف Git وتاريخ الحفظ وعنوان التغيير.',
    'القرارات والمهام المؤجلة في [سجل المشروع](PROJECT-LOG.md). هذا الفهرس محلي ويتجدد من Git.',
    '', ...rows, ''].join('\n');
  if (!prior || readFileSync(target, 'utf8') !== output) replace(target, output, 0o600);
  if (!quiet) {
    console.log(target, history.length, git('rev-parse', '--is-shallow-repository') === 'true' ? '(shallow clone)' : '');
    console.log(rows.slice(0, 8).join('\n'));
  }
}

const option = process.argv[2];
if (option && !['--install', '--quiet'].includes(option)) throw Error('Expected --install or --quiet');
if (option === '--install') install();
refresh(option === '--quiet');
