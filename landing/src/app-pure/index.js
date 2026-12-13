// Tidy Task 앱의 순수 로직 모듈만 허용 목록(Allowlist)으로 재수출하는 단일 결합 창구.
// tests/check-app-pure-imports.test.mjs가 이 파일의 전체 import 그래프를 검사하여
// @tauri-apps/*, .svelte, appState 유입 시 빌드를 즉시 차단합니다.

export {
  DEFAULT_THEME_ID,
  THEME_GROUPS,
  TIDY_THEMES,
  TINY_NOTE_THEMES,
  TINY_NOTE_DARK_THEME,
  TINY_NOTE_THEME_SEQUENCE,
  getTidyTheme,
  getTinyNoteTheme,
  getThemeAccent,
} from '../../../src/lib/themes.js';

export {
  FONT_CATALOG,
  flattenBuiltinFonts,
} from '../../../src/lib/fonts/fontCatalog.js';

export {
  TOOL_REGISTRY,
  TIMER_TOOLS,
  PICKER_TOOLS,
  SCOREBOARD_TOOLS,
  PLATFORM_TOOLS,
} from '../../../src/lib/toolkit/registry.js';

export {
  TOOLKIT_THEMES,
  TOOLKIT_DARK,
  toolkitColors,
} from '../../../src/lib/toolkit/themes.js';

export {
  springAt,
  springLinear,
  DURATION,
  staggerDelay,
} from '../../../src/lib/scores/motion.js';

export {
  TODO_BADGE_METRICS,
  DEADLINE_KINDS,
  classifyDeadlineKind,
  resolveDeadlinePaletteSet,
  resolveTodoBadgeMetrics,
  splitShortDateParts,
} from '../../../src/lib/todos/todoBadgeMetrics.js';

export {
  UNDO_TOAST_MS,
  UNDO_TOAST_RESUME_MIN_MS,
  UNDO_DONE_MS,
  createUndoToastModel,
  describeToast,
} from '../../../src/lib/todos/undoToastModel.js';

export {
  sameTodoOrder,
  moveTodoOrder,
} from '../../../src/lib/todos/order.js';

export {
  ARCHIVE_BUDDY_COLORS,
  resolveArchiveMenuPalette,
} from '../../../src/lib/todos/archiveMenuPalette.js';

export {
  DDAY_ICONS,
  DDAY_ICON_META,
  DDAY_TONES,
  DDAY_SKINS,
  todayDateKey,
  calendarDiffDays,
  formatDotDate,
  computeDdayCounter,
  resolveToneColor,
} from '../../../src/lib/dday/ddayModel.js';

export {
  MIN_DICE,
  MAX_DICE,
  clampCount,
  rollFace,
  rollValues,
  formatResult,
  matchKind,
  MATCH_LABELS,
} from '../../../src/lib/dice/engine.js';

export {
  countItems,
  rankRows,
  decide,
  percent,
} from '../../../src/lib/vote/tally.js';

export {
  DONE_MS,
  HANDOFF_MS,
} from '../../../src/lib/vote/ballot.js';
