#!/usr/bin/env node
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_UI_ROOT = resolve(SCRIPT_DIR, '..');
const VALID_TARGETS = ['harmony', 'android', 'ios'];
const USAGE =
  'Usage: node scripts/sync-fonts.mjs --write|--check [--target harmony|android|ios|all] [--workspace <dir>] [--ui-root <dir>] [--harmony-dir <dir>] [--android-dir <dir>] [--ios-dir <dir>]';

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function parseArgs(argv) {
  let mode = null;
  let target = 'all';
  let workspaceRoot = process.env.READER_WORKSPACE_ROOT
    ? resolve(process.env.READER_WORKSPACE_ROOT)
    : null;
  let uiRoot = DEFAULT_UI_ROOT;
  const targetDirs = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--write' || arg === '--check') {
      if (mode) {
        throw new Error(USAGE);
      }
      mode = arg;
    } else if (arg === '--target') {
      target = argv[++index];
      if (!target || (target !== 'all' && !VALID_TARGETS.includes(target))) {
        throw new Error(USAGE);
      }
    } else if (arg === '--workspace') {
      const value = argv[++index];
      if (!value) throw new Error(USAGE);
      workspaceRoot = resolve(value);
    } else if (arg === '--ui-root') {
      const value = argv[++index];
      if (!value) throw new Error(USAGE);
      uiRoot = resolve(value);
    } else if (arg === '--harmony-dir' || arg === '--android-dir' || arg === '--ios-dir') {
      const key = arg.slice(2, -4);
      const value = argv[++index];
      if (!value) throw new Error(USAGE);
      targetDirs[key] = resolve(value);
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else {
      throw new Error(`${USAGE}\nUnknown argument: ${arg}`);
    }
  }

  if (!mode) {
    throw new Error(USAGE);
  }
  return { mode, target, workspaceRoot, uiRoot, targetDirs };
}

function resolveTargetRepoDir(targetName, uiRoot, workspaceRoot, explicitDirs) {
  if (explicitDirs[targetName]) return explicitDirs[targetName];
  const base = workspaceRoot ?? resolve(uiRoot, '..');
  const dirNames = {
    harmony: 'Reader-for-HarmonyOS',
    android: 'Reader-for-Android',
    ios: 'Reader-for-iOS',
  };
  return resolve(base, dirNames[targetName]);
}

function copyAtomic(sourcePath, destinationPath) {
  mkdirSync(dirname(destinationPath), { recursive: true });
  const tempPath = `${destinationPath}.tmp-${process.pid}`;
  try {
    copyFileSync(sourcePath, tempPath);
    renameSync(tempPath, destinationPath);
  } catch (error) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

export function loadCatalog(uiRoot = DEFAULT_UI_ROOT) {
  const catalogPath = resolve(uiRoot, 'fonts', 'catalog.json');
  if (!existsSync(catalogPath)) {
    throw new Error(`Missing canonical font catalog: ${catalogPath}`);
  }
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.fonts) || catalog.fonts.length === 0) {
    throw new Error(`Invalid font catalog schema: ${catalogPath}`);
  }
  return catalog;
}

export function syncFonts({
  mode,
  target = 'all',
  uiRoot = DEFAULT_UI_ROOT,
  workspaceRoot = null,
  targetDirs = {},
}) {
  const catalog = loadCatalog(uiRoot);
  const selectedTargets = target === 'all' ? VALID_TARGETS : [target];
  const fontsDir = resolve(uiRoot, catalog.canonicalSource || 'fonts');

  // Always verify canonical sources and licenses first.
  const sourcePaths = new Map();
  for (const entry of catalog.fonts) {
    const sourcePath = resolve(fontsDir, entry.file);
    const licensePath = resolve(fontsDir, entry.license);
    if (!existsSync(sourcePath)) {
      throw new Error(`Missing canonical font source: ${sourcePath}`);
    }
    if (!existsSync(licensePath)) {
      throw new Error(`Missing canonical font license: ${licensePath}`);
    }
    const stat = lstatSync(sourcePath);
    if (stat.size !== entry.bytes || sha256File(sourcePath) !== entry.sha256) {
      throw new Error(`Canonical font digest/size mismatch: ${entry.file}`);
    }
    sourcePaths.set(entry.file, sourcePath);
  }

  const results = [];
  const errors = [];

  for (const targetName of selectedTargets) {
    const repoDir = resolveTargetRepoDir(targetName, uiRoot, workspaceRoot, targetDirs);
    if (!existsSync(repoDir)) {
      errors.push(`Missing target repository for ${targetName}: ${repoDir}`);
      continue;
    }

    for (const entry of catalog.fonts) {
      const mapping = entry.targets?.[targetName];
      if (!mapping) continue;
      const destPath = resolve(repoDir, mapping.path);
      const sourcePath = sourcePaths.get(entry.file);
      const exists = existsSync(destPath);
      const matches = exists && lstatSync(destPath).size === entry.bytes && sha256File(destPath) === entry.sha256;

      if (mode === '--check') {
        if (!matches) {
          errors.push(
            `${targetName}:${mapping.path} ${exists ? 'hash/size mismatch' : 'missing'} (expected ${entry.sha256.slice(0, 12)})`,
          );
        } else {
          results.push({ target: targetName, path: mapping.path, mode: mapping.mode, action: 'ok' });
        }
        continue;
      }

      if (mapping.mode === 'verify-only') {
        if (!matches) {
          errors.push(`${targetName}:${mapping.path} verify-only asset out of sync`);
        } else {
          results.push({ target: targetName, path: mapping.path, mode: mapping.mode, action: 'verified' });
        }
        continue;
      }

      if (matches) {
        results.push({ target: targetName, path: mapping.path, mode: mapping.mode, action: 'unchanged' });
      } else {
        copyAtomic(sourcePath, destPath);
        results.push({ target: targetName, path: mapping.path, mode: mapping.mode, action: 'copied' });
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }

  return {
    status: 'PASS',
    mode: mode.slice(2),
    targets: selectedTargets,
    checkedOrSyncedCount: results.length,
    copiedCount: results.filter(item => item.action === 'copied').length,
    unchangedCount: results.filter(item => item.action === 'unchanged').length,
    verifiedCount: results.filter(item => item.action === 'verified' || item.action === 'ok').length,
    results,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const parsed = parseArgs(process.argv.slice(2));
    const report = syncFonts(parsed);
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
