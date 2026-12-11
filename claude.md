# Tidy Task - Project Context & Architecture (claude.md)

## 1. 프로젝트 배경 및 개요 (Background)
**Tidy Task**는 사용자의 생산성을 높이기 위한 로컬 기반 멀티 윈도우 메모 및 할 일 관리 데스크톱 애플리케이션입니다. 
가벼우면서도 강력한 기능을 제공하며, 사용자의 모니터 공간을 효율적으로 활용할 수 있도록 다중 창(Multi-Window) 시스템을 채택하고 있습니다. 오프라인 로컬 환경에서 데이터를 안전하게 보존하며, 직관적인 UI/UX를 제공하는 것이 핵심입니다.

## 2. 기술 스택 (Tech Stack)
- **Frontend Core:** Svelte 5 (Runes `$state`, `$effect` 적극 활용)
- **Styling:** Tailwind CSS v4, Vanilla CSS (커스텀 폰트, 테마 변수 활용)
- **Backend / Desktop Framework:** Tauri v2 (Rust)
- **Build Tool:** Vite
- **Storage / Persistence:** `@tauri-apps/plugin-store` (`tidy-task-config.json` 로컬 파일 기반 저장소)

## 3. 핵심 아키텍처 및 기능 (Core Features & Architecture)

### 3.1. 멀티 윈도우 시스템 및 매니저 권한 (Manager System)
- 단일 앱 내에서 여러 독립적인 창(`main`, `note-1`, `tinynote-1`, `settings`, `reminder` 등)을 생성 및 관리합니다.
- **Manager Authority:** 다수의 창 중에서 단 하나의 창만이 리마인더 점검·업데이트 확인·커스텀 폰트 등록을 중앙 제어(`isManager = true`)합니다.
  - 선출 규칙(`src/lib/windows/managerElection.js`): **지금 열려 있는** 데이터 창 중 `main` → `note-1..10` → `tinynote-1..10` 순서로 1위가 매니저입니다.
  - 권한은 `appState.becomeManager()` / `resignManager()` 두 함수로만 맡고 내려놓습니다(리스너·1시간 주기 점검·업데이트 일정이 함께 켜지고 꺼짐).
  - 승계는 **매번 다시 계산**합니다(`appState._reconcileManager`). 창이 뜨거나 닫힐 때마다 `window-roster-changed`가 방송되고(JS 닫기 처리기 + Rust `Destroyed`), 모든 데이터 창이 같은 규칙으로 "내가 1위인가"를 계산해 스스로 맡거나 내려놓습니다. 5분 주기 점검이 마지막 안전망입니다. 신호 하나에만 기대면 그것을 놓친 순간 매니저가 영영 비었습니다.
- **트레이 메뉴(`src-tauri/src/tray.rs`)는 매니저에 기대지 않습니다.** "새 Tidy Task / 새 Tiny Note"는 Rust가 열려 있는 데이터 창 하나를 지명(`tray-request` payload의 `target`)해 보내고, `ACK_TIMEOUT` 안에 `tray_request_done` 응답이 없으면 다음 창으로 넘깁니다. 받을 창이 없으면 `main`을 띄우고 `tray_take_pending_request`로 이어받습니다. "좌표 초기화"는 Rust가 직접 모든 창(임시 메뉴 제외)을 주 모니터 작업영역에 계단식으로 모읍니다 — 새 위치 저장은 각 창의 "창 이동" 처리기가 합니다.
- **보조 창**(`settings`, `ctx-menu`, `date-picker`, `reminder`, `welcome`, `update-notice`, `help`, `archive`)은 저장소에 자기 데이터를 쓰지 않습니다. 판별은 `src/lib/windows/windowLabels.js`의 `isDataWindowLabel()` 하나를 씁니다.
  - `ctx-menu`·`date-picker`처럼 **숨어 상주하는 팝업 창**은 `src-tauri/src/tray.rs`의 `TRANSIENT_LABELS`에도 넣습니다. 빠뜨리면 트레이 "좌표 초기화"가 이 창들에 `show()`를 불러 빈 투명 창이 떠서 클릭을 가로챕니다.
- 창 간 통신은 Tauri의 IPC API(`emit`, `listen`)를 통해 이벤트 기반으로 이루어집니다 (예: 테마 변경 동기화, 데이터 동기화).

### 3.2. 상태 관리와 영속성 (State Management & Persistence)
- `src/lib/appState.svelte.js`가 애플리케이션의 "두뇌" 역할을 합니다.
- **하이브리드 저장 엔진:** 모든 상태는 메모리 상의 Runes로 관리되는 동시에, 디바운스(Debounce) 처리를 통해 디스크의 JSON 스토어(`LazyStore`)로 지속적으로 자동 동기화됩니다.
- 멀티 윈도우 간 상태 충돌을 방지하고 각 창 고유의 데이터(위치, 크기, 개별 메모 내용)를 무결하게 보존합니다.
- **저장소 사실 (tauri-plugin-store 2.x):** 같은 파일을 여는 모든 창은 Rust 쪽 메모리 하나를 공유하므로 `get()`이 항상 최신입니다. `reload()`는 디스크 값으로 메모리를 덮어써 다른 창의 미저장 변경을 되돌리므로 **쓰지 않습니다**(유일한 예외: 읽기 실패 감지 시 `_ensureStoreLoaded`).
- **데이터 안전장치:** Rust `setup`에서 시작 시 `tidy-task-config.json`을 백업(`.backup.json`, `.backup-prev.json`)하고, 손상 시 백업에서 복구합니다. `store_health` 명령으로 "파일엔 데이터가 있는데 저장소가 비어 있음"을 감지하면 저장을 잠급니다.

### 3.2.1. 모듈 지도 (v5.6.3)
| 위치 | 역할 |
|---|---|
| `src/lib/appState.svelte.js` | 상태(`$state`)와 공개 메서드를 가진 창구(facade). 컴포넌트는 여기만 부릅니다 |
| `src/lib/storage/windowDataCodec.js` | **창 데이터 필드 표(`WINDOW_FIELDS`)** — 복원·저장·되돌리기 스냅샷 규칙의 단일 원천, 빈 창 판정 |
| `src/lib/storage/serialQueue.js` | 저장 작업 직렬화 큐 (appState·archiveStore 공용) |
| `src/lib/windows/` | 창 라벨 규칙, 매니저 선출, 빈 슬롯·창 옵션(`windowSlots`), Tauri 창 도우미(`windowRegistry`) |
| `src/lib/reminders/reminderEngine.js` | 마감 임박 항목 수집 (점검·팝업 동기화 공용) |
| `src/lib/io/txtPorter.js` | TXT 내보내기/가져오기 형식 |
| `src/lib/dateUtils.js`, `ids.js`, `sound.js`, `fonts.js`, `icons.js`, `editorConstants.js`, `text.js` | 날짜 계산, 새 ID, 효과음, 커스텀 폰트 등록, 내장 아이콘, 툴바 공용 표, HTML→텍스트 |

| `src/lib/windows/windowPlacement.js` | 창 위치 복원 규칙 — 저장 좌표 해석, 제목줄이 화면 안에 보이는지 판정, 화면 밖 보정 |
| `src/lib/windows/popupPlacement.js` | **버튼 옆 팝업 창 배치 규칙** — 아래 우선 → 위 → 옆 → 겹침, 작업영역 안으로 보정, 목표 모니터 배율로 크기 환산 |
| `src/lib/windows/windowDrag.js` | 창 머리를 잡고 끌어 옮기는 공용 액션 (몇 px 움직인 뒤 `startDragging`, 끌기 뒤 click 무시) |
| `src/lib/layout/memoLayout.js` | **메모 창 세로 배치 규칙**(할 일·마감된 일·중요한 일 메모 높이, 테두리 판별, 창 최소 높이, 스플리터)의 단일 원천 — 순수 함수 + 불변식 테스트 |
| `src/lib/layout/memoLayoutController.js`, `src/components/MemoBody.svelte` | 위 규칙을 DOM·Tauri 창 이벤트에 잇는 컨트롤러와, 그 짝인 몸통 마크업(할 일·스플리터·마감된 일·메모) |
| `src/lib/datePicker/` | 마감일 달력 — 날짜 계산(`calendarModel`), 창 사이 약속·검증(`protocol`), 테마 색(`palette`), 요청 창 쪽 창구(`datePickerClient.svelte.js`) |
| `src/lib/todos/` | 할 일 세로 재정렬 — dnd kit 좌표·충돌·애니메이션 연결(`verticalSort`), 전체 ID 순열과 변경 충돌 검증(`order`). 이동 중 순서는 컴포넌트의 임시 상태로만 관리하고 확정할 때 한 번 저장합니다. 줄 조작 규칙(잡기 버튼·클릭 가드·연타 보호·X 무장, `rowGestures`), 삭제 기록·되돌리기(`deletionUndo`), 되돌리기 알림 상태(`undoToastModel`), 다중 선택 인셋 도크 2축 좌표·4상태·30조합 대비(`bulkDockLayout`), 날짜 뱃지·D-Day 공통 규격·비대칭 감쇠(`0.45/0.55`)·3중 Overflow-Zero 피팅·30조합 정제 파스텔 톤(`todoBadgeMetrics` · `todoBadgeFit.svelte.js`) |
| `src/components/todo/` | 노트북 지우개 삭제 단추(`EraserButton`), 되돌리기 알림(`UndoToast`)과 휴지통 친구(`TrashBuddy`), 다중 선택 인셋 말랑 도크(`BulkSelectDock`), [아카이브] 고르기 드롭다운(`BulkArchiveMenu`)과 상자 친구(`ArchiveBuddy`) — 할 일·마감된 일 목록 공용 |
| `src-tauri/src/app_update.rs` | 앱 안 자동 업데이트 — latest.json·서명 확인, 모든 창 저장 확인(응답), 업데이트 직전 사본, 설치 프로그램 실행 |
| `scripts/release-build.mjs`, `release-verify.mjs` | `npm run release`(점검·빌드·서명 확인·올릴 파일 준비), `npm run release:verify`(게시 후 앱과 같은 순서로 확인) |
| `src/lib/scores/` | 점수판·학급 온도계 공용 — 구역 저장(`section.js`: 바로 반영·충돌 시 다시 읽고 재적용·되돌리기), 저장소 창구(`store.js`), 효과음(`audio.js`), 스프링 움직임(`motion.js`) |
| `src/lib/scoreboard/`, `src/lib/thermometer/` | 점수판(자료 모양·순위 뱃지·카드 배치·판 조작), 학급 온도계(자료 모양·올리기 규칙·단계·달력·기록·눈금) 순수 로직 |
| `src-tauri/src/scores.rs` | 점수판·온도계 저장 파일 — 구역별 revision, 원자적 쓰기, 백업·손상 복구, 업데이트 직전 사본 |
| `src-tauri/src/classroom/intent.rs` | 다른 창이 학급 명단 창에 할 일(학급 만들기·학생 추가)을 넘기는 10초짜리 전달함 |
| `src/lib/vote/` | 학급 투표 순수 로직 — 자료 모양·정규화(`model`), 부스 상태 기계(`ballot`), 표 변경 함수(`ballots`), 집계·당선 확실(`tally`), 개표 걸음(`reveal`), 기록함·결선(`archive`), 결과 모델·이미지(`result`·`resultImage`), 효과음(`audio`)·음량 측정(`loudness`)·배경 음악(`music` — 화면→곡·교차 넘김·이어 붙이기) |
| `src/lib/todos/todoIntegrity.js`, `src/lib/withTimeout.js`, `src/components/WindowRescue.svelte` | **"내용을 불러오는 중..." 멈춤 방지(6.1.1)** — 할 일 목록의 겹친 id·빈 id를 불러올 때(`windowDataCodec`)·그릴 때(`uniqueById` → `appState.repairTodoIds`) 고침(Svelte 키 있는 목록은 배포 빌드에서도 겹친 키에 오류를 던져 첫 화면이 멈춤), 시작 IPC 시간 제한, 오래 걸리면/그리기 오류면 [다시 불러오기]·[창 닫기] 화면(`<svelte:boundary>`). 업데이트 저장 확인(`update-prepare`) 수신기는 저장소 읽기 **전에** 등록 — 멈춘 창이 업데이트 설치를 막지 않게. 사용자 글꼴 목록의 빈 항목은 `fonts/customFontList.js`가 거름(`allFonts`를 그릴 때 씀). **배포 앱에서 F5·Ctrl+R 새로고침을 막습니다**(Tauri 2.10은 WebView2 브라우저 단축키를 끄지 않아 쓰던 중 창 전체가 새로고침됐음 — `App.svelte` `blockReloadShortcut`) |
| `src/lib/timers/soundLibrary.js` | **타이머 소리 목록**(시계음·종료 경고음·종료음 id·이름·묶음·파일, 타이머별 기본 소리)의 단일 원천. 재생은 `audio.js`(`select`·`preview`), 새 음원 가공은 `scripts/prepare-timer-sound-library.mjs` |

순수 로직 모듈은 모두 `node --test` 단위 테스트가 있습니다(`npm test`). 타입·접근성 검사는 `npm run check`.

### 3.2.2. 창 위치 규칙 (다중 모니터·배율)
- 사용자는 **배율이 다른 모니터(4K 200% + FHD 100%)**를 함께 씁니다. 논리 좌표는 모니터마다 기준이 달라 창 위치를 논리 좌표로만 저장·복원하면 창이 화면 밖에 놓입니다.
- 창 위치를 저장할 때는 반드시 `appState.rememberWindowPosition(물리좌표, scaleFactor)`를 씁니다(물리 `windowPhysX/Y` + 논리 `windowPosX/Y` 동시 기록). `windowPosX/Y`에 직접 대입하지 않습니다.
- 복원은 `resolveSavedPosition()` → `PhysicalPosition`으로 옮기고, 크기 적용 뒤 `ensureWindowOnScreen()`으로 화면 안을 보장합니다.
- 최소화 상태의 좌표(-32000)·크기(0)는 저장하지 않습니다.
- Rust `ensure_window_on_screen`(트레이 "열기"·시작 8초 뒤)과 JS 판정 규칙(제목줄 80×24 논리px)은 같은 값을 유지해야 합니다.

### 3.2.3. 앱 안 업데이트 (docs/업데이트-배포-가이드.md)
- 새 버전 발견은 GitHub API(`updateChecker.js`), 설치는 Rust(`app_update.rs`)가 맡습니다. 설치 단계에서 앱은 **즉시 종료**(`std::process::exit`)되어 닫기 처리기·`before-quit`이 실행되지 않습니다.
- 그래서 설치 전에 데이터 창마다 `update-prepare` → 입력 잠금 → `flushPendingSaves(true)` → 쓰기 정지(`writesFrozen`) → `update_prepare_ack` 응답을 받아야만 진행합니다. 알림장·명단은 `noticeboard_quit`의 저장 후 잠금 절차(목적 `Update`)를 씁니다. 새 저장 경로(타이머 지연 저장 등)를 만들면 이 흐름에서도 기록되는지 확인하세요.
- 업데이트 서명 개인 키는 저장소 밖 `~/.tauri/tidy-task-updater.key`에 있습니다. 새로 만들면 설치된 앱이 모두 업데이트를 거부하므로 절대 다시 만들지 않습니다. 배포 빌드는 `npm run release`만 씁니다.

### 3.2.4. PostHog 통계와 배포 차단 장치 (5.6.3)

- 작업 진입 지침은 `AGENTS.md`, 이벤트 계약은 `docs/사용-통계-PostHog.md`, 이번 배포·검증은 `docs/릴리스-5.6.3-안내.md`입니다.
- 운영 프로젝트는 **615314 / US**입니다. `.env`는 이용자 PC에서 읽는 설정이 아니라 **Rust 빌드 입력**입니다.
  자동 업데이트는 토큰·수집 코드가 포함된 실행 파일을 교체합니다. 따라서 토큰 없는 빌드를 배포하면 업데이트 후 수집이 멈춥니다.
- `build.rs`가 토큰 없는 release를 거부하고, `npm run release`도 설정 → 통계 회귀 테스트 → 빌드 결과의 토큰/이벤트 → 서명/설치 파일 해시 확인 기록을 검사합니다.
  검사 우회 옵션을 추가하지 마세요. 프런트 빌드만 하거나 `--skip-build`로 설정을 반영할 수 없습니다.
- `analytics.rs`가 모든 창의 설치 ID·큐·중복 제거를 소유합니다. `active_minute`는 앱 전체, `tool_active_minute`는 **설치·도구·분**별 활동입니다.
  선생님/표시 창은 본 도구로 합치고, 타이머 4종은 구분합니다. 새 도구는 `toolkit.rs` 목록과 `window_kind` 분류 및 테스트를 함께 갱신하세요.
- 행동 이벤트는 성공 이후에만 보냅니다. 작업 ID는 로컬 중복 제거 전용이며 내용·이름·투표 결과는 보내지 않습니다.
  자동 완료·앱 복원·오류가 활성 설치 수를 늘리면 안 됩니다. HTTP 성공과 PostHog 실제 수신 확인은 별개입니다.
- 검수는 `environment=test`, 운영 차트는 `environment=production`입니다. 배포 뒤 새 버전 수신을 확인하고, 누락 기간의 사용량을 추정해 채우지 않습니다.

### 3.3. 타임머신 (Undo/Redo) 및 유령 청소기
- 사용자의 모든 액션을 스냅샷 형태로 기록하여 롤백할 수 있는 히스토리 스택(최대 20개)을 지원합니다.
- 데이터가 비어 있는 창이 닫힐 때는 레지스트리에서 해당 창을 완벽하게 삭제하는 "유령 청소기" 로직이 내장되어 불필요한 리소스 낭비를 막습니다.

## 4. 디자인 시스템 및 UI/UX (Design & UI/UX)
- **Themes & Fonts:** 15가지 내장 컬러 테마(`src/lib/themes.js`의 공통 레지스트리)와 라이트/다크 모드를 지원합니다. 사용자가 직접 폰트 파일(`.ttf` 등)을 드래그 앤 드롭하여 추가할 수 있는 시스템 폰트 커스터마이징을 지원합니다.
- **Layout:** 할 일(Todos)과 노트(Notes), 보관함(Archived) 영역의 크기를 사용자가 드래그(Splitter)·창 테두리로 조절할 수 있습니다. 규칙은 아래 "메모 창 세로 배치" 절을 따릅니다.
- **Responsiveness & Smoothness:** 창의 크기와 뷰포트 변화에 따라 즉각적으로 레이아웃이 반응하며, 유리 질감(Glassmorphism) 및 트랜지션 효과를 통해 세련된 사용자 경험을 목표로 합니다.

## 5. 작업 시 준수해야 할 엄격한 규칙 (Strict Rules & Guidelines)
프로젝트 코드를 수정하거나 새로운 기능을 개발할 때, 어시스턴트(AI)와 개발자가 반드시 지켜야 할 원칙입니다.

1. **Core Feature Analysis (핵심 기능 보존):** 코드를 수정하기 전, 원본 코드의 핵심 기능(특히 IPC 통신, 매니저 권한 승계 로직, 윈도우 Resize 락/언락)을 철저히 분석하여 기존 기능이 누락되지 않도록 해야 합니다.
2. **State Persistence (상태 영속성 보장):** 창별로 저장할 새 상태값은 `appState.svelte.js`에 `$state` 필드를 선언한 뒤, **`src/lib/storage/windowDataCodec.js`의 `WINDOW_FIELDS` 표에 한 줄을 추가**합니다(되돌리기 대상이면 `snapshot: true` + `SNAPSHOT_FIELDS`). `init`·`performSave`·`takeSnapshot`·`applySnapshot`은 이 표를 자동으로 따릅니다. 기본값 규칙(`||` vs `??`)을 지키고, `windowDataCodec.test.js`에 경계값 테스트를 추가하세요. 초기화 로직(`resetContent` 등)도 함께 점검합니다.
3. **Execution Hierarchy:** 이 규칙은 모든 UI/비즈니스 로직 작업 시 최우선적으로 지켜져야 하며, 예기치 못한 데이터 유실 리스크(예: 초기화 버그, 잘못된 윈도우 라벨 기반 스토어 덮어쓰기)가 있을 경우 반드시 작업을 중단하고 사용자에게 대안을 제안해야 합니다.
4. **가독성 및 주석 (Readability):** 변수명은 직관적으로 작성하고, 주석은 항상 '한국어'로 '왜(Why)' 이렇게 코드를 짰는지 의도를 명확하게 남깁니다.
5. **IPC 성능 규칙:** ① 파일을 읽고 쓰는 Rust 명령은 `#[tauri::command(async)]`(또는 `async fn`)로 만듭니다 — 그냥 `#[tauri::command] fn`은 메인(UI) 스레드에서 돌아 쓰는 동안 모든 창이 멈춥니다. ② 파일 바이트는 `Array.from(bytes)`(JSON 숫자 배열, 약 3.6배)로 보내지 말고 `invoke(명령, uint8Array, { headers })` 원본 바이트로 보내고, Rust는 `tauri::ipc::Request`로 받습니다(예비 통로의 숫자 배열도 받기 — `classroom/import.rs`의 `body_bytes`). 돌려줄 때는 `tauri::ipc::Response::new(bytes)`. JSON 본문은 Tauri가 메인 스레드에서 해석합니다(5MB 파일 약 0.2초 멈춤, 2026-09-26 측정).


### 메모 창 세로 배치 (할 일 · 마감된 일 · 중요한 일 메모)
- 높이는 **`src/lib/layout/memoLayout.js` 한 곳**이 정하고, `memoLayoutController.js`가 결과를 DOM에 직접 씁니다(몸통 마크업은 `components/MemoBody.svelte`). 할 일 = 남는 높이(flex 1), 마감된 일 = 내용 높이(목록 최대 5.5줄 + 내부 스크롤), 메모 = 사용자가 고른 높이.
- 동작 약속 (사용자 요구, 2026-09-30):
  - **위쪽 테두리·스플리터·최대화/스냅 = hold**: 할 일만 바뀝니다. 할 일이 최소(145px)에 닿은 뒤에만 마감된 일 목록 → 메모 순으로 양보하고, 창을 다시 키우면 정확히 되돌아옵니다(사용자가 고른 메모 높이는 바꾸지 않음). 스플리터는 할 일 최소에서 멈춥니다.
  - **아래쪽 테두리**: 끌기 시작 때의 배치를 기준으로 계산(끌던 중 되돌리면 원래대로). 줄일 때 메모 빈 곳(글 양 고려) → 할 일 빈 곳 → 메모(최소 = 머리글 + 두 줄) → 할 일(최소) → 마감된 일 목록(머리글은 끝까지 남음). 늘릴 때 가려진 목록·할 일·메모 글을 먼저 보이고 남는 높이는 메모. 끝나면 그 메모 높이를 `notesPaneHeight`로 저장.
- 지켜야 할 것:
  - 위/아래 테두리 판별은 **Tauri `onMoved`/`onResized`(물리 좌표)** 로만 합니다(`classifyResize`). `window.screenY`는 WebView2가 늦게 갱신해 위쪽 끌기를 아래쪽으로 오판했습니다(5.6.3의 "요동" 원인).
  - 프로그램이 창 크기를 바꾸면(setSize·setMinSize·복원·세로 스냅) `memoLayout.markProgrammatic()` 또는 `appState.isProgrammaticResize`로 알려 hold로 처리되게 합니다. 안 그러면 사용자의 아래쪽 끌기로 보고 메모 높이를 바꿉니다.
  - 영역에 **CSS `min-height`·`max-height`·%·vh로 높이를 다시 정하지 않습니다.** 5.6.3까지 메모 `max-height:240px`(저장값이 넘치면 안 보이는 유령 높이), 보관함 `flex-shrink`·40%·28vh(창 높이에 따라 출렁이고 통째로 사라짐)가 규칙과 싸웠습니다. 메모·마감된 일 칸의 `style`은 고정 문자열로 둡니다(Svelte가 style을 다시 쓰면 컨트롤러가 넣은 높이가 지워짐).
  - 예전 `notesHeight`는 읽기만 합니다(`notesPaneHeight`가 없을 때 140~240으로 옮겨 씀). `isNotesLocked`·`todoHeight`도 옛 파일 호환용일 뿐 배치에 쓰지 않습니다.
  - 규칙을 바꾸면 `memoLayout.test.js`의 무작위 불변식 테스트("끌기가 끝나 hold로 돌아가도 배치가 한 픽셀도 바뀌지 않는다")가 통과해야 합니다.
- 개발 시 `?memo-layout-preview`로 실제 몸통을 창 흉내 상자에 넣고 위·아래 테두리·스플리터 끌기를 확인합니다. 콘솔 `__memoPreview.scenario('bottom-shrink' | 'bottom-roundtrip' | 'top' | 'splitter')`, `.setEventFirst(true)`(창 알림이 화면보다 먼저 오는 순서).

### 할 일 줄 조작 (끌기 · 말랑 X · 되돌리기 알림, 2026-11-19)
- 설계 `docs/PRD-todo-row-gestures.md`, 검수 `docs/QA-todo-row-gestures-20261119.md`. 줄 오른쪽에 손잡이·휴지통 자리가 없습니다(예전엔 투명한 채 약 42px를 차지해 빈 띠가 생겼음).
- **끌기는 잡기 버튼(완료 버튼·날짜 알약, `data-sort-activator`)에서만** 시작합니다. 마우스·펜은 세로 6px 초과, 터치는 0.4초 길게 누르기(`rowGestures.js` 상수). 키보드는 Tab으로 닿는 보이지 않는 손잡이(`.todo-kbd-handle`)가 맡습니다. 새 버튼을 줄에 넣을 때 이 표시를 함부로 붙이지 마세요.
- **끌기로 시작된 누름의 클릭은 클릭 가드가 버립니다**(창 캡처 단계). 라이브러리는 클릭 처리기를 막지 않아, 끌다 Esc로 취소하고 버튼 위에서 떼면 마감되던 사고를 막는 장치입니다. 지우지 마세요.
- 줄 안 단추(X·손잡이)를 보이고 숨길 때 폭·높이·`display`를 바꾸지 않습니다(투명도·변형·pointer-events만). 바꾸면 편집 중 줄바꿈이 흔들립니다. X 뒤 흐림 받침은 그 순간의 줄 배경(`--row-surface`)과 같은 색이어야 합니다.
- 줄을 없애는 클릭(완료·X·마감된 일 복원) 뒤 0.5초·4px 안의 누름은 목록 어디서든 버립니다(연타 보호). X는 줄에 들어온 뒤 0.15초부터 눌립니다(마우스만).
- **단건 삭제는 되돌리기 알림을 거칩니다.** 알림의 [되돌리기]는 전역 Ctrl+Z가 아니라 `deletionUndo.js` 기록으로 "지운 것만" 원래 이웃 옆에 돌려놓고, D-Day는 삭제 직후 모습 그대로일 때만 되돌립니다. 기록은 메모리 전용이라 `WINDOW_FIELDS`에 넣지 않습니다(삭제 자체는 즉시 저장 — 업데이트 설치 흐름에 새 저장 경로 없음). 전역 되돌리기·내용 초기화·업데이트 잠금 때 알림을 닫습니다.
- 개발 시 `?memo-layout-preview&sort-qa&sort-motion=full`. 가려진 검수 창에서는 rAF·WAAPI가 멈추므로 `document.getAnimations().forEach(a => a.finish())`로 착지를 끝내고 상태를 봅니다.

### 다중 선택 막대 ([아카이브] · [D-Day] · [마감] · 지우개, 2026-11-20)
- **[아카이브]**: 고른 할 일을 아카이브(보관함) 카드로 하나씩 넣고(`todos/todoArchive.js` — 제목은 글자만, 본문에 서식 그대로 + 마감일 한 줄), `archiveState.addNotes()`가 **다시 읽어 모두 들어간 것을 확인한 뒤에만** `appState.removeTodosByIds()`로 목록에서 뺍니다. 저장소 잠김(`storageError`)·업데이트 잠금 중에는 하지 않습니다. **Ctrl+Z는 보관한 일 전체를 되돌립니다** — 할 일이 돌아오고 그때 넣은 보관함 카드도 빠지며, Ctrl+Y면 같은 카드가 다시 들어갑니다(`storage/historyEffects.js`: 기록 칸에 딸린 저장소 밖의 일, 메모리 전용). 스냅샷 밖 저장소를 함께 바꾸는 새 동작을 만들면 `removeTodosByIds(ids, { historyEffect })`처럼 이 장치에 붙이세요.
- **[아카이브] 고르기 드롭다운 (`components/todo/BulkArchiveMenu.svelte` · `ArchiveBuddy.svelte`, 설계·검수 `docs/PRD-bulk-archive-dropdown.md`)**: [아카이브]는 바로 보관하지 않고 `복사해서 보관`(할 일 그대로·선택 유지) / `옮겨서 보관`(확인 뒤 목록에서 뺌)을 고르는 점무늬 카드를 엽니다. 크기·단계·위치는 `todos/archiveMenuLayout.js` 순수 함수가 정합니다 — 메뉴 글자 = 화면 글자를 9~12pt로 묶은 값, 폭 176~224px, 남은 높이에 따라 L(그림 딱지) → M → S(알약) → 위로 열기, 버튼 가운데 맞춤 → 도크 바깥선 안 → 10px 안이면 선에 붙임, 꼭지는 늘 버튼 가운데. 색은 `archiveMenuPalette.js`(30조합 6자리 Hex, 대비 ≥ 4.5:1). body로 옮겨 `position: fixed`로 그립니다(도크·목록의 overflow에 잘리지 않게). 복사는 메모 창 내용이 그대로라 `appState.recordHistoryEffect()`가 되돌리기 칸을 강제로 남겨 Ctrl+Z로 카드를 뺍니다. 개발 시 `?bulk-archive-preview&open`, 검수 `scripts/qa-bulk-archive.cjs`.
- **[D-Day]**: `dday/ddayActions.js`의 `planBulkDdayPin`·`pinTodosAsDdays`(한 개씩 고정하는 `pinTodoAsDday`와 같은 규칙, 이미 이어진 할 일은 건너뜀). 마감일 없는 할 일이 섞여 있으면 버튼 옆에 달력을 띄워 날짜를 한 번 고르고, 그 날을 그 할 일들의 마감일로 함께 정합니다("날짜 없음"이면 마감일 있는 것만).
- 결과는 `appState.triggerToast('notice', 글)`로 알립니다(`todos/bulkActions.js`). 처리 중에는 버튼을 잠가 두 번 보관·고정되지 않게 합니다. 막대 글자는 em이라 화면 글자 크기를 따르고, 폭이 모자라면(컨테이너 쿼리) 버튼 이름을 숨겨 원형 아이콘만 둡니다.
- **인셋 말랑 도크 & 2축 정밀 정렬 (`BulkSelectDock.svelte` · `todos/bulkDockLayout.js`, 설계 `docs/PRD-bulk-select-dock.md`, 검수 `docs/QA-bulk-select-dock-20261120.md`)**: 목록 외곽 여백(`10px`)에 맞춘 `rounded-[11px]` 도크로 이중 가로선을 없애고(편집 모드 중 `TodoList` `listViewportEl` 상단은 `border-top-color: transparent`만 투명화해 `memoLayout` 높이 보존), 제일 좌측 전체 선택 토글(`16×16px, rx=6px`, 중심 `23px`)은 행 체크박스 열에, 날짜 인덱스 슬라이딩 정렬 캡슐(`36×21px`, `15×15px` 정원형 `↓|↑` 노브 + `5×5px` 하단 꼬리점)은 실측된 `[data-todo-deadline-btn]` 정중앙에 2축 정렬합니다(극초협폭·대형 글꼴 시 안전 클램프 + 꼬리점 자동 숨김). 상단 전체 선택은 4상태(`empty`/`none`/`partial(−)`/`all(✓)`) + 가로 폭 0px 스티커 카운트 핍(`14px`, `99+` 캡)을 제공하고, 선택된 행(`.todo-row.is-selected`)은 `--row-surface`를 함께 갱신해 `.todo-veil`과 색 단차를 없앱니다. 15테마×라이트/다크 30조합 모두 `light-dark()` 없이 WCAG AA(`≥ 4.5:1`)를 유지하며, 개발 시 `?memo-layout-preview&bulk-qa`·`scripts/qa-bulk-dock.cjs`로 검수합니다.
- **날짜 뱃지 · D-Day 공통 말랑 딱지 규격 (`TodoList.svelte` · `DdayTodoChip.svelte` · `todos/todoBadgeMetrics.js` · `todoBadgeFit.svelte.js`, 설계 `docs/PRD-todo-deadline-badge.md`, 검수 `docs/QA-todo-deadline-badge-20261120.md`)**: 날짜 뱃지와 행 `DdayTodoChip`은 동일한 `999px` 슬림 캡슐·높이(`--tb-h`, `10pt=22px`)·UI 글자 비대칭 감쇠(`0.45/0.55`, `6~15pt`)·상단 `1px` 광택+하단 `1.5px` 림·자간(`-0.025em`)·세로 광학 보정(`0.065em`)·scoped `transform` 스프링(`dd-dnd` 드래그 무효화 안전)을 공유하고, 가로 폭만 날짜(창 내 전 행 및 하단 `.todo-date-button` 동일 고정 슬롯 `--tb-date-w`, `10pt=64px`) vs D-Day(내용 맞춤)로 역할을 분리합니다. `listContentEl` 바깥(`.todo-list-root` 직속) 숨김 프로브(`.todo-badge-probe`, `data-todo-deadline-btn` 절대 금지)가 `0~9`·`일~토` 최장 합성 표본으로 Overflow-Zero 3중 방어(자간→단계 축소→3차 슬롯 확장) 후 `todoBadgeFit`을 통해 도크를 0px 재동기화합니다. 마감일 5단계 색 계열·구간은 100% 보존하되 `getDeadlineInfo(deadline, appState.todayKey)` 반응형 자정 갱신, `NaN` `invalid` 중립 격리, 30조합 WCAG AA(`≥ 4.6:1`, 미설정 `≥ 3.0:1`, `light-dark()` 금지)를 적용합니다. 검수 `scripts/qa-todo-deadline-badge.cjs`.

### 마감일 달력 (날짜 선택 창, `date-picker`)
- 할 일 뱃지와 새 할 일 입력줄의 달력은 **메모 창 안이 아니라 별도 창**으로 뜹니다. 왜: 메모 창 최소 높이는 210px인데 달력은 약 240~270px이라, 창 안에서는 어디에 놓아도 잘렸습니다.
- `main.js`가 `date-picker` 라벨을 **가장 먼저** `DatePickerWindow`로 분기합니다. 이 경로에서 App·appState를 실행하지 않습니다(이 라벨로 저장소 키가 생기면 안 됨).
- 흐름: 메모 창(`datePickerClient.svelte.js`) ──open(요청 번호·버튼 화면 좌표·값·모양)──▶ 달력 창 ──closed(이유·고른 날짜)──▶ 메모 창 → `appState.setTodoDeadline(id, 날짜)`. 저장은 기존 경로 그대로이고 달력 창은 저장소를 건드리지 않습니다.
- 위치는 `popupPlacement.placePopup()` 한 곳에서 정합니다(아래 우선 → 위 → 옆 → 겹침). 크기는 **버튼이 있는 모니터의 배율**로 환산하고, 배율이 다른 모니터로 옮길 때는 크기·위치를 두 번 적용한 뒤 보여 주고 한 번 더 확인합니다(`toolkit.rs`와 같은 방식).
- 지켜야 할 것: ① 결과는 요청 번호가 맞을 때만 적용(늦게 온 옛 결과가 다른 할 일에 들어가지 않게) ② 날짜를 고르거나 Esc로 닫으면 **숨기기 전에** 요청 창으로 초점을 돌려줌 ③ 버튼 재클릭은 `pointerdown` 시점의 열림 상태로 판단(달력의 "초점 잃음"이 click보다 먼저 옴) ④ 숨기기 직전 카드를 감춰 다음에 열 때 지난 달력이 비치지 않게.
- **끌어 옮기기(중요):** 창 전체(카드 + 그림자 자리인 투명 여백)가 손잡이입니다. 빈 곳은 4px, 버튼 위는 12px 움직여야 끌기가 시작됩니다(날짜를 누르다 손이 흔들려도 선택이 취소되지 않게).
  - **"초점 잃음" 신호를 그대로 믿고 닫지 않습니다.** Windows가 창을 OS 이동 모드로 넘기면 최상위 창과 웹뷰 자식 창 사이로 초점이 오가며 가짜 신호가 옵니다(그대로 닫으면 달력을 잡는 순간 꺼집니다). 이동 중에는 무시하고, 아니면 70ms·420ms 두 번 `isFocused()`로 되물은 뒤에만 닫습니다.
  - 이동이 끝나면(이동 알림이 0.5초간 없으면) 초점과 키보드 커서를 되살리고, 화면 밖으로 나갔으면 `ensureWindowOnScreen`으로 되돌립니다.
- 개발 시 `?date-picker-preview`로 카드 모양·키보드·빠른 선택을 브라우저에서 확인합니다(테마·글꼴·크기·값을 바꿔 볼 수 있음).

### 설정 창 (`settings`) · 초기화 · 자동 실행
- `components/SettingsModal.svelte`는 탭 넷입니다: **모양**(테마+다크 모드 · 상단 디자인 · 보이는 영역) / **글자**(메모 글자 · 화면 글자 · 글꼴 추가) / **동작**(컴퓨터를 켜면 자동 실행 · 알림과 소리 · Tidy 툴킷) / **관리**(새로운 소식 · 앱 업데이트 · 초기화). 묶음 카드는 `components/settings/SettingsPanel.svelte`, 스위치 줄은 `SwitchRow.svelte`. 색은 고른 테마의 강조색(`--st-accent`)을 따르고 글자는 모두 em이라 "UI 글자 크기"에 맞춰 함께 커집니다.
- 값의 기본값·바뀜 판정·보내는 모양·창 크기는 `src/lib/settings/settingsForm.js` 한 곳입니다. 항목을 추가하면 `SETTINGS_DEFAULTS`·`APPLY_FIELDS`·`FIELD_TABS`·`toApplyPayload`를 함께 고칩니다. 메모 창이 설정 창을 열 때 보내는 값은 `settingsSnapshotFor()`(되돌리기 스냅샷 + 상단 디자인 + 전체 무음)이고, 여는 코드는 `headerWindows.js`의 `handleSettings()` 하나입니다(상단 메뉴·우클릭 메뉴 공용).
- 적용 시점: "바로 적용" 꼬리표(상단 디자인 · Tidy 툴킷)만 즉시, 나머지는 아래 버튼으로. **[완료]** = 적용하고 닫기, **[적용]** = 창을 연 채 바로 적용(바꾼 것이 있을 때만 켜짐, 누른 뒤 다시 꺼짐), [취소] = 적용 안 한 변경만 버림(2026-11-20, 예전 [반영]). 설정 창은 메모 저장소에 직접 쓰지 않고 `req-apply-settings`·`req-reset-config`로 메모 창에 보냅니다.
  - 받은 메모 창은 저장을 마친 뒤 `tidy-appearance-changed`(`APPEARANCE_CHANGED_EVENT`)를 알립니다. D-Day 위젯·컨트롤·리마인더는 저장 알림으로, 저장소를 직접 읽는 아카이브 창은 이 알림으로 열린 채 따라 바뀝니다.
  - **글꼴 이름 → font-family는 반드시 `resolveFontFamilyStack()`**(`fonts/fontCatalog.js`)으로 바꿉니다. 이름을 그대로 CSS에 넣으면 '맑은고딕'처럼 이름과 실제 글꼴 이름이 다른 시스템 글꼴이 적용되지 않습니다(우클릭 메뉴·D-Day 위젯·리마인더·아카이브에서 실제로 났던 문제).
  - 글자 적용 범위: 메모 글자 = 할 일·메모·마감된 일 본문, 메모 창 D-Day 배너 제목(컨트롤의 배너 미리보기도 같은 글꼴), 아카이브 창. 화면 글자 = 그 밖의 버튼·메뉴·제목, 우클릭 메뉴, D-Day 배너 틀·위젯·컨트롤·리마인더·달력. px로 디자인된 조각은 `--ui-font-scale`(화면 글자 pt/10, `App.svelte`)을 곱해 크기를 따라가게 합니다(D-Day 배너·머리 칩 0.8~1.5배, 우클릭 메뉴 `--ctx-fs-scale` 1~1.25배 — 메뉴 폭이 그만큼만 넓어짐).
  - 알림·무음은 모든 데이터 창이 `applySharedSettings()`로 함께 받습니다. 매니저만 받으면 다른 창의 다음 저장·매니저 승계 때 옛 값이 돌아옵니다. 창별 모양·글자는 요청한 창만 바꿉니다.
- **컴퓨터를 켜면 자동 실행**(`src/lib/autostart.js`): 기본 켜짐(사용자 결정 2026-09-30). 실제 등록은 Windows 시작 프로그램, "사용자가 껐다"는 선택은 온도계 저장 파일의 `display.windowsStart`(5.6.x부터 쓰던 자리 — 옮기면 이미 끈 사용자의 선택을 잃습니다). 앱은 시작할 때 `ensureLaunchAtStartup()`으로 "끄지 않았는데 등록이 없으면" 등록합니다. 바꾸는 곳은 설정 창뿐입니다.
- **설정 초기화**: 설정을 연 메모 창의 모양·글자·창 크기(`req-reset-config`) + 알림·무음(기본값을 `req-apply-settings`로 방송) + 자동 실행(켜짐). 할 일·메모는 건드리지 않습니다.
- **데이터 초기화**(`src-tauri/src/factory_reset.rs`): 앱 데이터 폴더를 통째로 비우고 다시 시작합니다(메모·백업·툴킷 자료·급식·글꼴·통계 설치 ID 전부). 경고 창 두 번, 두 번째 [모두 지우기]는 3초 뒤에 눌립니다.
  - 떠 있는 채로 지우지 않습니다. 저장 플러그인이 종료할 때 메모리 내용을 다시 쓰고 SQLite·캐시가 파일을 쥐고 있어 지운 파일이 되살아납니다. `factory_reset` 명령은 표식 파일(`factory-reset.pending`)만 남기고 `request_restart()`하며, 다음 시작의 `setup` **맨 앞**(`run_pending` — 백업 복구 `protect_store_file`보다 먼저)에서 비웁니다.
  - `defer_startup_windows()`로 기본 창 생성을 미룹니다. Tauri는 원래 사용자 `setup`보다 먼저 창을 만들므로, 미루지 않으면 초기화·백업 복구 전에 JS가 저장소를 읽거나 웹뷰가 캐시를 잠급니다. 초기화·백업 점검·통계 준비 뒤 원래 창 옵션으로 만듭니다.
  - 표식을 먼저 지우고(못 지우면 아무것도 지우지 않음), 폴더 이름이 앱 식별자이고 링크가 아닐 때만 비웁니다. Windows의 별도 앱 로컬 데이터 폴더(웹뷰 캐시·localStorage)도 함께 비웁니다. 새 저장 파일을 이 두 앱 폴더 밖에 만들면 초기화에서 빠지니 이 절차에 넣으세요.
  - 창 하나의 내용만 비우는 것은 상단 메뉴의 "모든 내용 초기화"(`HeaderActions.svelte` → `appState.resetContent()`)입니다.
- **무잔상 프레임 (`Zero-Halo Flush Edge`):** `headerWindows.js`에서 `shadow: false, visible: false`로 열고 `set-settings-target` 수신 후 표시하며, `SettingsModal.svelte`는 `html`/`body`/`#app` 투명, `.st-root { border: 0; background-clip: padding-box; overflow: hidden; isolation: isolate; }`, 불투명 6자리 Hex `--st-edge-solid` 내측 1px 림(`.st-root::after`)을 씁니다.
- 개발 시 `?header-preview&settings`(`&theme=mauve`, `&dark`, `&autostart-off`, `&autostart-fail`, `&wipe-busy`). 검수 스크립트 `scripts/qa-settings.cjs`(Playwright, 캡처는 `output/qa/settings/`), 기록은 `docs/QA-settings.md`.

### D-Day 위젯 (`dday`) · 독립 설정 팝업 (`dday-widget-menu`)
- 위젯 설정 메뉴는 창 내부에 그리지 않고 독립 보조 창 **`dday-widget-menu`**(`DdayWidgetMenuWindow.svelte` · `DdayWidgetSettingsPanel.svelte`, [PRD-dday-widget-and-settings-frame.md](docs/PRD-dday-widget-and-settings-frame.md))로 띄웁니다. `tray.rs::TRANSIENT_LABELS`와 `analytics.rs::window_kind`("dday")에 등록하고, `lib.rs`에서 `"dday"` 창 파괴 시 함께 정리합니다.
- **권위 호스트 규약:** `dday-widget-menu`는 `tidy-task-dday.json`을 직접 쓰지 않고 액션만 발행하며, 호스트(`dday`)의 `widgetSection` 단일 직렬 큐(`autoOpen` ON 시 `geometry` 원자 저장, `alwaysOnTop` 토글 시 팝업 z-order 재상승)가 반영합니다. 팝업 내 `창 범위`는 WebView2 OS 드롭다운 `blur` 닫힘을 막기 위해 인-DOM 커스텀 콤보박스(`role="combobox"` + `role="listbox"`)를 유지합니다.
- **테마 & 무잔상 프레임:** `ddayWidgetTheme.js`가 메모 창 15종 테마와 다크 모드를 명시적 6자리 Hex 토큰으로 계산합니다(`light-dark()` 금지, `auto` 모드에서 툴킷 `systemDark` 비간섭). 위젯(`w1`·`w4`·빈 상태)과 팝업 모두 `Zero-Halo Flush Edge`(루트 여백 0, 외부 그림자/`drop-shadow` 없음, 인-프레임 장식, `::after` 불투명 내측 1px 림)와 우측 상단 호버 전용 macOS 독(`.dw-ctrl-zone` · `DdayResizeHandles` `cornerSize={10}`과 비중첩)을 사용합니다.
- 개발 시 `?toolkit-preview=dday`(`&skin=w1|w4`, `&theme=periwinkle`, `&menu`, `&w=170&h=175`) 및 `?dday-widget-menu-preview`.

### D-Day 컨트롤 패널 (`dday-control`)
- **무여백 프레임 & 동쪽 핸들 분리:** `ddaySync.js::openDdayControlWindow`가 기존 창에는 `setTarget` 후 `show`/`setFocus`하고, 새 창은 URL 부트스트랩 쿼리(`ddayCtrlTarget`·`theme`·`dark`·`uifont`·`fs`) + `controlReady` + `document.fonts.ready` 대기 후 표시합니다. `DdayControlModal.svelte`는 `.ctrl-host` 여백 0·투명, `.ctrl-shell` 외부 그림자 `none`·불투명 6자리 Hex `--dd-ctrl-border`를 유지하고, `.ctrl-scroll`·`.es-scroll`·`.ar-scroll`에 `margin-right: 4px; scrollbar-gutter: stable`을 두어 동쪽 4px 리사이즈 핸들과 스크롤바를 분리하며, `DdayResizeHandles` `cornerSize={10}`으로 우상단 `.ctrl-close` 클릭을 가리지 않습니다.
- **15종 테마 · UI 글꼴 연동:** `ddayControlTheme.js`(`resolveControlThemeTokens`, `resolveUiFontStack`)가 15개 테마 × 라이트/다크 30조합을 명시적 6자리 Hex 토큰으로 계산합니다(`light-dark()` 금지, `ensureContrastAgainstAll >= 4.6`, 다크 파스텔 `#111827` `onAccent`, `--header-*`, `--dd-scroll-*`). `uiFontFamily`는 내장 48종(`BUILTIN_FONTS`) + 창별 커스텀 폰트(`watchCustomFonts` + `registerFontFace`)를 `--ui-font-family` 및 `--global-font-family`(배너 연동)에 반영하고 `.ctrl-shell :global(button|input|select|textarea)`에 `font-family: inherit`를 강제합니다. 하단 `[완료]` CTA(`title="창 닫기"`)는 `+ 새 D-Day`와 동일한 `--dd-accent-fill`/`--dd-on-accent`를 사용합니다.
- **스마트 세로 드래그 정렬 & 비동기 오버레이:** `DdayRowCard.svelte`의 왼쪽 `.dd-order` 화살표를 제거했고, `ddaySort.js::canStartDdaySort`(거부 기본 원칙: `.dd-title-btn[data-dday-sortable]`과 카드 빈 몸통만 허용, 모든 `<button>`에 `data-dday-sortable` 또는 `data-dday-no-sort` 필수 선언 — `ddaySort.test.js` 정적 감사) + `createVerticalSort.js`(`RestrictToVerticalAxis` + `RestrictToVerticalBounds` 스크롤 영역 Y 제한 + `'showPopover'` 피처 가드 + 180ms WAAPI 착지) + `ddayVerticalSort.js`로 정렬합니다. `:global(html), :global(body), :global(#app)`에 `width: 100%; height: 100%`가 없으면 `@dnd-kit/dom` `SortableKeyboardPlugin`(`getVisibleBoundingRectangle`)이 0px로 클리핑해 키보드 `ArrowDown`/`ArrowUp`이 동작하지 않으니 유지해야 하며, `guardDown`은 마우스 우클릭(`button === 2`) 유휴 시 `touchOrPenHeld`를 켜지 않아 빠른 메뉴를 가리지 않습니다. 비동기 `reorder` IPC는 `ddaySort.js` 오버레이 리듀서(`settleOrderOverlay` → `mergeSnapshot` 순서 필수)로 되튐·잠금·경합을 방어하고, 완료 버튼 연타는 `completingIds` + `removalGuard`로 1건만 처리합니다.
- **항상 1열 & 4계층 창 리사이즈 하네스:** `.ctrl-list`는 모든 폭에서 1열을 유지(`ddayLayout.js` `listGrid2Col = false`, `compactWidth < 360`, `wideEdit/wideSettings >= 536`)하며, `ddayModel.js`(`DDAY_CONTROL_BOUNDS` `340..580 × 460..860`, 위치 보존형 `normalizeControlGeometry`) · `ddayWindowBounds.js`(`resolveControlSizeLimits`, `applyControlWindowLimits`, `maximizable: false`) · `DdayControlModal`(`onMoved` 모니터 상한 갱신, `onScaleChanged` 500ms 억제 + 2연속 일치 저장 가드) 4계층으로 폭주·DPI 오저장을 막습니다.
- 개발 시 `?dday-control-preview`(`&frame=native`, `&handles=1`, `&theme=<id>`, `&dark=0|1`, `&uifont=<name>`, `&fs=<9..16>`, `&w=&h=`, `&tab=list|settings|archive|edit`, `&items=`, `&windows=`, `&ipc-delay=`, `&ipc-fail=1`, `&ipc-frozen=1`). 검수 스크립트 `scripts/qa-dday-control.cjs`(캡처 `output/qa/dday-control/`), 검수 기록 [QA-dday-control-panel.md](docs/QA-dday-control-panel.md), 설계 [PRD-dday-control-panel.md](docs/PRD-dday-control-panel.md).

### 급식 창
- `main.js`가 `meal`, `meal-search`, `meal-settings`를 별도 `MealApp`으로 분기합니다. 이 경로에서 메모의 App/appState 효과를 실행하지 않습니다.
- 컴포넌트는 `src/components/meal/`, 파서·캐시·설정·창 도우미는 `src/lib/meal/`, 나이스 요청은 `src-tauri/src/neis.rs`입니다.
- 저장소는 `tidy-task-meal.json`이며 설정을 필드별 키로 저장합니다. 메인 모양/커스텀 글꼴은 기존 저장소를 읽기만 합니다. 내장 글꼴 목록은 `src/lib/builtinFonts.js`를 공유하고 appState가 기존 export를 유지합니다.
- 개발 시 `?meal-design`으로 실제 컴포넌트 시안을, `?meal-matrix`로 크기·배율 검수 화면을 엽니다. 시안 데이터는 실제 조회 결과와 구분합니다.
- 인증키 주입·검수와 남은 네이티브 확인 사항은 `docs/급식창-구현-검수.md`를 참고하세요.

### 타이머 소리 (시계음·종료 경고음·종료음)
- 설정 키는 `tickSound`·`warningSound`·`endSound`(스톱워치는 `tickSound`만). 목록은 `soundLibrary.js`의 `SOUND_LIBRARY` 하나이고, Rust `toolkit.rs`의 `TICK_SOUNDS`·`WARNING_SOUNDS`·`END_SOUNDS`와 같아야 합니다(`soundLibrary.test.js`가 대조). 모르는 값은 저장을 거부하고, 읽을 때는 그 타이머의 기본 소리로 둡니다.
- 기본값은 타이머마다 예전부터 울리던 소리입니다(`DEFAULT_SOUNDS`). 업데이트로 사용자의 소리가 바뀌지 않게, 기본값을 바꾸지 마세요.
- 반복음(시계음·경고음)은 정확히 1초(또는 2초) 길이여야 초가 바뀌는 순간에 맞춰 울립니다. 새 음원은 손으로 자르지 말고 가공 스크립트에 원본(SHA-256)·가공 방법을 적어 `node scripts/prepare-timer-sound-library.mjs`로 만듭니다(매니페스트·`timer-sounds/LICENSE.txt` 자동 갱신). CC BY·Apache 원본은 저작자 표시가 필요합니다.
- 드롭다운(`ToolkitSelect`)은 body로 옮겨 그리고 창 가장자리에서 뒤집힙니다. 목록이 열린 채 누른 Esc는 bits-ui가 `preventDefault`로 표시하므로, 창 전체 Esc 처리(최대화 풀기·패널 접기)는 `e.defaultPrevented`면 건너뜁니다(`TimerApp.keys`). 검수 기록은 `docs/QA-timer-sound-library.md`.

### 시계 창 (툴킷 `clock`)
- 화면 시각 = PC 시각 + 표준시 보정값. 표준시를 매초 받아 오지 않습니다(끊기면 시계가 멈추므로). 한국 시간은 UTC+9 고정(`src/lib/clock/clockTime.js`)이며 PC 시간대·Intl에 기대지 않습니다.
- 보정값은 Rust `src-tauri/src/clock_time.rs`의 `clock_time_offset`이 잽니다: NTP 4대(KRISS 2·Google·Microsoft) → 실패 시 HTTPS Date → HTTP Date, 어느 단계든 다수결. Windows 시각은 절대 바꾸지 않습니다. 실제 네트워크 확인: `cargo test --lib live_sources -- --ignored --nocapture`.
- 보정값 관리(`timeSync.js`): 1시간마다 재측정, 실패 시 30초→30분 백오프. `clock_wall_skew`(PC 시각 − GetTickCount64)가 0.3초 넘게 변하면 PC 시각 변경으로 보고 보정값을 그만큼 고칩니다(절전은 이 값을 바꾸지 않음). 초 경계 예약·늦은 틱 감지는 `ticker.js`.
- 설정은 툴킷 설정 파일 `preferences.clock`(스키마 8). 검증 규칙은 JS `clockPreferences.js`와 Rust `toolkit.rs`의 `clock` 분기가 같아야 합니다(제목 30자는 코드포인트 기준).
- CSS에서 `light-dark()`를 쓰지 않습니다. 배포 빌드의 lightningcss가 변수 대체 코드로 바꾸는데, 툴킷은 다크 모드를 인라인 `color-scheme`으로 켜서 그 변수가 비어 값이 사라집니다. 시계는 `data-scheme` 속성으로 분기합니다.
- 개발 시 `?toolkit-preview=clock`, 경계 확인은 `&clock-at=2026-09-23T23:59:55%2B09:00`(가짜 시각에서 출발, 개발 전용).

### 점수판 · 학급 온도계 (툴킷 `scoreboard-*`, `thermometer`)
- 툴킷의 "점수판" 버튼은 드롭다운 창 `toolkit-scoreboard-menu`(개인·모둠·커스텀)를 엽니다. 숨어 상주하는 팝업이라 `tray.rs`의 `TRANSIENT_LABELS`에 들어 있습니다.
- **학급 명단과 이어지는 것은 개인 점수판뿐**입니다(학급 id별 점수). 모둠·커스텀 점수판은 명단과 상관없습니다. 온도계는 학급마다 따로(`sets[학급id]`, 명단이 없으면 `default` 한 묶음).
- 저장: `tidy-task-scoreboard.json`(구역 shared·personal·group·custom), `tidy-task-thermometer.json`(구역 main). 구역마다 revision이 있어 `scores_write(expected_revision)`이 어긋나면 `CONFLICT` → `section.js`가 다시 읽고 대기 중 변경을 다시 적용합니다. 누르는 즉시 화면에 반영하고 저장은 뒤에서 합칩니다.
  - Rust `check_data` 제한(문자열 200자·배열 1000개·깊이 10·2MB)을 넘는 자료를 만들지 않습니다. 긴 입력(커스텀 초안)은 줄 배열로 저장합니다.
  - 업데이트 설치 전 `app_update.rs`가 `scores::LOCK`을 잡고, `snapshot_before_update`가 두 파일의 `*.before-update.json` 사본을 만듭니다. 새 저장 경로를 만들면 이 흐름에서도 기록되는지 확인하세요.
- 온도계는 처음 1개, 설정 → 기본에서 2개까지. 창 최소 크기는 1개 380×520, 2개 760×520이며 Rust `work_window_size("thermometer")`·`thermometer_pair_size()`와 JS `setToolMinSize`(ThermometerApp) 값이 같아야 합니다.
- 날짜 규칙: 자동 식힘은 **켠 날부터** 셉니다 — 설정을 바꿀 때 `applySettings(t, patch, today)`가 `lastCooledOn`을 적습니다. `catchUp`(자동 식힘·기한 판정)은 창 열기·초점·10분마다 부르며 여러 번 불러도 결과가 같아야 합니다.
- 숫자 굴림(`components/scores/RollingNumber.svelte`)은 WAAPI로 직접 움직이고 끝·취소·시간 초과 때 옛 숫자를 반드시 지웁니다. Svelte `{#key}` in/out 전환은 연타·가려진 창에서 잔상이 남았습니다.
- **미니 온도계**(`thermometer-display`, `ThermometerDisplay.svelte`, 설정은 `display` 구역 · 사용자 요청 2026-09-30):
  - 관리 창의 "미니 온도계" 스위치는 **창만 띄웁니다**. 다음 실행 때 다시 열기(`autoOpen`)는 미니 창 설정의 "Tidy Task와 함께 열기"를 사용자가 직접 켤 때만 켜집니다(기본 꺼짐, `showInMini`는 `autoOpen`을 건드리지 않음). 새 경로를 만들 때도 저절로 켜지게 하지 마세요.
  - 같은 토글이 위치·크기 기억까지 맡습니다(`display.js`의 `savedGeometry` — 켠 동안에만 저장·복원). 따로 있던 `rememberPosition`은 없앴습니다.
  - Windows 시작 프로그램 등록은 미니 온도계가 다루지 않습니다(설정 창 · `src/lib/autostart.js`). 다만 그 선택값이 같은 구역의 `windowsStart`에 있으므로 `normalizeDisplay`에서 이 필드를 빼면 안 됩니다(미니 설정을 저장할 때 지워져 꺼 둔 자동 실행이 다시 켜짐).
  - 설정 패널은 "고르는 것 = 체크(온도계 딱지 · 칩), 켜는 것 = 스위치, 한 번 하는 동작 = 맨 아래 버튼"으로 나눕니다. 패널 CSS에 `light-dark()`를 쓰지 않습니다(시계 창 절 참고).
- 개발 시 `?toolkit-preview=scoreboard-personal|scoreboard-group|scoreboard-custom|thermometer|toolkit-scoreboard-menu`, 날짜 흉내 `&thermo-today=2026-09-28`(개발 전용). 미리보기 저장은 localStorage `tidy-scores-preview-v1:<저장소>`입니다. 검수 기록은 `docs/QA-scoreboard.md`.

### 학급 투표 (툴킷 `vote`, `vote-teacher`)
- 학생은 키보드 숫자키로만 투표합니다(마우스·터치 투표 없음). 투표 단계(부스·개표 대기)에서는 `VoteApp`이 창 전체의 keydown·keyup을 먼저 잡아 부스로만 넘기고(선생님 메뉴·확인창이 없을 때의 Esc도 부스로 — 다시 투표하기 팝업 닫기), 선생님 버튼·확인창은 마우스로만 눌립니다(`tabindex=-1`, 경고 창 버튼은 `pointerup`). 새 버튼을 투표 화면에 넣을 때도 이 원칙을 지키세요.
- **비밀 원칙**: 투표판 화면 값은 `ballot.js`의 `view()`만 보고, 어떤 번호·기권이든 같아야 합니다(단위 테스트가 확인). 효과음 `vote.cast`는 모든 표에 같습니다. 표는 무작위 위치에 끼우고 시각을 남기지 않으며, 개표 전에는 선생님도 득표를 못 봅니다. 공개 전 카드에 결과 글자를 미리 넣지 않습니다(뒷면 숨김이 깨져도 비치지 않게).
- **스페이스바 · Enter는 쓰지 않습니다**(2026-09-26): 첫 친구는 곧바로 투표판, 번호를 누르면 "투표했어요!"(`DONE_MS` 1.3초) → 저절로 봉인 → "다음 친구 차례예요"(`HANDOFF_MS` 1.4초) → 저절로 새 투표판. 이 두 시간 동안 숫자를 모두 무시하는 것이 연타로 두 번째 표가 들어가는 것을 막는 유일한 틈이니 줄이거나 없애지 마세요. 완료 화면에 [다음 친구 투표]·Enter를 다시 넣지 마세요(사용자: "학생들이 빨리빨리 해야 하는데 번거롭다").
- **다시 투표하기**(2026-09-26): 투표판 오른쪽 위 [다시 투표하기] 또는 백스페이스(고르던 표가 없을 때 — 투표했어요 · 다음 친구 화면에서도) → 팝업(`booth/UndoDialog.svelte`) → Enter · [다시 투표하기]면 **저장소의 `lastBallotId`**(선생님 [직전 표 취소]와 같은 표)를 뺍니다. Esc · 백스페이스 · [아니요]는 닫기. 팝업이 뜬 뒤 `UNDO_ARM_MS`(0.4초) 안의 Enter는 무시(연타로 보지도 않고 취소되지 않게), 팝업이 떠 있는 동안에는 저절로 넘어가지 않습니다(`dueAt`).
- **투표는 선생님이 멈추지 않으면 멈추지 않습니다**(2026-09-26): 잠시 멈춤 · "잠시 쉬어요" 화면 · 초점 가림막을 없앴습니다. 창을 다시 열 때 · 안내 다시 보기 · 저장 3회 실패 · 되돌리기 뒤에도 `paused`로 바꾸지 않습니다(`paused`는 예전 저장 파일 호환용으로만 남음, 열 때 `voting`으로 풂). 선생님 메뉴 · 경고 · 확인창이 열려 있는 동안만 부스가 막힙니다(`held`).
  - **투표판은 키보드(초점)를 스스로 되찾지 않습니다**(2026-09-26 사용자 요청): 예전의 0.25초 뒤 `setFocus()` 되찾기 때문에 투표 중에는 다른 창에 입력할 수 없었습니다(누르자마자 투표판이 초점을 빼앗음). 다른 창에 초점이 있는 동안 투표판 왼쪽 위에 작은 알림("키보드가 다른 창에 있어요")만 띄우고, 막지도 멈추지도 않습니다. `setFocus()`로 되찾는 코드도, 가림막도 다시 넣지 마세요. 선생님 창만 자기 버튼 · pointerup · 창 옮김이 끝난 뒤(0.5초) 투표판에 돌려줍니다(선생님이 그 창을 쓴 직후라서). 새 멈춤 경로를 만들지 마세요.
- 표 저장은 `mutateAndConfirm`으로 **저장 확인 뒤에만** 완료 화면으로 넘어갑니다. session 구역은 "투표 있음 | `{id:null}`" 두 모양이고, 변경 함수(`ballots.js`)는 맨 앞에서 id·단계를 보고 할 수 없으면 입력을 그대로 돌려줍니다(충돌 재적용에 안전).
- 저장: `tidy-task-vote.json`(구역 session·archive·draft·prefs, `scores.rs`). 업데이트 직전 사본에 포함됩니다. 기록함은 최근 30개, 결선은 원래 기록의 `runoffs`에 묶입니다.
- 선생님 창은 같은 저장소를 같은 변경 함수로 고치고, 저장하지 않는 신호(안내 넘기기·개표 재생·골라 공개)는 `remote.js`(`vote-remote` / `vote-state`, 미리보기는 BroadcastChannel)로 주고받습니다. 누른 뒤 0.15초 만에 `focusBoard()`로 키보드를 투표판에 돌려줍니다.
- 효과음 음량은 `audio.js`의 `LOUDNESS`(PRD 목표, BS.1770) · `TRIM`(보정) · `TAME`(타격음 봉우리 누름) 표 한곳에서 정합니다. 소리를 고치면 미리보기에서 `renderCue` + `loudness.js`로 다시 재서 표를 고치세요(최고점 −3dBTP가 먼저). 녹음 파일은 `src/assets/vote/audio/{id}.wav|ogg`, 캐릭터 그림은 `src/assets/vote/characters/{m1..f9}.webp`에 넣으면 코드 수정 없이 우선 쓰입니다.
- **배경 음악**(`music.js`, 2026-09-26): 곡은 `public/music` — `main`(첫 화면·만들기·준비·결과 뒤) · `vote`(안내·투표·마감) · `vote counting`(개표·다시 보기). 곡은 화면이 아니라 **곡이 바뀔 때만** 교차로 넘기고(같은 곡 화면끼리는 끊기지 않음), 곡마다 재생기 하나라 겹치지 않습니다. 결과 화면(개표 직후)은 개표 곡을 걷고 축하 소리 뒤에 메인을 올립니다. 곡 끝은 다음 바퀴 처음과 4초 겹쳐 잇습니다.
  - 켜기/끄기는 `prefs.music` 하나(제목줄 `MusicToggle` · 선생님 메뉴 · 선생님 창 공통) — 저장되므로 화면을 옮기거나 창을 다시 열어도 유지. 끄기·전체 소리 끄기는 "잠시 멈춤"(다시 켜면 이어서). 켤 때 전체 소리가 꺼져 있으면 함께 켭니다(`musicTogglePatch`).
  - 음악은 **투표판 창에서만** 만듭니다(선생님 창은 설정만 바꿈). 음량은 곡마다 잰 LUFS로 −27 LUFS에 맞추고, 안내 음성 때 −8dB · 큰 효과음(`MUSIC_DUCK`) 때 잠깐 낮춥니다. 곡 파일을 바꾸면 `ffmpeg -i 파일 -af ebur128 -f null -`로 다시 재서 `MUSIC_TRACKS.lufs`를 고치세요. 화면 전환 도중 잠깐 거쳐 가는 view가 생기지 않게 하세요(예: `finishArchive`는 투표를 비우기 전에 `screen='result'`). 개발 미리보기 콘솔에서 `__voteMusic.snapshot()`으로 곡·크기·위치를 봅니다.
- 작업 창 1280×820(최소 760×560), 선생님 창 440×760(최소 380×560) — Rust `work_window_size("vote" | "vote-teacher")`와 JS 미리보기 크기(`toolkit/windows.js`)가 같아야 합니다.
- 준비 화면(`prep/PrepScreen.svelte`) 확인 카드의 체크는 실제 상태(전체 화면·놓인 모니터·소리 켜짐·눌러 본 키)에서 `$derived`로 계산합니다. `$effect` 안에서 읽은 상태를 다시 쓰면 무한 반복 오류(`effect_update_depth_exceeded`)로 창 전체의 화면 갱신이 멈춰 모든 버튼이 먹통이 됩니다(실제로 났던 사고). 오늘의 후보 판 크기는 `layout.js`의 `lineupGrid`가 정합니다.
- 개발 시 `?toolkit-preview=vote`(선생님 창은 `vote-teacher`), 예시 채우기 `&vote-fixture=candidate9|opinion|yesno3|voting|counting-<방식>[-yesno]|result|result-tie|result-winner|archive`, 효과음 청취·음량 검수 `&vote-sounds`(모두 개발 전용, 배포 번들에 없음). 검수 기록은 `docs/QA-vote.md`.

### 글꼴 카탈로그 · 독립 글꼴 선택 팝업 (`font-picker`)
- `src/assets/fonts/`에 기존 38종을 모두 보존한 채 24종을 더해 총 62개 `.woff2` + 시스템 10종 = **72종 내장 글꼴**(6개 카테고리 · 43개 패밀리 행)을 `src/lib/fonts/fontCatalog.js`가 단일 진실 공급원으로 관리합니다. `BUILTIN_FONTS`는 `flattenBuiltinFonts()` 파생본으로 기존 `{ name, family }` 계약을 유지합니다. 기존 번들 글꼴(교보 손글씨 2019~2025, 여기어때 잘난체 1·2·고딕 등)은 삭제·개명하지 않습니다.
- 글꼴 선택 UI는 `FontPickerPanel.svelte`(H3 상단 미니 카테고리 탭 + 인라인 굵기/시리즈 캡슐 + D1 에어리 포스트잇 스킨) 하나를 공유합니다. 굵기 칩에 커서/포커스를 올리면 해당 패밀리 행 이름이 실제 `.woff2` 글꼴로 즉시 미리보기 됩니다.
- Tauri에서는 **비이동(Non-Draggable) 독립 팝업 창** `font-picker`(`FontPickerWindow.svelte`, Zero-Halo Flush Edge: `shadow: false` · `transparent: true` · 불투명 1px 내측 림)로 버튼 바로 아래/위(`2px` 간격)에 밀착해 열립니다. 호스트 창 이동·리사이즈·스크롤·우클릭 메뉴·비활성화 시 즉시 닫혀 허공에 남지 않습니다. 우클릭 `ctx-menu` 내부(`ContextFormatBar`)만 이중 팝업 충돌을 피하려 같은 패널의 `variant="inline"`을 씁니다.
- `font-picker`는 비데이터 임시 창입니다(`isDataWindowLabel === false`, Rust `tray.rs::TRANSIENT_LABELS` 및 `analytics.rs::window_kind => "other"` 등록, `lib.rs` 호스트 `Destroyed` 시 `font-picker:requester-destroyed` 발행). `fontPickerTheme.js`는 `light-dark()`/`color-mix()` 없이 Tidy 15종 + Toolkit 6종 × 라이트/다크 42조합을 명시적 hex/rgba로 제공합니다.
- 폰트 이름 비교에는 `.includes()` 대신 `matchFontName()`(`src/lib/editor/richTextFormat.js`)을 써야 접두어 겹침(`여기어때 잘난체` vs `여기어때 잘난체 2`/`고딕`)이 오인식되지 않습니다. 개발 미리보기는 `?font-picker-preview`, 설계 문서는 `docs/PRD-font-catalog-and-picker-popup.md`, 검수 기록은 `docs/QA-font-picker.md`.
