import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const visualPath = join(ROOT, 'design/cover-change/cover-change.visual.json');
const referencePath = join(ROOT, 'design/cover-change/cover-change-reference.html');
const registryPath = join(ROOT, 'theme/registry.json');

const visual = JSON.parse(readFileSync(visualPath, 'utf8'));
const referenceBytes = readFileSync(referencePath);
const referenceHtml = referenceBytes.toString('utf8');
const registry = JSON.parse(readFileSync(registryPath, 'utf8'));

function computeColumns(contentWidth, fontScale = 1) {
  const { gridColumnGap, gridColumnDenominator, gridMinColumns, gridMaxColumns } = visual.numbers;
  const raw = Math.floor((contentWidth / fontScale + gridColumnGap) / gridColumnDenominator);
  return Math.max(gridMinColumns, Math.min(gridMaxColumns, raw));
}

test('cover-change visual contract matches locked provenance and role tokens', () => {
  assert.equal(visual.schemaVersion, 1);
  assert.equal(visual.id, 'book-detail-cover-change-sheet-v1');
  const actualSha = createHash('sha256').update(referenceBytes).digest('hex');
  assert.equal(actualSha, visual.provenance.referenceHtmlSha256);

  for (const [key, role] of Object.entries(visual.roles)) {
    assert.ok(
      registry.appRoles[role],
      `cover-change role ${key} -> ${role} must exist in theme/registry.json appRoles`,
    );
  }
});

test('cover-change visual contract keeps locked geometry, 3B toast rule, and copy', () => {
  const n = visual.numbers;
  assert.equal(n.drawerTopReserve, 145);
  assert.equal(n.drawerCornerRadius, 24);
  assert.equal(n.drawerSideInset, 20);
  assert.equal(n.drawerTabletMaxWidth, 720);
  assert.equal(n.gripWidth, 40);
  assert.equal(n.gripHeight, 5);
  assert.equal(n.gripMarginTop, 12);
  assert.equal(n.gripMarginBottom, 8);
  assert.equal(n.titleLineHeight, 32);
  assert.equal(n.closeIconSize, 18);
  assert.equal(n.closeHitSize, 44);
  assert.equal(n.coverAspectWidth, 5);
  assert.equal(n.coverAspectHeight, 7);
  assert.equal(n.coverRadius, 6);
  assert.equal(n.longPressDurationMs, 500);
  assert.equal(n.longPressCancelDragVp, 10);
  assert.equal(n.applySpinnerDelayMs, 300);
  assert.equal(n.urlPreviewDebounceMs, 500);
  assert.equal(n.toastBottomOffset, 98);
  assert.equal(n.urlDialogMaxWidth, 344);
  assert.equal(n.urlDialogPadding, 19);
  assert.equal(n.urlDialogRadius, 22);
  assert.equal(n.urlDialogTitleFontSize, 18);
  assert.equal(n.urlDialogTitleFontWeight, 700);
  assert.equal(n.urlDialogFieldHeight, 44);
  assert.equal(n.urlDialogFieldRadius, 10);
  assert.equal(n.urlDialogActionHeight, 44);

  assert.equal(visual.copy.sheetTitle, '封面更换');
  assert.equal(visual.copy.menuLabel, '更换封面');
  assert.equal(visual.copy.originalCellLabel, '原封面');
  assert.equal(visual.copy.footerHint, '点按封面即可应用');
  assert.equal(visual.copy.successToast, null);
  assert.ok(!visual.copy.footerHint.includes('长按预览'));
});

test('cover-change reference HTML stays consistent with visual contract', () => {
  assert.ok(!/跳过\s*\d+\s*个书源/.test(referenceHtml), 'reference HTML must not display skipped source counts');
  assert.ok(!referenceHtml.includes('skippedSources'), 'reference HTML must not reference skippedSources UI');
  assert.ok(!referenceHtml.includes('长按预览'), 'reference HTML must not advertise long-press preview');
  assert.ok(!referenceHtml.includes('34×4'), 'reference HTML must not contain stale 34x4 grip text');
  assert.ok(!referenceHtml.includes('已更换封面'), 'reference HTML must not show success toast copy (3B)');
  assert.ok(!referenceHtml.includes('与成功提示在同一位置'), 'reference HTML must not reference removed success toast');
  assert.ok(!referenceHtml.includes('111×156'), 'reference HTML must not contain stale 16px-inset cover math');
  assert.ok(referenceHtml.includes('.grip{width:40px;height:5px;border-radius:2.5px;background:var(--handle);margin:12px auto 8px;flex:none}'));
  assert.ok(referenceHtml.includes('.ttl{font-size:24px;font-weight:700;line-height:32px}'));
  assert.ok(referenceHtml.includes('const TOAST_Y=98;'));
  assert.ok(referenceHtml.includes('bottom:98px;'));
  assert.ok(referenceHtml.includes('max-width:344px') && referenceHtml.includes('border-radius:22px;padding:19px'));
  assert.ok(referenceHtml.includes(')>10)cancelLp()'), 'prototype long-press drag cancel must match 10vp');
  assert.ok(referenceHtml.includes("c.k==='orig'||c.k==='gen'"), 'prototype apply must treat gen as original');
  assert.ok(!/\.dlg\{|\.inp\{|\.dbtns\{/.test(referenceHtml), 'dead pre-json-import CSS must be removed');
});

test('cover-change column formula matches phone, narrow/large-font, and tablet profiles', () => {
  assert.equal(computeColumns(350, 1), 3, '390vp phone with 20vp insets -> 3 cols');
  assert.equal(computeColumns(280, 1), 2, '320vp narrow phone -> 2 cols');
  assert.equal(computeColumns(350, 1.3), 2, '390vp phone at 1.3x font scale -> 2 cols');
  assert.equal(computeColumns(680, 1), 6, '720vp tablet sheet with 20vp insets -> 6 cols');
  assert.equal(computeColumns(1200, 1), 6, 'clamped to max 6 cols');
  assert.equal(computeColumns(120, 1.6), 2, 'clamped to min 2 cols');
});
