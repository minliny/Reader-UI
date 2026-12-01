import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadCatalog, syncFonts } from './sync-fonts.mjs';

test('sync-fonts --write copies synced targets, skips unchanged, verifies verify-only, and detects tampering', () => {
  const catalog = loadCatalog();
  const root = mkdtempSync(join(tmpdir(), 'reader-sync-fonts-test-'));
  try {
    const harmonyDir = join(root, 'Reader-for-HarmonyOS');
    const androidDir = join(root, 'Reader-for-Android');
    const iosDir = join(root, 'Reader-for-iOS');
    mkdirSync(harmonyDir, { recursive: true });
    mkdirSync(androidDir, { recursive: true });
    mkdirSync(iosDir, { recursive: true });

    // Seed HarmonyOS verify-only InterVariable.ttf from canonical source
    const uiRoot = new URL('..', import.meta.url).pathname;
    const interSrc = join(uiRoot, 'fonts', 'InterVariable.ttf');
    const interDest = join(harmonyDir, 'entry/src/main/resources/rawfile/InterVariable.ttf');
    mkdirSync(join(harmonyDir, 'entry/src/main/resources/rawfile'), { recursive: true });
    writeFileSync(interDest, readFileSync(interSrc));

    const first = syncFonts({
      mode: '--write',
      target: 'all',
      targetDirs: { harmony: harmonyDir, android: androidDir, ios: iosDir },
    });
    assert.equal(first.status, 'PASS');
    assert.equal(first.copiedCount, 18); // 7 harmony + 3 android + 8 ios
    assert.equal(first.verifiedCount, 1); // InterVariable.ttf verify-only

    const check = syncFonts({
      mode: '--check',
      target: 'all',
      targetDirs: { harmony: harmonyDir, android: androidDir, ios: iosDir },
    });
    assert.equal(check.status, 'PASS');
    assert.equal(check.checkedOrSyncedCount, 19);

    const second = syncFonts({
      mode: '--write',
      target: 'all',
      targetDirs: { harmony: harmonyDir, android: androidDir, ios: iosDir },
    });
    assert.equal(second.copiedCount, 0);
    assert.equal(second.unchangedCount, 18);

    // Tamper one target font and verify --check rejects it
    const sansAndroid = join(androidDir, 'app/src/main/res/font/reader_sans.otf');
    writeFileSync(sansAndroid, 'tampered');
    assert.throws(
      () => syncFonts({ mode: '--check', target: 'android', targetDirs: { android: androidDir } }),
      /hash\/size mismatch/,
    );
    assert.ok(catalog.fonts.length >= 9);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
