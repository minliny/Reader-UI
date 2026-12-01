import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SYNC_SCRIPT = join(ROOT, 'scripts/sync-ui-assets.mjs');
const TOKENS_SCRIPT = join(ROOT, 'scripts/generate-theme-tokens.mjs');

function runNode(script, args, cwd = ROOT) {
  return spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
}

test('sync-ui-assets --check passes on the repository and manifest omits Harmony commit pins', () => {
  const checked = runNode(SYNC_SCRIPT, ['--check']);
  assert.equal(checked.status, 0, checked.stderr);
  const manifest = JSON.parse(readFileSync(join(ROOT, 'reader_ebook_runtime/manifest.json'), 'utf8'));
  assert.equal(Object.hasOwn(manifest, 'harmonyCommit'), false);
  assert.equal(Object.hasOwn(manifest, 'm1HarmonyCommit'), false);
});

test('sync-ui-assets detects partial token-only updates and restores parity on --write', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'reader-ui-sync-'));
  try {
    for (const rel of [
      'theme',
      'design/source-switch/source-switch.visual.json',
      'reader_ebook_runtime',
      'scripts/generate-theme-tokens.mjs',
      'scripts/generate-m1-ui.mjs',
      'scripts/sync-ui-assets.mjs',
    ]) {
      cpSync(join(ROOT, rel), join(tempRoot, rel), { recursive: true });
    }

    const initial = runNode(SYNC_SCRIPT, ['--check', '--root', tempRoot], tempRoot);
    assert.equal(initial.status, 0, initial.stderr);

    const registryPath = join(tempRoot, 'theme/registry.json');
    const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
    const firstRole = Object.keys(registry.appRoles)[0];
    registry.appRoles[firstRole].day.r = (registry.appRoles[firstRole].day.r + 1) % 256;
    writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`);

    const tokensOnly = runNode(TOKENS_SCRIPT, ['--write', '--root', tempRoot], tempRoot);
    assert.equal(tokensOnly.status, 0, tokensOnly.stderr);

    const staleCheck = runNode(SYNC_SCRIPT, ['--check', '--root', tempRoot], tempRoot);
    assert.notEqual(staleCheck.status, 0, 'partial token-only write must leave manifest stale');
    assert.match(staleCheck.stderr, /Generated file drift: reader_ebook_runtime\/manifest\.json/);

    const synced = runNode(SYNC_SCRIPT, ['--write', '--root', tempRoot], tempRoot);
    assert.equal(synced.status, 0, synced.stderr);

    const finalCheck = runNode(SYNC_SCRIPT, ['--check', '--root', tempRoot], tempRoot);
    assert.equal(finalCheck.status, 0, finalCheck.stderr);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
