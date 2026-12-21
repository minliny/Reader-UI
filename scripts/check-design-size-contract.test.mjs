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

test('quick control measurements follow the circular dock in both shipped mockups', () => {
  const quick = rule('readerControlQuick', 'readerControl.quickToDockDeadGap');
  for (const html of htmls) {
    assert.match(html, /novelDockStyle:\s*'circles'/);
    assert.match(html, /novelShowGrabber:\s*true/);
    const height = Number(html.match(/dockHeightPx = \(isPillDock \? \d+ : (\d+)\)/)?.[1]);
    const grabberStart = html.indexOf('const grabberHtml = hasGrabber');
    const dock = html.slice(grabberStart, html.indexOf('floatingControlBar = `', grabberStart));
    const nav = dock.match(/mx-3 mt-([\d.]+) h-\[(\d+)px\][^"]+grid grid-cols-4 items-center shrink-0"/);
    const button = dock.match(/h-\[(\d+)px\] flex flex-col items-center justify-center gap-([\d.]+) rd-pressable">\s*<div class="w-\[(\d+)px\] h-\[(\d+)px\] rounded-full/);
    const label = dock.match(/text-\[(\d+)px\] leading-none font-semibold/);
    const grab = dock.match(/pt-([\d.]+) pb-([\d.]+)[^>]+>\s*<div class="w-9 h-\[(\d+)px\]/);
    assert.ok(nav && button && label && grab, 're-measure the rendered circular dock if its markup changes');
    // One unit of the default spacing scale is 4 CSS pixels. The shell has a 1px border.
    assert.match(html, /rounded-\[24px\] border flex flex-col [^"\n]+\" style=\"height:\$\{dockHeightPx\}px/);
    const slotTop = 1 + 4 * (Number(grab[1]) + Number(grab[2])) + Number(grab[3]);
    const navMargin = 4 * Number(nav[1]);
    const navHeight = Number(nav[2]);
    const buttonHeight = Number(button[1]);
    const circle = Number(button[3]);
    assert.equal(Number(button[4]), circle);
    const circleOffset = (navHeight - circle - 4 * Number(button[2]) - Number(label[1])) / 2;
    assert.equal(quick.quickDockHeight, height);
    assert.equal(quick.quickSlotTop, slotTop);
    assert.equal(quick.quickSlotToNavigation, navMargin);
    assert.equal(quick.quickNavigationHeight, navHeight);
    assert.equal(quick.quickNavigationButtonHeight, buttonHeight);
    assert.equal(quick.quickSlotToNavTouch, navMargin + (navHeight - buttonHeight) / 2);
    assert.equal(quick.quickNavigationCircleSize, circle);
    for (const mode of ['auto', 'tts']) {
      const start = html.indexOf('id="novel-c1-stage-' + mode + '"');
      assert.ok(start > 0);
      const slot = html.slice(0, start).trimEnd().split('\n').at(-2);
      const slotHeight = Number(slot.match(/h-\[(\d+)px\]/)?.[1]);
      assert.equal(quick.quickSlotHeight, slotHeight);
      assert.equal(quick.quickNavigationCircleTop, slotTop + slotHeight + navMargin + circleOffset);
    }
    // The December home-card correction supersedes the mockup's 106px progress card.
    assert.equal(quick.quickHomeNaturalHeight, 76 + 10 + 108);
  }
});
