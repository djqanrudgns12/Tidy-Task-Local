import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { computeSiteFacts } from '../scripts/site-facts.mjs';
import { TOOL_REGISTRY, TIMER_TOOLS, PICKER_TOOLS, SCOREBOARD_TOOLS } from '../../src/lib/toolkit/registry.js';
import { TIDY_THEMES } from '../../src/lib/themes.js';
import { TOOLKIT_THEMES } from '../../src/lib/toolkit/themes.js';
import { FONT_CATALOG } from '../../src/lib/fonts/fontCatalog.js';
import { DDAY_ICONS } from '../../src/lib/dday/ddayModel.js';

const facts = await computeSiteFacts();
test('사이트 수치는 앱의 실제 목록 및 글꼴 변형 합계와 일치한다', () => {
  const families = FONT_CATALOG.flatMap(category => category.families);
  assert.deepEqual(facts, {
    toolCount: TOOL_REGISTRY.length, timerCount: TIMER_TOOLS.length,
    pickerCount: PICKER_TOOLS.length, scoreboardCount: SCOREBOARD_TOOLS.length,
    themeCount: TIDY_THEMES.length, themeComboCount: TIDY_THEMES.length * 2,
    toolkitThemeCount: TOOLKIT_THEMES.length, fontCount: families.flatMap(f => f.variants).length,
    fontCategoryCount: FONT_CATALOG.length, fontFamilyCount: families.length,
    ddayStickerCount: DDAY_ICONS.length,
  });
  for (const [key, value] of Object.entries(facts)) assert.ok(value > 0, key);
});

function checkCopy(html) {
  assert.doesNotMatch(html, /MIT\s+License|오픈\s*소스|\/Users\//i);
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const [label, count] of [
    ['(?:교실 |수업 )?도구', facts.toolCount], ['툴킷 테마', facts.toolkitThemeCount],
    ['(?<!툴킷 )테마', facts.themeCount], ['글꼴|폰트', facts.fontCount],
    ['스티커', facts.ddayStickerCount], ['패밀리', facts.fontFamilyCount],
  ]) {
    for (const pattern of [
      new RegExp('(?:' + label + ')\\s*(\\d+)\\s*(?:개|종|가지)', 'g'),
      new RegExp('(\\d+)\\s*(?:개|종|가지)?(?:의)?\\s*(?:' + label + ')', 'g'),
    ]) {
      for (const [phrase, number] of text.matchAll(pattern)) assert.equal(Number(number), count, phrase);
    }
  }
}
test('랜딩 문구에서 오래된 수치 및 금지어를 잡는다', () => {
  assert.throws(() => checkCopy('글꼴 <b>' + (facts.fontCount + 1) + '</b>종'), assert.AssertionError);
  assert.throws(() => checkCopy('MIT License'), assert.AssertionError);
  const index = new URL('../index.html', import.meta.url);
  if (existsSync(index)) checkCopy(readFileSync(index, 'utf8'));
});
