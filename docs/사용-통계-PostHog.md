# Tidy Task 사용 통계 (PostHog)

앱 데이터는 계속 로컬에 저장합니다. 배포 빌드는 더 나은 프로그램과 안정적인 업데이트를 위해 제한된 익명 사용 이벤트를 자동으로 PostHog에 전송합니다. 계정 로그인, 메모 동기화, 화면 녹화, 자동 클릭 수집은 도입하지 않습니다.

## 처음 사용하는 분께

PostHog는 앱이 보내는 작은 활동 기록을 모아 그래프로 보여 주는 서비스입니다. 예를 들어 할 일을 하나 추가하면 `todo_created`라는 기록을 보냅니다. 할 일의 내용은 보내지 않습니다. 이미 앱에 전송 로직이 있으므로 웹사이트용 JavaScript 코드를 추가하거나 SDK를 다시 설치할 필요가 없습니다.

세 가지만 구분하면 됩니다.

- **이벤트**: 한 번의 활동 기록. 한 설치본에서 100번 조작하면 여러 이벤트가 생깁니다.
- **고유 이용자(Unique users)**: 같은 설치 ID는 선택한 기간에 한 번만 셉니다. 이 앱에서는 사람 수가 아니라 관측된 설치본 수입니다.
- **프로젝트 토큰(Project token)**: 어느 PostHog 프로젝트로 보낼지 정하는 공개 수집용 값입니다. 개인 API 키와 다릅니다.

한 사람이 PC 두 대를 쓰면 두 설치본입니다. 여러 사람이 같은 설치본을 쓰면 하나입니다. 통계 기능이 없는 구버전과 장기 오프라인 사용은 포함되지 않을 수 있습니다. 따라서 차트 이름도 ‘전체 이용자’보다는 **‘활성 설치 수’**로 붙이는 것이 정확합니다.

## 연결하기

1. [PostHog](https://app.posthog.com)에서 계정과 프로젝트를 만듭니다. 처음에는 운영용 `Tidy Task`와 개발 확인용 `Tidy Task Test` 두 프로젝트를 구분해 두면 편합니다. EU 프로젝트는 [EU PostHog](https://eu.posthog.com)을 사용합니다.
2. 프로젝트 설정에서 **공개 Project token**을 확인합니다. `phc_…` 또는 `ph_project_…` 형식입니다. 개인 API 키나 secret key는 앱에 넣지 않습니다.
3. `src-tauri/.env`에 다음 값을 추가합니다. 파일이 없다면 같은 폴더의 `.env.example`을 복사해 `.env`로 이름을 바꿉니다. 기존 NEIS 설정을 보존합니다. 예시 문구 대신 실제 토큰을 넣으세요.

```dotenv
POSTHOG_PROJECT_TOKEN=프로젝트의_공개_토큰
POSTHOG_HOST=https://us.i.posthog.com
POSTHOG_DEV_ENABLED=0
```

EU 프로젝트라면 `POSTHOG_HOST=https://eu.i.posthog.com`을 사용합니다. 값은 **Rust 빌드 시점**에 포함되므로 변경 후 설치 파일을 다시 빌드해야 합니다. 프런트 Vite 빌드만으로 반영되지 않습니다.

```powershell
npm.cmd run tauri build
```

토큰이 비어 있거나 지역 주소가 허용된 주소가 아니면 수집을 시작하지 않습니다. 개발 빌드는 기본적으로 꺼져 있습니다. 개발 검증은 별도 테스트 프로젝트와 `POSTHOG_DEV_ENABLED=1`을 사용하세요. 개발 빌드 이벤트에는 `environment=test`가 붙습니다.

배포 빌드에서는 이 설정 누락을 허용하지 않습니다. `npm run release`는 서명과 빌드 전에 공개 Project token과 수집 주소를 확인하며, `cargo` 또는 `tauri`로 직접 release 빌드를 해도 `build.rs`가 잘못된 설정을 거부합니다. `.env`를 고친 뒤에도 이미 만든 설치 파일은 바뀌지 않으므로 반드시 Rust 실행 파일과 설치 파일을 새로 빌드해야 합니다.

릴리스 스크립트는 실행 파일에 실제 설정이 포함되었는지 확인하고, 서명된 설치 파일의 해시와 설정의 해시를 `설치파일.exe.analytics.json`에 기록합니다. `--skip-build`는 이 확인 기록과 일치하는 설치 파일만 다시 준비할 수 있습니다. 확인 기록에는 토큰 원문이 없으며 GitHub에 올릴 파일에도 포함하지 않습니다. 확인 기록이 없는 예전 설치 파일은 새로 빌드하세요.

처음 확인할 때는 테스트 프로젝트의 토큰과 `POSTHOG_DEV_ENABLED=1`을 저장한 다음 프로젝트 폴더에서 `npm.cmd run tauri dev`를 실행합니다. `npm.cmd run dev`만 실행한 웹 브라우저 미리보기에서는 통계를 보내지 않습니다. 토큰을 바꿨다면 실행 중인 개발 앱을 완전히 종료하고 다시 실행하세요.

배포할 때는 운영 프로젝트 토큰과 `POSTHOG_DEV_ENABLED=0`으로 바꾸고 위의 `tauri build`를 실행합니다. 만들어진 설치 파일은 `src-tauri/target/release/bundle/nsis` 또는 `msi` 폴더에서 확인합니다. 기존 설치 파일에는 설정 변경이 반영되지 않습니다. NEIS 키가 없는 배포 빌드는 별도 빌드 규칙에 따라 실패하므로 기존 급식 API 설정을 지우지 마세요.

## 자동 집계 방식

- 연결된 배포 빌드는 앱 시작부터 자동으로 집계합니다. 참여 팝업과 시스템 설정의 참여·중지 버튼은 없습니다.
- 기능 설명 창에서 수집 목적과 수집·제외 항목을 안내합니다.
- 주 설정 파일과 분리된 `tidy-task-analytics.json`을 앱 데이터 폴더에 저장합니다. 개발 빌드는 `tidy-task-analytics-test.json`을 사용해 ID와 전송 대기열을 분리합니다. 메모 백업/복구에 통계 ID를 섞지 않습니다.
- 프로젝트 토큰이나 지역을 바꾸면 새 ID로 시작합니다. 이전 프로젝트의 대기 이벤트는 새 프로젝트에 보내지 않습니다. 목적지가 저장되지 않은 구버전 파일을 처음 읽을 때는 ID를 유지하되, 목적지를 검증할 수 없는 기존 대기 이벤트를 한 번 비웁니다.
- 이전 버전에서 통계 참여를 중지했던 로컬 설정은 5.1.2부터 더 이상 사용하지 않으며, 5.1.2 배포 빌드에서는 자동 집계를 시작합니다.

## 첫 번째 이용자 그래프 만들기

1. 연결된 빌드를 실행하고 할 일 추가나 메모 입력을 한 번 해 보세요.
2. PostHog의 **Activity / Live events**에서 `app_started`, `active_minute`, `todo_created` 등을 찾습니다. 정상 연결에서는 전송이 보통 15초 단위이며 서버 처리·화면 갱신 시간이 더 걸릴 수 있습니다.
3. 이벤트 하나를 열고 `distinct_id`, `environment`, `app_version`을 확인합니다. 창을 여러 개 사용해도 `distinct_id`는 같아야 합니다.
4. **Product analytics → New insight → Trends**에서 이벤트로 `active_minute`를 선택합니다. 화면 버전에 따라 메뉴 표현은 조금 다를 수 있습니다.
5. 집계 방식을 **Unique users**로 고릅니다. **Total count**로 두면 이용자 수 대신 활동 이벤트 수가 나옵니다.
6. 테스트 확인 중에는 `environment = test`, 실제 배포 통계에서는 `environment = production` 필터를 추가합니다.
7. 기간은 최근 7일, 표시 간격은 일별로 선택합니다. 한국 날짜 기준으로 보려면 프로젝트 보고 시간대를 `Asia/Seoul`로 맞춥니다.
8. ‘일별 활성 설치 수’라는 이름으로 저장하고 대시보드에 추가합니다.

예: 오늘 같은 PC에서 창 3개를 열고 할 일을 20개 추가해도 일별 고유 이용자는 1입니다. 다른 PC에서도 사용하면 2입니다. 주간·월간 이용자는 일별 수치를 더하지 말고, 해당 기간의 고유 이용자로 집계하세요.

추가로 `todo_created`의 `count` 속성을 합산하면 만든 할 일 개수를 볼 수 있습니다. 여러 할 일을 한 번에 추가하는 기능은 이벤트 1건에 `count=추가한 개수`로 기록하므로 이벤트 총건수와 항목 개수는 다릅니다. 익명 이벤트 방식이므로 Persons 목록 개수를 이용자 지표로 사용하지 마세요.

이벤트가 안 보이면 순서대로 확인하세요: 토큰·US/EU 주소·개발 허용 값 → 설정 변경 후 앱 재빌드 여부 → PostHog에서 올바른 프로젝트·기간·환경 필터를 보고 있는지 → 앱을 실제로 조작했는지 → 네트워크 연결 여부.

## 대시보드 권장 구성

모든 차트에서 `environment = production`을 필터링합니다. 이용자 수는 **Unique users(distinct_id)**를 선택해야 합니다. 이벤트 총합은 이용자 수가 아닙니다.

| 차트 | 이벤트 / 집계 | 해석 |
|---|---|---|
| 일·주·월 활성 설치 수 | `active_minute` / Unique users / 일·주·월 | 실제 입력이 관측된 설치본 수 |
| 처음 관측된 설치 수 | `installation_first_seen` / Unique users | 설치일이 아닌 첫 통계 관측 시점 |
| 7일·30일 재방문 | 시작 `installation_first_seen`, 재방문 `active_minute` / Retention | 관측된 설치본의 재사용 |
| 도구·기능별 활성 설치 수 (5.6.3+) | `tool_active_minute` / Unique users / `window_kind` | 같은 분에 여러 도구를 써도 각 도구에 반영. 선생님·표시 창은 본 도구로 통합 |
| 도구별 활동이 관측된 분 (5.6.3+) | `tool_active_minute` / Total count / `window_kind` | 조작이 발생한 분의 수. 연속 체류 시간이나 타이머 실행 시간 아님 |
| 이전 방식의 창 이용 | `window_used` / Unique users / `window_kind` | 세션별 첫 사용만 기록. 자정을 넘는 긴 세션의 일별 도구 집계에는 부적합 |
| 세션 수 | `session_started` / Total count | 프로세스 시작 후 첫 사용 또는 30분 비활동 후 사용 |
| 활동이 관측된 분 | `active_minute` / Total count | 조작이 발생한 분의 근사치. 연속 체류 시간 아님 |
| 버전 사용 분포 | `active_minute` / Unique users / `app_version`로 분류 | 기간 중 여러 버전을 쓴 설치본은 각 버전에 포함 |
| 기능 사용량 | 아래 기능 이벤트 / Total count 또는 `count` 합계 | 이벤트 횟수와 항목 개수를 구분 |
| 오류 영향 설치 수 | `app_error` / Unique users / `error_code`로 분류 | 오류 원문·경로 없이 영향 범위 관측 |
| 초기 사용 전환 | `installation_first_seen` → `window_used` → `todo_created` / Funnel | 참여 후 기능 사용 전환 |

`app_active`는 **UTC 날짜당 한 번** 보조 이벤트입니다. 한국 시간 등 임의 시간대의 DAU 차트에는 `active_minute`를 사용하세요. 앱을 켜 두기만 하면 실제 활동으로 잡지 않습니다. 포인터 클릭·키보드 입력·입력 변경·스크롤을 관측하되 키 값과 대상 요소는 읽거나 보내지 않습니다. 같은 분의 15초 내 연속 입력은 합치지만 새 분의 첫 입력은 즉시 반영합니다. 읽기만 하는 시간은 활동으로 측정되지 않습니다.

## 이벤트 사전

공통 속성: 무작위 `distinct_id`, `app_version`, `os`, `arch`, `environment`, `schema_version`, 발생 `timestamp`, 재전송 중복 제거용 `uuid`. 실제 사용 이후 이벤트에는 세션 ID가 포함됩니다. 창 이름의 일련번호 대신 `window_kind`만 보냅니다.

| 이벤트 | 발생 기준 / 추가 속성 |
|---|---|
| `installation_first_seen` | 설치 ID 최초 생성 |
| `app_version_seen` | 해당 설치본에서 현재 버전을 처음 관측 |
| `app_started` | 앱 프로세스 시작. 창 개수와 무관 |
| `session_started` | 첫 실제 사용 또는 30분 비활동 이후 사용 |
| `app_active` | UTC 날짜별 실제 사용 1회 |
| `active_minute` | 앱 전체에서 UTC 분별 실제 사용 1회. 재시작해도 같은 분은 중복 생성하지 않음 |
| `window_used` | 세션별 창 종류를 처음 사용 |
| `tool_active_minute` | 5.6.3부터 설치·도구·UTC 분마다 실제 입력 1회. 재시작·동일 도구 다중 창 중복 제거. 한국 자정 전후에도 각 날짜 관측 가능 |
| `dice_rolled` | 새 굴리기를 받아 무작위 값을 만든 시점 / `count` = 주사위 수(1~3). 눈·합계·결과는 미수집 |
| `group_picker_drawn` | 모둠원 뽑기 무작위 분할이 확정된 시점 / `count` = 모둠 수(2~12). 학생명·구성·모둠명은 미수집 |
| `timer_started` | 새 실행 또는 다시 시작. 일시정지 후 재개는 제외 |
| `timer_resumed`, `timer_paused` | 실제 재개·일시정지 상태 전이. 중복 클릭 제외 |
| `timer_completed` | 실행 중 → 완료 전이. 자동 완료 자체는 활동 집계 안 함. 스톱워치는 완료 없음 |
| `vote_created` | 새 투표 저장 확인 이후. 결선도 새 투표로 집계 |
| `vote_counting_started` | 개표 상태 저장 확인 이후 |
| `vote_completed` | 완료된 투표의 기록함 저장 확인 이후. 복구 저장에도 작업 ID로 중복 제거. 단순 결과 재열기 제외 |
| `todo_created` | 단일·여러 할 일 추가 / `count` |
| `todo_completed` | 단일 할 일 완료 / `count` |
| `todo_restored` | 단일 완료 항목 복원 / `count` |
| `todo_deleted` | 활성 할 일 단일 삭제 / `count` |
| `todos_archived` | 선택 항목 일괄 완료 / `count` |
| `todos_imported` | TXT 가져오기로 적용한 활성·완료 항목 / `count` |
| `note_edited` | 메모 편집, 창별 최대 1분에 1회 |
| `note_archived` | Tiny Note 아카이브 저장 성공 |
| `dday_created` | D-Day 생성 확정 / `source` (`todo` · `control`) |
| `dday_completed` | D-Day 완료 처리(보관 이동) / `count` |
| `dday_restored` | 완료 아카이브에서 D-Day 복원 / `count` |
| `dday_deleted` | D-Day 영구 삭제 또는 고정 해제 / `count` |
| `dday_skin_changed` | D-Day 데스크톱 위젯 스킨 변경 / 허용된 `skin` (`w1` · `w4`) |
| `meal_navigated` | 급식 이전/다음 날짜 탐색 |
| `meal_copied` | 급식 메뉴 클립보드 복사 성공 |
| `settings_applied` | 설정 적용 요청 전달 |
| `theme_changed` | 설정 적용 때 기존과 다른 내장 테마 선택 / 허용된 `theme` |
| `update_download_opened` | 업데이트 다운로드 URL 열기 성공(직접 내려받기). 설치 완료 지표 아님 |
| `update_install_started` | [지금 업데이트]로 앱 안 설치 시작. 설치 완료는 다음 실행의 `app_version_seen`으로 봄 |
| `update_install_failed` | 앱 안 설치가 멈춤 / 허용된 `error_code`(`not_prepared`·`version_mismatch`·`check_failed`·`download_failed`·`bad_signature`·`editor_busy`·`save_failed`·`prepare_timeout`·`launch_failed`·`unknown`). 사용자 취소는 보내지 않음 |
| `app_error` | 정해진 오류 코드만, 코드별 창별 1분 제한 |

할 일 이벤트는 앱 상태에 반영한 동작 기준이며 디스크 저장 성공을 보증하지 않습니다. 저장 실패는 별도 `storage_write` 오류로 관측합니다. 전체 클릭/전체 기능의 자동 수집이 아니므로 위 목록에 없는 동작은 집계되지 않습니다.

오류 코드: `frontend_error`, `unhandled_rejection`, `storage_write`, `meal_load`, `meal_copy`, `archive_write`. 네이티브 프로세스 충돌 보고 시스템은 아닙니다.

### 5.6.3 도구 분류와 중복 방지

`schema_version=2`부터 아래 고정 분류를 보냅니다. 사용자 제목·창 일련번호는 보내지 않습니다.

| `window_kind` | 도구 |
|---|---|
| `timer_digital`, `timer_analog`, `timer_hourglass`, `timer_stopwatch` | 디지털·아날로그·모래시계·스톱워치 |
| `vote` | 투표판 + 선생님 창 |
| `dice`, `clock`, `focus_bell` | 주사위·시계·집중벨 |
| `picker`, `picker_group`, `tournament` | 간단 뽑기(한 명)·모둠원 뽑기·토너먼트 |
| `noticeboard`, `roster` | 알림장·학급 명단 |
| `scoreboard` | 개인·모둠·커스텀 점수판 |
| `thermometer` | 온도계 + 표시 창 |
| `dday` | D-Day 데스크톱 위젯 + 컨트롤 타워 |
| `seating` | 자리 배치 + 선생님·표시 창 |
| `toolkit` | 도구 모음 자체 |

기존 메모·급식·설정 등의 분류도 유지합니다. 알 수 없는 보조 창은 `other`이며 창 이름 원문은 수집하지 않습니다.
행동 이벤트의 `operation`은 무작위 작업 ID이며 Rust에서 형식·창 종류를 검증한 뒤 **로컬 중복 방지에만** 씁니다.
최근 최대 1,000개 작업 키(7일)를 보관합니다. 이 범위를 벗어난 재시도까지 영구적인 정확히 한 번 전송을 보증하지는 않습니다.
실제 전송 재시도는 기존 UUID를 유지합니다. 도구별 분 중복 제거 값도 디스크에 저장합니다.

`active_minute`의 `window_kind`만 분류해 도구 사용량을 만들지 마세요. 앱 전체 분 중복 제거 때문에 두 번째로 사용한 도구가 빠집니다.
전체 설치 수와 도구별 설치 수는 다릅니다. 한 PC에서 여러 도구를 쓰므로 도구별 설치 수의 합은 전체 설치 수보다 클 수 있습니다.
통계가 없던 기간 및 이미 `other`로 합쳐진 과거 기록은 세부 도구로 복원할 수 없습니다.

운영 대시보드의 도구별 차트를 새 방식으로 바꾸었고, [기능 사용 현황](https://us.posthog.com/project/615314/dashboard/2109077)에
활동 분·주사위·타이머·투표 동작 차트를 추가했습니다. 이전 `window_used` 차트도 이곳에 남겨 비교할 수 있습니다.

## 전송과 데이터 범위

### 개발·배포 회귀 검사

`npm run release`는 다음 검사를 자동 실행하며 실패하면 설치 파일 준비를 중단합니다.

1. 환경변수와 `.env`의 공개 토큰·수집 주소 검사. Rust `build.rs`에서도 release 설정을 별도로 검사합니다.
2. 현재 버전 일치, 활동 경계, 타이머 상태 전이, 네이티브 도구 목록 전체 분류, 중복·콘텐츠 제한 테스트.
3. 빌드된 네이티브 파일의 토큰·수집 주소·`tool_active_minute`, 프런트 JS 번들의 주사위·타이머·투표 호출 확인.
4. 원래 업데이터 공개 키로 서명 검증, 서명된 설치 파일 해시와 설정 해시를 묶은 확인 기록 검증.

Rust 최적화는 `match`의 이벤트 문자열을 여러 정수 비교로 바꿀 수 있습니다. 이 때문에 네이티브 파일에
모든 이벤트 이름이 문자열로 들어 있어야 한다고 검사하면 정상 빌드도 거부합니다. 고정 생성 이벤트와 프런트 호출 번들을 나누어 검사합니다.

실제 전송 검수는 프로젝트 폴더에서 다음 명령으로 실행할 수 있습니다. **운영 활성 설치 수에 넣지 않는 `environment=test` 이벤트**를 보냅니다.
자동 테스트에는 포함되지 않으며, 원래 앱의 저장 파일을 읽거나 수정하지 않습니다.

```powershell
cargo test --manifest-path src-tauri/Cargo.toml --lib analytics::tests::live_posthog_delivery_smoke -- --ignored --nocapture
```

표시되는 임의 설치 ID로 PostHog 원본 이벤트를 확인해야 검수가 끝납니다. HTTP 응답 성공만으로 실제 수신을 단정하지 않습니다.
새 버전을 게시한 후에는 실제 5.6.3 설치본의 `environment=production` 수신을 따로 확인합니다.

### 대기열과 수집 범위

- 모든 창이 Rust의 단일 설치 ID·세션·대기열을 공유합니다. 자동 실행만으로 활성 이용자/세션을 만들지 않습니다.
- 이벤트와 원래 시각·UUID를 디스크에 보관하고 15초 간격으로 최대 50건씩 HTTPS로 보냅니다. 실패하면 최대 15분까지 지수 백오프하며 동일 UUID로 재전송합니다. 앱 종료를 막지 않고 다음 실행 때 이어 보냅니다.
- 대기열은 최대 1,000건, 최대 7일입니다. 초과·만료 데이터는 버리므로 장기 오프라인 통계는 완전하지 않습니다.
- PostHog의 공식 batch API를 사용합니다. 브라우저 SDK의 자동 수집/세션 녹화는 사용하지 않습니다. 프로필 생성과 GeoIP enrichment를 비활성화하고 IP 속성은 `0.0.0.0`으로 지정합니다. 네트워크 수신 서버에는 연결 IP가 보일 수 있으므로 완전한 익명성을 주장하지 않습니다.
- Rust에서 이벤트 이름·속성 값을 허용 목록으로 검증합니다. 메모·할 일 원문, 제목, 학교명/코드, 알레르기 선택, 파일 경로, 오류 원문, 키보드 입력 내용은 보내지 않습니다.
- 앱 데이터 삭제·다른 PC 이용은 새로운 설치본입니다. 통계 기능이 없는 구버전·장기 오프라인 이용자는 누락될 수 있습니다. 사람 수/실제 설치 총수를 정확히 식별하는 구조가 아닙니다.
- 토큰은 수집용 공개 값입니다. 배포 클라이언트 기반 통계는 조작 방지나 과금 근거가 될 수 없습니다.

## 연결 후 실제 확인

1. 별도 테스트 프로젝트와 `POSTHOG_DEV_ENABLED=1`로 개발 빌드를 실행합니다.
2. 실행 후 15초 이상 기다려 PostHog Live events에서 `installation_first_seen`과 `app_started`를 확인합니다.
3. Tidy Task·Tiny Note·급식 창을 각각 조작하고 같은 `distinct_id`, 세션과 다른 `window_kind`를 확인합니다.
4. 할 일 추가/완료·메모 편집·급식 복사 후 이벤트와 속성을 확인합니다. 본문이나 학교 정보가 없어야 합니다.
5. 오프라인에서 작업 후 재연결하여 원래 발생 시각으로 전송되는지 확인합니다.
6. 토큰이 없거나 허용되지 않은 호스트일 때 이벤트가 생기지 않는지 확인합니다.
7. 배포 프로젝트 토큰과 `POSTHOG_DEV_ENABLED=0`으로 재빌드합니다. 대시보드에 `environment=production` 필터를 설정합니다.

실제 PostHog 프로젝트 연결 후에는 위 순서로 서버 수신과 그래프를 확인해야 합니다. 로컬 테스트와 빌드 성공만으로 실제 프로젝트의 토큰·수신·대시보드 설정까지 검증되는 것은 아닙니다.

## 2026-09-18 점검 결과

후속 연결 확인: 사용자가 제공한 정확한 Project token을 적용한 개발 앱에서 실제 `installation_first_seen`, `app_started`, `active_minute`, `todo_created` 등이 PostHog Activity에 표시되는 것을 캡처로 확인했습니다. 최초 테스트에서는 토큰 전사 오류가 있었으며 이를 수정했습니다. HTTP 성공 응답이나 대기열 0건만으로 프로젝트에서의 수신 완료를 단정하지 않고, Activity에서 해당 이벤트가 보이는 것으로 최종 확인합니다.

배포 준비: 로컬 `.env`의 개발 전송 옵션은 `POSTHOG_DEV_ENABLED=0`으로 복구합니다. release 설치 파일은 자동으로 `environment=production`을 붙여 전송합니다. 현재 개발 이벤트만 있는 프로젝트에서 운영 필터를 적용하면 배포본 수신 전까지 그래프가 비는 것이 정상입니다.

- 수정: 분 경계의 첫 입력 누락 방지, 재시작 시 같은 분 활동 중복 방지, 개발·운영 저장 파일 분리, 프로젝트 변경 시 이전 대기열 전송 차단.
- 통계 엔진 Rust 테스트 12개 통과. 로컬 HTTP 서버에 실제 batch 요청을 보내 형식과 ID·시각·속성을 검증한 테스트 포함.
- JavaScript 테스트 147개와 프런트 빌드 통과. 통계 JavaScript 파일 별도 타입 검사 통과.
- 전체 정적 검사: 기존 `output/analytics-check-before.txt`와 동일하게 오류 873개·경고 14개. 이번 변경으로 오류·경고 수가 늘지는 않았지만, 전체 프로젝트가 정적 검사까지 통과한 상태는 아님.
- 점검 환경에는 `src-tauri/.env`와 PostHog 환경변수 설정이 없어 실제 PostHog 프로젝트 수신은 확인하지 않음. 설치 파일 재빌드·배포는 수행하지 않음.

공식 참고: [Capture API](https://posthog.com/docs/api/capture) · [Trends](https://posthog.com/docs/product-analytics/trends/overview) · [익명 이벤트](https://posthog.com/docs/data/anonymous-vs-identified-events) · [Retention](https://posthog.com/docs/product-analytics/retention)

## 공식 홈페이지 방문 통계 (2026-12-21 시행)

- 코드: `landing/src/boot/site-stats.js`(홈 `src/main.js`·하위 페이지 `src/subpage.js`에서 실행). 시험: `landing/tests/site-stats.test.mjs`.
- 이벤트: `site_pageview`(`path`·`referrer_host`·`utm_source`·`utm_medium`·`utm_campaign`·`device`), `site_download_click`(`path`·`target`(`win-exe`·`releases`·`win-store`)·`placement`·`release`·`device`). 슉쇽 홈페이지와 같은 계약이며, 집계는 Calentask `Tidy task 통계 → 홈페이지 유입`.
- 전송: 앱과 같은 운영 프로젝트(615314)의 `https://us.i.posthog.com/batch/`에 공개 Project token으로 `sendBeacon`(text/plain). `environment=production`, `$ip=0.0.0.0`, `$geoip_disable`, `$process_person_profile=false`.
- 식별: 쿠키·localStorage 없음. 탭마다 새로 만드는 `sessionStorage` 임시 ID(`site-` + 20자)가 `distinct_id`. 로봇·자동화 브라우저·DNT·GPC는 보내지 않는다. 공식 주소(`djqanrudgns12.github.io`) 밖(로컬 미리보기 등)에서도 보내지 않는다.
- 토큰: GitHub 저장소 변수 `TIDY_POSTHOG_PROJECT_TOKEN`(Actions → Variables, 앱 `.env`의 `POSTHOG_PROJECT_TOKEN`과 같은 공개 값)을 `pages-deploy.yml`이 `VITE_TIDY_SITE_STATS_TOKEN`으로 넘긴다. 변수가 없으면 통계 없이 정상 배포된다. 개인 API 키는 넣지 않는다.
- 시행일 잠금: `COLLECT_FROM`(2026-12-21 0시 KST) 전에는 보내지 않는다. 처리방침 시행일과 같아야 하며 `site-stats.test.mjs`가 확인한다. 수집 항목을 바꾸면 처리방침 제2·16조와 시행일을 함께 고친다(제17조 ②: 7일 전 고지).
- 실제 수신 확인: 시행 후 홈페이지를 한 번 열고 PostHog Activity에서 `site_pageview`의 `distinct_id`가 `site-…`, `$ip`가 `0.0.0.0`, `environment=production`인지 본다.
