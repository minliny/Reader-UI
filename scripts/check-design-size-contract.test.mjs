import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contract = JSON.parse(
  readFileSync(join(ROOT, 'design/harmonyos-ui-redesign/design-size-contract.json'), 'utf8'),
);
const htmlFiles = [
  'design/harmonyos-ui-redesign/reader-harmonyos-ui-current-app.html',
  'design/harmonyos-ui-redesign/reader-harmonyos-ui-redesign.html',
];
const htmls = htmlFiles.map(file => readFileSync(join(ROOT, file), 'utf8'));

function rule(group, id) {
  const found = contract.dumpLayoutBudgets[group].find(entry => entry.id === id);
  assert.ok(found, `missing ${group}.${id}`);
  return found;
}

test('design size contract keeps shipped shelf pill and source footer windows', () => {
  assert.equal(contract.schemaVersion, 1);
  assert.equal(contract.specName, '墨纸青松 2.0');
  for (const id of ['bookshelf.viewCoverPill', 'bookshelf.viewListPill']) {
    const pill = rule('bookshelf', id);
    assert.deepEqual(pill.width, [33, 35], `${id}.width`);
    assert.deepEqual(pill.height, [33, 35], `${id}.height`);
    assert.equal(pill.severity, 'BLOCK');
  }
  const footer = rule('sourceManagement', 'sourceManagement.footerButtons');
  assert.deepEqual(footer.height, [42, 46], 'sourceManagement.footerButtons.height');
  assert.equal(footer.severity, 'BLOCK');
  assert.equal(contract.constants.sourceManagement.footerHeight, 44);
  assert.ok(
    contract.constants.sourceManagement.footerHeight >= footer.height[0] &&
      contract.constants.sourceManagement.footerHeight <= footer.height[1],
    'constants.sourceManagement.footerHeight must lie within sourceManagement.footerButtons.height',
  );

  const dock = rule('readerControlQuick', 'readerControl.dockHeight');
  assert.equal(contract.constants.READER_CONTROL_REGULAR_DOCK_HEIGHT, 330);
  assert.ok(
    contract.constants.READER_CONTROL_REGULAR_DOCK_HEIGHT >= dock.height[0] &&
      contract.constants.READER_CONTROL_REGULAR_DOCK_HEIGHT <= dock.height[1],
    'READER_CONTROL_REGULAR_DOCK_HEIGHT must lie within readerControl.dockHeight.height',
  );

  const chapterCard = rule('readerControlQuick', 'readerControl.chapterProgressCard');
  assert.equal(contract.constants.READER_CONTROL_HOME_CHAPTER_PROGRESS_HEIGHT, 108);
  assert.ok(
    contract.constants.READER_CONTROL_HOME_CHAPTER_PROGRESS_HEIGHT >= chapterCard.height[0] &&
      contract.constants.READER_CONTROL_HOME_CHAPTER_PROGRESS_HEIGHT <= chapterCard.height[1],
    'READER_CONTROL_HOME_CHAPTER_PROGRESS_HEIGHT must lie within readerControl.chapterProgressCard.height',
  );
});

test('shelf rail reference HTML matches contract geometry and the 44vp touch target', () => {
  assert.equal(htmls[0], htmls[1], 'current-app and redesign references must stay synced');
  for (const html of htmls) {
    assert.match(
      html,
      /\.rd-shelf-rail\s*\{[^}]*width:\s*88px;[^}]*height:\s*44px;[^}]*padding:\s*5px;[^}]*gap:\s*10px;[^}]*\}/s,
    );
    assert.match(
      html,
      /\.rd-shelf-rail-btn\s*\{[^}]*width:\s*34px;[^}]*height:\s*34px;[^}]*\}/s,
    );
    assert.match(
      html,
      /\.rd-shelf-rail-btn::after\s*\{[^}]*inset:\s*-5px;[^}]*\}/s,
    );
    assert.ok(html.includes("state.shelfMode==='cover'?0:44"));
  }
  // The 34x34 drawn pill plus the -5px inset overlay is a 44x44 hit target, matching
  // HarmonyOS BOOKSHELF_VIEW_SEGMENT_TARGET_SIZE without inflating the R12 painted box.
  assert.equal(34 + 5 * 2, 44);
});
