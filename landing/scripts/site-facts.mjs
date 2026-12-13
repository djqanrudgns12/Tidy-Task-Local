import {
  TIDY_THEMES,
  FONT_CATALOG,
  flattenBuiltinFonts,
  TOOL_REGISTRY,
  TIMER_TOOLS,
  PICKER_TOOLS,
  SCOREBOARD_TOOLS,
  TOOLKIT_THEMES,
  DDAY_ICONS,
} from '../src/app-pure/index.js';

/** 실제 앱 코드 단일 원천에서 공개 랜딩 수치를 계산합니다. */
export async function computeSiteFacts() {
  const builtinFonts = flattenBuiltinFonts();
  return Object.freeze({
    toolCount: TOOL_REGISTRY.length,
    timerCount: TIMER_TOOLS.length,
    pickerCount: PICKER_TOOLS.length,
    scoreboardCount: SCOREBOARD_TOOLS.length,
    themeCount: TIDY_THEMES.length,
    themeComboCount: TIDY_THEMES.length * 2,
    toolkitThemeCount: TOOLKIT_THEMES.length,
    fontCount: builtinFonts.length,
    fontCategoryCount: FONT_CATALOG.length,
    fontFamilyCount: FONT_CATALOG.reduce((sum, cat) => sum + cat.families.length, 0),
    ddayStickerCount: DDAY_ICONS.length,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(await computeSiteFacts(), null, 2));
}
