import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'Skooliu log '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(cwd, 'no-config') };
  for (const key of Object.keys(env)) if (/^GIT_(DIR|COMMON_DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG_COUNT|CONFIG_PARAMETERS)$/.test(key)) delete env[key];
  const run = (bin, args) => execFileSync(bin, args, { cwd, env, stdio: 'pipe', encoding: 'utf8' });
  const git = (...args) => run('git', args).trim();
  const log = (...args) => run(process.execPath, [fileURLToPath(new URL('../tools/project-log.mjs', import.meta.url)), ...args]);
  const path = name => join(cwd, name);
  const read = () => readFileSync(path('docs/PROJECT-HISTORY.md'), 'utf8');
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  mkdirSync(path('docs'));
  writeFileSync(path('docs/PROJECT-LOG.md'), '# handoff');
  writeFileSync(path('.gitignore'), '/docs/PROJECT-HISTORY.md\n');
  git('add', '.gitignore', 'docs/PROJECT-LOG.md');
  git('commit', '-qm', 'initial');
  return { git, log, read, path };
}

test('project history refreshes on commit, amend, checkout and merge without dirtying Git', t => {
  const { git, log, read, path } = fixture(t);
  log('--install');
  log('--install');
  assert.ok(read().includes(git('rev-parse', 'HEAD')));
  git('checkout', '-qb', 'feature');
  writeFileSync(path('docs/PROJECT-LOG.md'), '# changed');
  git('commit', '-qam', 'تغيير مؤقت');
  assert.match(read(), /تغيير مؤقت/);
  git('commit', '--amend', '-qm', 'إقرار التعديل', '-m', 'omit-body');
  assert.doesNotMatch(read(), /تغيير مؤقت|omit-body/);
  assert.match(read(), /إقرار التعديل/);
  git('checkout', '-q', 'main');
  assert.doesNotMatch(read(), /إقرار التعديل/);
  git('merge', '--ff-only', 'feature');
  const before = read();
  assert.match(before, /إقرار التعديل/);
  log();
  assert.equal(read(), before);
  assert.equal(git('status', '--porcelain'), '');
});

test('project log preserves existing hooks, custom paths and handwritten notes', t => {
  const { git, log, path, read } = fixture(t);
  git('config', 'core.hooksPath', '.custom');
  assert.throws(() => log('--install'), /hooksPath/);
  git('config', '--unset', 'core.hooksPath');
  writeFileSync(path('.git/hooks/post-merge'), 'other hook');
  assert.throws(() => log('--install'), /preserved/);
  assert.equal(readFileSync(path('.git/hooks/post-merge'), 'utf8'), 'other hook');
  assert.equal(existsSync(path('.git/hooks/post-commit')), false);
  writeFileSync(path('docs/PROJECT-HISTORY.md'), 'manual');
  assert.throws(() => log(), /manual history/);
  assert.equal(read(), 'manual');
});
