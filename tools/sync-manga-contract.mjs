import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'contracts/manga.ts');
const target = resolve(root, '../Reader-for-HarmonyOS/entry/src/main/ets/common/MangaContracts.ts');

/** Core owns wire semantics; Reader-UI owns this shared TypeScript projection. */
export function mangaContractProjection(text) {
  const sha = createHash('sha256').update(text).digest('hex');
  return `// Generated from Reader-UI/contracts/manga.ts. Do not edit.\n// SHA256 ${sha}\n` + text;
}

export function verifyMangaProjection({ sourcePath = source, targetPath = target } = {}) {
  assert.equal(
    existsSync(targetPath) ? readFileSync(targetPath, 'utf8') : null,
    mangaContractProjection(readFileSync(sourcePath, 'utf8')),
    'Generated manga projection is stale; run node tools/sync-manga-contract.mjs --write in Reader-UI',
  );
}

export function writeMangaProjection({
  sourcePath = source,
  targetPath = target,
  requireSiblingRepo = targetPath === target,
} = {}) {
  if (requireSiblingRepo) {
    const commonDir = dirname(targetPath);
    const siblingRoot = resolve(commonDir, '../../../../..');
    const siblingEts = resolve(commonDir, '..');
    if (!existsSync(siblingRoot) || !existsSync(siblingEts)) {
      throw new Error(
        `Missing Reader-for-HarmonyOS sibling checkout for manga contract projection: ${siblingRoot}`,
      );
    }
  }
  const expected = mangaContractProjection(readFileSync(sourcePath, 'utf8'));
  if (!existsSync(targetPath) || readFileSync(targetPath, 'utf8') !== expected) {
    mkdirSync(dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, expected);
  }
  verifyMangaProjection({ sourcePath, targetPath });
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  const mode = process.argv[2];
  assert.ok(
    process.argv.length === 3 && ['--check', '--write'].includes(mode),
    'Usage: sync-manga-contract.mjs --check|--write',
  );
  if (mode === '--write') {
    writeMangaProjection();
  } else {
    verifyMangaProjection();
  }
  console.log(`Manga TypeScript projection ${mode}: one canonical input; no schema, runtime or build executed`);
}
