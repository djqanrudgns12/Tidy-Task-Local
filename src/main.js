import { mount } from "svelte";
import { initAnalytics } from "./lib/analytics.js";
import "./app.css";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isMealWindowLabel } from "./lib/windows/windowLabels.js";
import { DATE_PICKER_LABEL } from "./lib/datePicker/protocol.js";
import { FONT_PICKER_LABEL } from "./lib/fonts/fontPickerProtocol.js";
import { DDAY_WIDGET_MENU_LABEL } from "./lib/dday/ddayWidgetMenuProtocol.js";

// 급식 창은 App의 저장·매니저 효과 자체를 실행하지 않는 독립 진입점을 사용합니다.
const label = isTauri()
  ? getCurrentWindow().label
  : new URLSearchParams(location.search).get("meal-preview");
async function start() {
  const target = document.getElementById("app");
  if (!target) throw new Error("Application root is missing");
  // 랜딩페이지 체험판 빌드(vite build --mode web-demo)에서만 살아나는 분기입니다.
  // 앱 배포 빌드는 MODE가 'production'이라 이 조건이 빌드 때 거짓으로 굳어 체험판 코드가 통째로 빠집니다.
  if (import.meta.env.MODE === "web-demo" && !isTauri()) {
    const { startWebDemo } = await import("./demo/webDemo.js");
    return startWebDemo(target);
  }
  // 메모 창 세로 배치 확인 화면(개발 전용): 실제 몸통(MemoBody)과 배치 컨트롤러로 테두리·스플리터 끌기를 흉내 냅니다.
  if (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has('memo-layout-preview')) {
    const { default: MemoLayoutPreview } = await import('./dev/MemoLayoutPreview.svelte');
    return mount(MemoLayoutPreview, { target });
  }
  if (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has('note-context-preview')) {
    const { default: NoteContextPreview } = await import('./dev/NoteContextPreview.svelte');
    return mount(NoteContextPreview, { target });
  }
  if (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has('context-menu-preview')) {
    const params = new URLSearchParams(location.search);
    const { default: ContextMenu } = await import('./components/ContextMenu.svelte');
    return mount(ContextMenu, { target, props: { preview: true, previewType: params.get('context-menu-preview') || 'bar', previewDark: params.has('dark') } });
  }
  // 보조 메뉴는 노트의 저장/복원/포커스 초기화를 실행하지 않습니다.
  if (label === 'ctx-menu') {
    const { default: ContextMenu } = await import('./components/ContextMenu.svelte');
    return mount(ContextMenu, { target, props: { isStandalone: true } });
  }
  // 날짜 선택 창은 가장 먼저 분기합니다.
  // 왜: 메모 앱(App·appState)을 거치면 이 라벨로 저장소 초기화가 돌 수 있고, 뜨는 속도도 느려집니다.
  if (label === DATE_PICKER_LABEL) {
    const { default: DatePickerWindow } = await import("./components/datePicker/DatePickerWindow.svelte");
    return mount(DatePickerWindow, { target });
  }
  if (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has("date-picker-preview")) {
    const { default: DatePickerPreview } = await import("./dev/DatePickerPreview.svelte");
    return mount(DatePickerPreview, { target });
  }
  // 글꼴 선택 독립 팝업 창도 저장소/매니저 초기화를 거치지 않도록 최상단에서 조기 분기합니다.
  if (label === FONT_PICKER_LABEL) {
    const { default: FontPickerWindow } = await import("./components/fontPicker/FontPickerWindow.svelte");
    return mount(FontPickerWindow, { target });
  }
  if (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has("font-picker-preview")) {
    const { default: FontPickerPreview } = await import("./dev/FontPickerPreview.svelte");
    return mount(FontPickerPreview, { target });
  }
  if (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has("bulk-archive-preview")) {
    const { default: BulkArchiveMenuPreview } = await import("./dev/BulkArchiveMenuPreview.svelte");
    return mount(BulkArchiveMenuPreview, { target });
  }
  if (
    label === DDAY_WIDGET_MENU_LABEL ||
    (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has("dday-widget-menu-preview"))
  ) {
    const { default: DdayWidgetMenuWindow } = await import("./components/dday/DdayWidgetMenuWindow.svelte");
    return mount(DdayWidgetMenuWindow, { target });
  }
  if (
    label === 'dday-control' ||
    (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has('dday-control-preview'))
  ) {
    const { default: DdayControlModal } = await import('./components/dday/DdayControlModal.svelte');
    return mount(DdayControlModal, { target, props: { preview: !isTauri() } });
  }
  if (
    label === 'initial-setup' ||
    (!isTauri() && import.meta.env.DEV && new URLSearchParams(location.search).has('initial-setup-preview'))
  ) {
    const { default: InitialSetup } = await import('./components/InitialSetup.svelte');
    return mount(InitialSetup, { target, props: { preview: !isTauri() } });
  }
  if (['release-news', 'release-toolkit', 'update-notice'].includes(label || '') ||
    (!isTauri() && import.meta.env.DEV && ['release-news-preview','notice-preview','toolkit-release-preview'].some(key => new URLSearchParams(location.search).has(key)))) {
    const { default: ReleaseNews } = await import('./components/ReleaseNews.svelte');
    return mount(ReleaseNews, { target, props: { preview: !isTauri() } });
  }
  // 이미 열린 구버전 환영 창도 개발자의 말을 다시 표시하지 않습니다.
  if (label === 'welcome') { await getCurrentWindow().close(); return; }
  const toolkitLabel = isTauri()
    ? label
    : import.meta.env.DEV
      ? new URLSearchParams(location.search).get("toolkit-preview")
      : null;
  if (toolkitLabel === "noticeboard") {
    const { default: NoticeboardEntry } = await import(
      "./components/noticeboard/NoticeboardEntry.svelte"
    );
    return mount(NoticeboardEntry, { target });
  }
  if (
    toolkitLabel &&
    (toolkitLabel.startsWith("toolkit") ||
      toolkitLabel.startsWith("timer-") ||
      [
        "digital",
        "analog",
        "hourglass",
        "stopwatch",
        "roster",
        "picker",
        "picker-group",
        "tournament",
        "focus-bell",
        "dice",
        "clock",
        "noticeboard",
        "scoreboard-personal",
        "scoreboard-group",
        "scoreboard-custom",
        "thermometer",
        "thermometer-display",
        "dday",
        "vote",
        "vote-teacher",
        "seating",
        "seating-teacher",
        "seating-display",
      ].includes(toolkitLabel))
  ) {
    const { default: ToolkitApp } = await import(
      "./components/toolkit/ToolkitApp.svelte"
    );
    return mount(ToolkitApp, { target, props: { label: toolkitLabel } });
  }
  if (isMealWindowLabel(label)) {
    const { default: MealApp } = await import(
      "./components/meal/MealApp.svelte"
    );
    return mount(MealApp, { target, props: { label: label || "meal" } });
  }

  if (
    !isTauri() &&
    import.meta.env.DEV &&
    new URLSearchParams(location.search).has("header-preview")
  ) {
    const { default: HeaderPreview } = await import(
      "./dev/HeaderPreview.svelte"
    );
    return mount(HeaderPreview, { target });
  }
  const Component =
    !isTauri() &&
    import.meta.env.DEV &&
    new URLSearchParams(location.search).has("meal-matrix")
      ? (await import("./components/meal/MealMatrix.svelte")).default
      : !isTauri() && new URLSearchParams(location.search).has("meal-design")
        ? (await import("./components/meal/MealDesign.svelte")).default
        : (await import("./App.svelte")).default;
  return mount(Component, { target });
}
initAnalytics();
const app = await start();

export default app;
