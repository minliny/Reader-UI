#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(SCRIPT_DIR, '..');
const USAGE = 'Usage: node scripts/sync-ui-assets.mjs --write|--check [--root <Reader-UI root>]';

function parseArgs(argv) {
  let mode = null;
  let root = null;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--write' || arg === '--check') {
      if (mode) {
        console.error(USAGE);
        process.exit(2);
      }
      mode = arg;
    } else if (arg === '--root') {
      const value = argv[++index];
      if (!value) {
        console.error(USAGE);
        process.exit(2);
      }
      root = resolve(value);
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else {
      console.error(`${USAGE}\nUnknown argument: ${arg}`);
      process.exit(2);
    }
  }
  if (!mode) {
    console.error(USAGE);
    process.exit(2);
  }
  return { mode, root };
}

const { mode, root } = parseArgs(process.argv.slice(2));
const effectiveRoot = root ?? DEFAULT_ROOT;
const sharedArgs = [mode, ...(root ? ['--root', root] : [])];

for (const script of ['generate-theme-tokens.mjs', 'generate-m1-ui.mjs']) {
  const result = spawnSync(process.execPath, [join(SCRIPT_DIR, script), ...sharedArgs], {
    cwd: effectiveRoot,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
