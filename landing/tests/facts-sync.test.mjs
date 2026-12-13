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

test('빌드된 모든 페이지의 수치가 앱과 같다(빌드 때 채운 마크업 포함)', () => {
  const pages = ['index.html', 'features/index.html', 'guides/index.html', 'guides/memo-dday/index.html',
    'guides/classroom-toolkit/index.html', 'guides/install-update/index.html', 'guides/troubleshooting/index.html', 'privacy/index.html',
    'guides/class-timer/index.html', 'guides/random-picker/index.html', 'guides/seating-chart/index.html', 'guides/class-vote/index.html',];
  for (const rel of pages) {
    const file = new URL(`../dist/${rel}`, import.meta.url);
    if (!existsSync(file)) return; // 빌드 전에는 건너뜀
    const html = readFileSync(file, 'utf8');
    assert.doesNotMatch(html, /__[A-Z_]+__|<!--(?:PARTIAL:|[A-Z_]+-->)/, `${rel}: 채워지지 않은 자리표시`);
    // 제목과 다음 문단이 태그를 지운 뒤 한 문장으로 붙지 않게 블록 경계에 마침표를 둔다
    // (예: 제목 "툴킷 테마 6가지" + 문단 "교실 도구 창은…"을 "6가지 교실 도구"로 잘못 읽지 않게)
    // 장 번호(01·02…)처럼 화면 읽기에서 숨긴 장식은 문구가 아니므로 빼고 본다
    checkCopy(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<span[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, ' 。 ').replace(/<\/(?:h[1-6]|p|li|dt|dd|div|figcaption|td|th|summary)>|<\/b>(?=\s*<span>)/g, ' 。 '));
  }
});
