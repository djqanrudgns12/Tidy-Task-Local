# Tidy Task 공식 랜딩페이지 PRD & 고도화 구현 계획서 (v2.1 · 최종 확정판)

> **v3 개정(2026-12-14):** 디자인 시스템·섹션 구조·모션 정책·글꼴 체계는 [`PRD-landing-page-v3.md`](PRD-landing-page-v3.md)가 대체합니다. 진실 계약·릴리스 리졸버·CI·체험판 안전 계약은 이 문서를 그대로 따릅니다.

- **문서 상태:** v2.1 (사용자 확정 결정 반영 · 기술 아키텍처 검수 반영 · 다중 폰트 디자인 시스템 & 신규 1:30 영상/BGM 사양 통합 완료)
- **작성일:** 2026-12-13
- **기준 코드 / 릴리스:** 저장소 `package.json` `6.1.1` · GitHub Releases 실측 최신 `v6.1.1` *(런타임·CI에서 `/releases/latest` 동적 바인딩, 버전 하드코딩 금지)*
- **배포 대상:** GitHub Pages 기본 주소 `https://djqanrudgns12.github.io/Tidy-Task-Local/` *(향후 커스텀 도메인 무중단 전환 호환)*
- **공식 지원 이메일:** `dhrcjswh29@gmail.com`
- **레퍼런스 기준:** `shookshok.link` · `clanner.kr` · Pinterest 인터랙티브 제품 쇼케이스를 **기준선으로 삼되, 시각 완성도·아기자기한 타이포 감성·모션 공학·인터랙션 밀도·실촬영 구도·신규 영상 퀄리티에서 한 차원 상회**하는 것을 목표로 한다.

---

## 0. 확정된 핵심 의사결정 요약

| # | 항목 | 확정 결정 | 비고 |
|---|---|---|---|
| 1 | **공식 지원 이메일** | `dhrcjswh29@gmail.com` | 푸터(원클릭 복사)·FAQ·`/privacy/`(한/영) 전체 반영 |
| 2 | **출시 도메인** | GitHub Pages 기본 URL (`https://djqanrudgns12.github.io/Tidy-Task-Local/`) | `SITE_URL`·`BASE_PATH` 단일 변수화, 추후 커스텀 도메인 연결 시 자동 리디렉트 대응 |
| 3 | **공식 소개 영상** | **신규 1분 30초 플래그십 고도화 영상 신규 제작** (기존 YouTube `O_snQZp20_k`와 별개) | 기존 YouTube 본편은 보조 탭/링크로 병행 보존; 신규 영상은 활동성 BGM·다중 폰트 키네틱·매크로 실촬영으로 전면 고도화 |
| 4 | **BGM · 효과음 원천** | 공용 음원 라이브러리에서 실측 선정한 활동성 BGM(115~127 BPM) + 자체 제작 합성 효과음 26종 | BGM 원본은 Git 미커밋(영상 렌더 전용), 자체 제작 효과음은 영상 Foley 및 랜딩 체험판 옵션 음향 공용 |
| 5 | **다중 폰트 디자인** | 공용 웹폰트 풀(59종 `.woff2`) + 앱 내장 글꼴 기반 **6-Voice 아기자기·프리미엄 타이포 시스템** | 키노트 골격의 전문성과 교실 문구의 아기자기함을 공존(P0 라이선스 감사 + 서브셋/슬라이싱 엄수) |
| 6 | **성과 측정 & 릴리스 파일** | 랜딩 추적 스크립트·쿠키 **0건 유지** / 기존 단일 `.exe`(`Tidy.Task_<ver>_x64-setup.exe`) 유지 | 청정 무추적 랜딩, CI 스냅샷 + `/releases/latest`로 원클릭 직결 다운로드 |

---

## 1. 제품 비전, 타깃 및 진실 계약 (Truth Contract)

### 1.1. 핵심 목표
**Tidy Task**는 바탕화면 멀티 윈도우 메모·할 일·D-Day·아카이브·15종 테마·72종 글꼴과 **교실 수업 도구 13종(Tidy 툴킷)**, **나이스(NEIS) 급식창**을 하나로 통합한 Windows 데스크톱 워크스페이스다. 본 프로젝트는 단순 소개 페이지가 아니라 **설치 전에 제품의 완성도·아기자기한 감성·화려한 교실 활용 손맛을 직접 증명하는 플래그십 풀-인터랙티브 랜딩페이지**를 구축한다.

1. **5초 임팩트 & 압도적 전문성:** 첫 화면(`p = 0`)에서 헤드라인·원클릭 다운로드·실촬영 멀티 워크스페이스·글꼴 스플릿 플랩 연출이 즉각 완성 상태로 펼쳐진다.
2. **전 구간(Act 00 ~ Act 08) 스크롤 코레오그래피 & 풀-인터랙티브:** 내리는 모든 섹션이 3계층 모션 엔진(CSS 스크롤 연동 → GSAP 지연 스크럽 → Svelte 5 체험판 아일랜드)으로 매끄럽게 애니메이션되며, 각 구간에서 사용자가 직접 조작할 수 있다.
3. **아기자기함과 플래그십 세련미의 공존:** 공용 웹폰트 풀의 개성 있는 한글 서체들을 6개 역할(Voice)로 정교하게 배치해, 차갑고 딱딱한 유틸리티가 아닌 **"선생님 마음이 설레는 전문 교실 워크스페이스"** 미학을 완성한다.
4. **Apple 키노트급 4K 실촬영 구도 & 신규 1:30 플래그십 영상:** 단순 창 캡처를 버리고 절정 순간(Action-Peak) 멀티 창 구도 12컷과, 활동성 넘치는 BGM·마디 박자 컷·명도 반전을 담은 신규 1분 30초 영상을 제작한다.
5. **원클릭 최신본 다운로드 & 공식 소통 완결:** GitHub Releases `/releases/latest` 단일 기준으로 항상 최신 설치본(`.exe`)을 즉시 내려받게 하며, 제작자(초등교사 찰떡쌤)의 공식 YouTube · Instagram · Threads 채널과 지원 이메일(`dhrcjswh29@gmail.com`), 투명한 출처·개인정보 안내를 완비한다.

### 1.2. 진실 계약 (Truth Contract — 코드 단일 원천 강제)
공개 문구·체험판 동작·구조화 데이터(JSON-LD)는 실제 앱 코드와 100% 일치해야 한다. 핵심 수치(`13`, `15`, `72`, `43`, `21` 등)는 빌드 시 `src/lib/toolkit/registry.js`, `src/lib/themes.js`, `src/lib/fonts/fontCatalog.js`에서 **자동 추출해 HTML·JSON-LD에 주입**하고 불일치 시 테스트가 실패하도록 고정한다.

| 항목 | 엄격한 사실 기준 (실제 코드 근거) | 금지 표기 / 주의 사항 |
|---|---|---|
| **지원 OS** | Windows 10 · 11 (64-bit, NSIS `.exe`) 전용 | macOS·모바일 실행 지원 암시 금지 → 비-Windows 기기에는 "Windows PC에서 설치 · 이 링크를 PC로 보내기" 안내 |
| **가격·라이선스** | 회원가입·광고 없는 **무료 프로그램** | 저장소에 별도 `LICENSE`가 없으므로 **"오픈소스", "MIT" 표기 금지** |
| **마감일 5단계 뱃지** | `todoBadgeMetrics.js`: **지연 보라(`#9333ea`) · 오늘 빨강(`#ef4444`) · 3일 이내 주황(`#ea580c`) · 7일 이내 초록(`#059669`) · 그 뒤 파랑(`#3b82f6`)**, 날짜 선택 시 단계 자동 결정 | 색상 임의 변조·수동 단계 선택 연출 금지 |
| **D-Day 위젯 스킨** | `DdayWidgetSettingsPanel.svelte`: **`w1` 플립 캘린더 · `w4` 폴라로이드**, 파스텔 스티커 21종 | 비공식 스킨명 임의 표기 금지 |
| **뽑기 2종 공식 명칭** | ① **한 명 뽑기**(클래식 · 인형 뽑기 · 풍선 다트) / ② **모둠원 뽑기**(모둠 열차 · **북극 분열** · 엘리베이터) | 한 명 뽑기 연출(인형 뽑기)을 모둠원 뽑기와 혼동 금지, 앱 공식 명칭 **"북극 분열"** 사용 |
| **툴킷 테마 6종** | `src/lib/toolkit/themes.js`: **세이지 그린 · 오션 블루 · 라벤더 · 로즈 · 앰버 · 슬레이트** | 축약명만 표기 금지 |
| **글꼴 72종** | `fontCatalog.js`: 6묶음(포인트·고딕·명조·손글씨·학교·기본) · 43패밀리 · `.woff2` 62종 + Windows 시스템 10종, 굵기/시리즈 캡슐(`L·M·R·SB·B·EB·Bk`, 연도 `19~25`, 단어 캡슐) | 시스템 글꼴 10종은 웹 배포 불가 → "72종 전부 브라우저 실시간 타이핑" 오표기 금지, 라이선스 게이트 통과분만 웹폰트 적용 |
| **알림장 화이트보드** | `NoticeboardApp.svelte`: **±10% 버튼, 50~300% 범위, 화이트보드 기본 200%** | 임의 범위(100~180% 등) 금지 |
| **학급 투표** | 숫자키 `1`~`9`(`0` 기권은 설정으로 켜고 끔), **실제 앱은 키보드 전용**(마우스/스마트폰 원격 투표 아님) | 체험판 가상 키패드에는 **"체험판 전용, 실제 앱은 학생 비밀 보호를 위해 키보드 숫자키만 사용"** 캡션 필수 |
| **자리 배치 공개** | 공개 효과 4종(효과 없음·가림막·순차적 공개·1개씩 클릭), **3·2·1 카운트다운은 별도 토글** | 3·2·1을 공개 효과 중 하나로 혼동 금지 |
| **익명 사용 통계** | `analytics.rs` & `privacy-policy.md`: 설치별 무작위 ID·앱 버전·**OS·CPU 구조·시각·세션 ID·창 종류**·기능 사용 횟수·사전 정의 오류 코드 전송. 메모·할 일 본문·학생 이름·투표 내용/결과·학교명·파일 경로·화면 녹화는 **0건 전송** | "외부 유출 0건" 대신 **"메모·학생 이름 전송 0건"** 표기. 앱 내 통계 끄기 스위치 존재 오표기 금지 |
| **자동 업데이트 / 설치** | v5.5.3+ 앱 내 `latest.json`+Minisign 서명 검증·전 창 저장 확인·직전 사본 백업 | "SmartScreen 경고 없이 자동 설치" 및 "관리자 권한 없이 설치"는 Windows 실기 검증 전까지 단정 문구 금지 |

---

## 2. 레퍼런스 초월 디자인 시스템, 5대 시그니처 킥 & 다중 폰트 아기자기 미학

### 2.1. 레퍼런스(`shookshok.link` · `clanner.kr` · Pinterest) 초월 방향
- **`shookshok.link` 초월:** 올-다크 유틸리티를 넘어 **Warm Alabaster Paper(`#fbf8f1`) ↔ Deep Studio Slate(`#090c12`)** 교차 건축 리듬을 구현하고, 단일 rAF를 **3계층 하이브리드 모션 아키텍처(CSS Scroll-Driven + GSAP 지연 스크럽 + Svelte 5 아일랜드)**로 진화시킨다.
- **`clanner.kr` 초월:** 정적 스크린샷 스토리 트랙을 넘어 **4K 실촬영 화면이 그대로 살아 있는 인터랙티브 앱으로 깨어나는(Shot→Live)** 연출과 앱 동일 스프링 물리(`scores/motion.js`)를 결합한다.
- **Pinterest 큐레이션 반영:** Exploded Multi-Window Layering, Living Modular Bento, Soft Tactile Stationery(1.5px 정밀 림·종이/모눈 질감·말랑 캡슐·폴더 탭), Oversized Editorial Typography + Generous Cream Space를 **Anti-AI-Slop 절제 원칙**(네온 테두리 남발·순검정 대면적·`feTurbulence` 실시간 필터 금지, 화면당 주 CTA 1곳 집중) 안에서 정제한다.

### 2.2. 레퍼런스보다 "확실히 한 수 위"로 만드는 5대 시그니처 킥
1. **실제 글꼴 스플릿 플랩 히어로 (Font Split-Flap Typography):** `p=0` 완성 LCP 위에서 헤드라인 핵심 1어절(예: `"메모"`)이 공용·내장 한글 글꼴 20여 종(단어 전용 ≈2KB 서브셋, LCP 후 유휴 로드)으로 촤르르 순환 전환되어 접속 3초 만에 개성과 기술력을 각인한다.
2. **스크린샷이 살아나는 전환 (Shot → Live Pixel-Matched Morph):** Act 02·03에서 4K 실촬영 앱 창과 Svelte 5 아일랜드를 픽셀 정렬해 겹쳐 두고, 활성/포인터 진입 시 120ms 크로스페이드로 사진이 진짜 앱으로 변신한다(앱 하네스 대비 Playwright 픽셀 비교 테스트로 보증).
3. **View Transitions API 모핑:** Act 03 테마 스와치 클릭 원점에서 원형 파동(`clip-path: circle`)으로 프리뷰 창이 물드는 macOS급 전환 + Act 06 갤러리 썸네일→라이트박스 공유 요소 확장(미지원 브라우저는 즉시 전환).
4. **실제 앱 물리 & 자체 제작 효과음 공유:** `src/lib/scores/motion.js`의 해석해 감쇠 스프링(`springAt`·`springLinear` CSS `linear()`·`DURATION`·`staggerDelay`)과 자체 제작 합성 효과음(`ui-tap`, `bubble-pop`, `enter-chime`, `emote-cheer` 등 — 사용자 `[소리 켜기]` 클릭 시에만 재생)을 공유한다.
5. **보이지 않는 품질 엔진:** 초기 2초 스크롤 p95 > 24ms 감지 시 블러·보조 패럴랙스를 자동 하향하는 **성능 거버너** + `?motion-debug` HUD + Playwright CPU `6×` 감속 **LoAF(50ms 초과 ≤ 2%)** 자동 게이트.

### 2.3. 공용 폰트 풀(59종 `.woff2`) 기반 "아기자기 · 프리미엄" 6-Voice 타이포 오케스트레이션

> **핵심 미학 — "칼각 키노트 골격 × 아기자기 교실 문구 포인트":**
> 헤더·대제목·본문·그리드 골격은 `Paperlogy` + `Freesentation`의 **플래그십 제품 페이지 규격**으로 전문성과 위엄을 세우고, 그 위 곳곳의 **포스트잇 메모, 칠판 손글씨 주석, D-Day 폴라로이드 스티커, 온도계 보상 도장, 모둠 뽑기·투표 무대 간판, 히어로 스플릿 플랩**에 공용 폰트 풀의 개성 넘치는 한글 서체들을 **섹션당 골격 2종 + 장식 포인트 1종 이내**로 절제해 얹어 "화려하고 전문적이면서도 미소가 지어지는 디자인적 우월함"을 완성한다.

| Voice | 역할 · 정서 | 공용 풀 선정 서체 (`.woff2`) | 랜딩페이지 구체적 배치 지점 | 로딩 전략 |
|---|---|---|---|---|
| **V1. 키노트 디스플레이** | 압도적 전문성 · 권위 | `Paperlogy-7Bold` (166KB) · `8ExtraBold` (160KB) · `6SemiBold` (166KB) | 전 섹션 `h1`·`h2`, 4대 수치, 상단 브랜드 워드마크 | 최종 HTML 글자 **페이지 서브셋** (`preload`, `size-adjust: 97.2%`) |
| **V2. 정갈한 UI 본문** | 쾌적한 가독성 · 단정함 | `Freesentation-4Regular` · `5Medium` · `6SemiBold` · `7Bold` | 리드문, 설명 본문, 버튼, FAQ, 가이드, 개인정보 | CI **`unicode-range` 약 100조각 슬라이싱** (`size-adjust: 105.15%`) |
| **V3. 아기자기 교실 포인트** | 생동감 · 친근함 · 놀이 | `SchoolSafeNadeuriB` (182KB) · `BMJUA` (224KB) · `MaplestoryB` (268KB) · `CookieRun_Bold` (293KB) · `Jalnan2` | Act 01 교시 스티커 뱃지 · Act 02 휴지통 친구 말풍선 · Act 04 온도계 도장/집중벨 스티커 · Act 05 모둠 열차·북극 분열·엘리베이터·인형 뽑기 무대 간판 | 사용 문구 전용 **초경량 페이지/견본 서브셋**(각 3~15KB), 섹션 진입 전 지연 로드 |
| **V4. 선생님 손글씨 · 분필** | 아날로그 문구 온기 · 인간미 | `HakgyoansimBunpilR` (330KB) · `HakgyoansimMonggeulR` (189KB) · `KCCDodamdodam` (331KB) · `HakgyoansimGgooreogiR` (261KB) · `Cafe24Dongdong` / `Cafe24Ssukssuk` | Act 01 여백 손글씨 주석(*"↑ 클릭 한 번이면 전자칠판 꽉!"*) · Act 02 Tiny Note 포스트잇 손글씨 예시 · Act 04 알림장 화이트보드 예시 · Act 08 제작자 찰떡쌤 손글씨 서명(*"선생님의 하루에 작은 여유를."*) | 주석·예시 문장 전용 **견본 서브셋**(각 3~12KB) + 미세 회전(`-1.5deg~1.5deg`) 스티커 스타일 |
| **V5. 에디토리얼 명조** | 신뢰 · 완급 · 잡지 품격 | `RIDIBatang` (444KB) · `BookkMyungjo_Bold` | Act 07 로컬 신뢰 선언 인용문 · 가이드 페이지 서문 포인트 | 인용 문구 전용 페이지 서브셋 |
| **V6. 수치 · 전광판 · 키캡** | 정밀함 · 기술감 | `IBM Plex Mono` (`tabular-nums`) · `GmarketSansTTFBold` / `Paperlogy-9Black` | 버전 배지, 타이머 전광판 숫자(`05:00`), D-Day 카운터(`D-5`), 단축키 키캡 | 숫자·영문·기호 전용 경량 서브셋 |

- **아기자기 디자인 디테일 시스템 (촌스러움 방지 규범):**
  - 손글씨 주석 옆에는 AI 클립아트 대신 **1.5px 단색 핸드드로잉 SVG 곡선 화살표·밑줄**만 절제해 사용한다.
  - 포스트잇·폴라로이드·폴더 탭에는 Tidy Task 실제 `themes.js` 파스텔 토큰 + `1px` 내측 광택 림 + 미세 접지 그림자를 적용해 "문구류 디테일 + Apple 제품 마감"을 결합한다.
  - **⛔ P0 폰트 라이선스 전수 게이트:** 공용 풀 59종 및 앱 62종 중 웹폰트 배포·서브셋 수정이 명시적으로 허용된 서체(SIL OFL·공공 무료 약관 등)만 웹폰트로 배포하고, 미허용 서체와 Windows 시스템 글꼴 10종은 정밀 사전 렌더 견본 이미지로 대체한다.

### 2.4. 컬러 & 질감 토큰 (명시적 6자리 Hex, `light-dark()` 금지)
- **Dark Studio:** 바탕 `#090c12` / 표면 `#111622` / 경계 `rgba(255,255,255,0.09)` / 텍스트 `#f5f5f7` · `rgba(245,245,247,0.72)`.
- **Light Paper/Alabaster:** 바탕 `#fbf8f1` / 표면 `#f3ede0` / 카드 `#ffffff` / 경계 `#e5dcc8` / 텍스트 `#18181b` · `#52525b`.
- **시그니처 시드 액센트:** 샴페인 앰버(`#d97706` 라이트 / `#fbbf24` 다크), 세이지 그린(`#059669` / `#34d399`), 페리윙클(`#4f46e5` / `#a5b4fc`).
- **질감:** 정적 `128×128px` 미세 그레인 PNG/WebP 타일(`opacity: 0.04`, `mix-blend-mode`·`feTurbulence` 금지) + 라이트 밴드 미세 모눈/도트 종이 패턴. 블러(`<=12px`) 동시 2겹 이하, 캔버스 위 블러 금지.

---

## 3. 고도화된 상단 패널(Header) & 결정론적 톤 전환

1. **초슬림 스크롤 진행 레일:** 최상단 `2px` 고정, `transform: scaleX(var(--p, 0))` (CSS `animation-timeline: scroll()` 우선, 단일 rAF 폴백).
2. **플로팅 글래스 알약 내비게이션 (`<header class="nav">`):**
   - **좌측:** Tidy Task 앱 아이콘(`28×28`, 스프링 틸트) + `Tidy Task` 워드마크 + 동적 최신 버전 알약(`v6.1.1`).
   - **중앙 (챕터 스파이):** `하루 흐름` · `메모·D-Day` · `테마·글꼴` · `툴킷 13종` · `교실 3대장` · `갤러리·영상` · `FAQ`.
   - **우측:** 공식 SNS 미니 아이콘 3종(YouTube · Instagram · Threads, `>=1200px`) + 구분선 + **원클릭 최신본 다운로드 주 CTA**(`[Windows] 무료 받기`, 비-Windows에서는 `[PC로 보내기]`).
   - **모바일 (`< 960px`):** 브랜드 + `[PC로 보내기]` + 전체 화면 글래스 드로어(챕터 점프 + 공식 SNS 3종 + 3단 모션 스위치).
3. **무깜박임 결정론적 톤·스파이 알고리즘:** `IntersectionObserver` 대신 **문서 좌표 구간표(`[{top, bottom, tone, chapter}]`) + 단일 판정선**을 사용한다. 구간표는 `ResizeObserver(document.body)` · `document.fonts.ready` · `load` 시에만 재계산하고, 헤더 톤은 `bandAt(scrollY + HEADER_MID_Y).tone`, 챕터 스파이는 `navLock ?? chapterAt(scrollY + innerHeight * 0.35)`로 판정하며 값이 바뀔 때만 `header.dataset.navTone`을 갱신한다. 앵커 클릭 시 `scrollend`(폴백 타이머)까지 `navLock`을 유지한다.

---

## 4. 전 구간 9막(Act 00 ~ Act 08) 스크롤 코레오그래피 & 풀-인터랙티브 명세

> 내리는 **모든 9개 섹션**에 고유한 스크롤 애니메이션과 직접 조작 인터랙션을 배치하며, 초기 HTML은 완성 상태(`opacity: 1`)로 출력해 FOUC·크롤러 누락을 0%로 보장한다.

### 4.1. 9막 전체 구조 매트릭스

| Act | 섹션명 | 밴드 톤 | 모션 계층 | 핵심 스크롤 애니메이션 & 폰트 포인트 | 풀-인터랙티브 체험 & 조작 |
|---|---|---|---|---|---|
| **00** | **Keynote Hero** | Dark Studio | GSAP Sticky (`240vh`, `position: sticky`) | `p=0` 즉시 완성 LCP + **글꼴 스플릿 플랩(20종 한글 서체 순환)** → 둥근 마스크 `scale`/역`scale` 4K 데스크 전개 → 4대 레이어 콜아웃 부상 | 최신 `.exe` 원클릭 다운로드, 2단계 설치 안내(`<details>`), `[▶ 신규 1:30 소개 영상]` 시네마 모달, `[✦ 바로 체험]` 점프, 히어로 데스크 라이트/다크 스위치 |
| **01** | **선생님의 하루 (6교시)** | Light Alabaster | GSAP Sticky (`220vh`) + CSS | 08:30→15:00 6교시 스토리 아코디언(`0fr→1fr` + `scaleX` 미터) + 우측 4K 실촬영 & 4~6초 무음 액션 루프 크로스페이드 + **손글씨 주석(`HakgyoansimBunpilR`) & 교시 스티커(`SchoolSafeNadeuriB`)** + 4대 수치 카운트업 | 6개 교시 칩 직접 클릭 점프/고정, 루프 클립 일시정지 버튼 |
| **02** | **Studio ① 멀티 메모·D-Day·아카이브** | Light Paper | CSS View + Svelte 5 Island | **Shot→Live 120ms 픽셀 모프** + 멀티 창(메인·Tiny Note·D-Day 위젯) 시차 안착 + **Tiny Note 손글씨(`HakgyoansimMonggeulR`) & 휴지통 친구 말풍선(`BMJUA`)** | 할 일 입력/완료, 포인터+FLIP 드래그 정렬(모바일 ↑↓), 호버/탭 지우개→**6초 휴지통 친구 되돌리기**, 날짜 선택 시 **5단계 색상 자동 변화(보라·빨강·주황·초록·파랑)**, 다중 선택 도크(아카이브 복사/이동·D-Day 일괄 고정), 위젯 **`w1` 플립 캘린더 ↔ `w4` 폴라로이드** & 스티커 21종 연동 |
| **03** | **Studio ② 15종 테마 × 72종 글꼴** | Warm Cream | CSS View + View Transitions + Svelte 5 Island | 상·하단 `cqi` 테마·글꼴 마키(WCAG 일시정지 버튼 포함) + **클릭 원점 원형 파동 테마 전환** | `themes.js` 15종 × 라이트/다크 30조합 × 모던/클래식 상단 실시간 변신, `fontCatalog.js` 6묶음 + 굵기/연도/단어 캡슐 호버/탭 즉시 미리보기 + 라이선스 통과 대표 8종 자유 타이핑 + 시스템 10종 정밀 견본 |
| **04** | **Tidy 툴킷 13종 · 리빙 벤토 & 일상 도구** | Deep Studio | CSS View + Svelte 5 Island (`scores/motion.js` 공유) | 플로팅 툴바 자석 도킹 + Staggered Spring 벤토 진입 + 명렬표 4형식→6도구 SVG `stroke-dashoffset` 드로잉 + **도장/스티커 포인트(`CookieRun_Bold`·`MaplestoryB`)** | **인터랙티브 툴바**(13종 포커스·가로/세로·6종 툴킷 테마) + 리빙 벤토 6종(타이머 4종 카운트·주사위 1~3개·집중벨 파형/옵션 효과음·온도계 스프링+도장·점수판 롤링·한국 표준시 시계/토너먼트) + **알림장(±10%, 50~300%, 기본 200%, 손글씨 예시) & 나이스 급식창(알레르기 하이라이트)** |
| **05** | **Studio ③ 교실 하이라이트 3대장** | Deep Slate | CSS View + Svelte 5 Island | 전자칠판 CNC 2중 베젤 확장 + 3대 무대 탭 스프링 전환 + **놀이 무대 간판(`MaplestoryB`·`SchoolSafeNadeuriB`)** | **무대 A(뽑기):** 인형 뽑기 + 모둠원 뽑기(모둠 열차·**북극 분열**·엘리베이터 즉석 배정) / **무대 B(비밀 투표):** `vote/ballot·tally·reveal` 공유, 숫자키 `1~9`·`0` 기권 → 자동 봉인 → 실시간 레이스 개표 *(체험판 가상 키패드 캡션 명시)* / **무대 C(자리 배치):** 둘씩·혼자·모둠 + 조건 칩 + 공개 4종 & **3·2·1 별도 토글** |
| **06** | **신규 1:30 플래그십 영상 & 4K 갤러리** | Architectural Mid-Dark | CSS View + View Transitions | 시네마 프레임 `scale(0.93→1)` 확장 + 필터 전환 & **공유 요소 라이트박스 확장** | **신규 1:30 고도화 소개 영상 시어터**(4개 챕터 타임스탬프 점프 + 기존 YouTube `O_snQZp20_k` 상세 해설 전환 탭) + 4K 실촬영 12컷 카테고리 필터 & 라이트박스(루페 설명·활용 팁·체험 점프) + 4대 페르소나 시나리오 |
| **07** | **로컬 신뢰 · FAQ · 스마트 다운로드 센터** | Light Contrast → Dark Finale | CSS View + 스크롤 리빌 | 대형 **`0`**("메모·학생 이름 전송 0건") 리빌 + **명조 신뢰 선언(`RIDIBatang`)** + 자동 업데이트 4단계 점등 + 앰버 아우라 다운로드 피날레 | 3단 개인정보 비교 탭(`/privacy/` 연결), `<details>` FAQ, 실시간 `/releases/latest` 카드(버전·공개일·용량·`sha256` 검증 접기·`textContent` 변경사항 8줄), 원클릭 `.exe` + Edge/SmartScreen 2단계 안내 + PC 링크 공유 |
| **08** | **제작자 · 공식 SNS · 출처 푸터** | Deep Night | CSS View + Pointer Spotlight | 크리에이터 카드 `--mx`/`--my` 스포트라이트 + **찰떡쌤 손글씨 서명(`KCCDodamdodam`)** + 공식 SNS 3종 스프링 부상 | 초등교사 찰떡쌤 프로필, **공식 브랜드 SVG 아이콘 3종(YouTube · Instagram · Threads)**, GitHub Issues, `dhrcjswh29@gmail.com` 원클릭 복사, 출처(NEIS·KRISS·음원/폰트 라이선스), **3단 모션 스위치(`자동/줄이기/모두 보기`)** |

### 4.2. 체험판 5대 안전 계약
1. **장면 생명주기 상태 기계:** `dormant → armed(1화면 전 import/측정) → active(rAF·ScrollTrigger 활성, will-change 부여) → cooling(이탈 즉시 정지, 다음 프레임 will-change·canvas 해제) → dormant`. 동시 `active` 장면 ≤ 2개, 루프 체험판 ≤ 1개.
2. **포인터 인계 & `hoverIntent(650ms)`:** 화면 진입 시 가벼운 자동 시연 → 사용자 입력 즉시 `is-live` 수동 전환. 내부 휠 `preventDefault()`는 `650ms` 체류 후에만 허용.
3. **키보드 격리:** 스테이지(`tabindex="0"`) 포커스 시에만 키 수신(`Esc`·`blur`·`visibilitychange` 즉시 해제), 전역 `window.keydown` 점유 금지.
4. **터치·모바일 대안 (44px+):** 호버 의존 UI(글꼴 미리보기·지우개 `X`·마키 정지)에 모두 탭/명시적 버튼 대안 제공. 모바일은 "이해 + Windows PC로 보내기"에 맞춘 경량 선형 연출.
5. **미리보기 고지:** 모든 체험판 상단 `"브라우저 미리보기 · 입력 내용은 저장되지 않습니다"` 배지 + `[초기화]` 버튼 고정.

---

## 5. Apple 키노트급 4K 실촬영 구도 & 신규 1:30 플래그십 영상·BGM 파이프라인

### 5.1. 4K 실촬영 아트디렉션 6대 법칙
기존 5.6.5 카드뉴스형 시안(설정 화면 정적 캡처·평면 배경·말풍선·반짝이 별)을 전면 폐기하고 아래 6대 법칙을 강제한다.

1. **Action-Peak(절정 순간 포착):** 설정 폼이 아니라 앱이 가장 생동감 있게 작동하는 순간(개표 방송 박빙 경합, 모둠 열차 출발, 가림막 반열림, 지우개 삭제 직후 휴지통 친구 등장, 아카이브 복사/이동 메뉴 오픈)을 촬영한다.
2. **스튜디오 바탕화면 직접 실촬영:** Windows 촬영 PC 바탕화면에 전용 스튜디오 배경판(① Warm Champagne Silk & Subtle Paper Grain, ② Deep Obsidian Glass & Amber Light Ribbon)을 깔고 작업 표시줄을 자동 숨김으로 둔 채 **4K(3840×2160, 200% 배율) 멀티 창 구도 그대로 실촬영**한다.
3. **3-Depth 멀티 창 레이어링:** `Foreground(주 무대 창)` + `Midground(연동 보조 창/위젯 — 선생님 조종 창, D-Day 폴라로이드 위젯, Tiny Note)` + `Background(스튜디오 광원·바닥 반사광)`.
4. **Zero-Halo 접지 그림자 후처리(더하기만):** 알려진 창 사각형 마스크로 물리적 다층 접지 그림자와 `1px` 미세 유리 림만 추가(앱 UI 픽셀 무변형).
5. **200% 원본 픽셀 크롭 돋보기(Loupe 1.6~2.2×):** 확대 카드 UI는 4K 200% 원본 픽셀에서 직접 크롭해 칼날 선명도 유지, 대각선 지시선 대신 정밀 초점 링 + 점선 커넥터만 사용.
6. **블루 노이즈 디더 & 코드형 재현 (`landing/media/shots.yaml`):** 압축 밴딩 방지를 위해 `1~2 LSB` 블루 노이즈 디더 적용. 픽스처(가상 24명·고정 날짜)·창 좌표·크롭·루페·2/3 안전 구역을 `shots.yaml`에 코드화한다.

### 5.2. 12컷 Action-Peak 구도 설계표

| # | Slug | 스튜디오 무드 | Foreground (주 무대) | Midground (연동 계층) | Loupe 확대 초점 (200% 원본 크롭) |
|---|---|---|---|---|---|
| 01 | `hero-workspace` | Obsidian + Amber Silk | 샴페인 앰버 메인 메모 창(5단계 뱃지 + D-Day 배너) | 좌측 Tiny Note 2장 + 우상 `w4` 폴라로이드 위젯 + 하단 플로팅 툴킷 바 | 툴킷 플로팅 툴바 & D-Day 배너 연동 |
| 02 | `todo-badge-dock` | Warm Champagne Paper | 메모 창 할 일 목록(보라·빨강·주황·초록·파랑 5단계 뱃지 칼각 정렬) | 상단 다중 선택 말랑 도크 + 열린 `[아카이브]` 복사/이동 메뉴 | 5단계 마감일 뱃지 + 복사/이동 메뉴 |
| 03 | `todo-undo-tiny` | Warm Linen Desk | 할 일 삭제 직후 하단 **휴지통 친구 + 6초 `[되돌리기]` 토스트** | 우측 아카이브 보관함 카드 그리드 + 접힌 Tiny Note | 휴지통 친구 & 6초 되돌리기 진행 바 |
| 04 | `dday-suite` | Soft Periwinkle Light | D-Day 컨트롤 패널(목록·배너 미리보기) | 우측 `w1` 플립 캘린더 & `w4` 폴라로이드 위젯 2종 나란히 | 파스텔 스티커 21종 & 위젯 스킨 디테일 |
| 05 | `themes-fonts` | Split Light/Dark Studio | 모던 라이트(세이지 가든) & 다크(노르딕 블루) 메모 창 대각선 레이어 | 전면 밀착 열린 **72종 글꼴 6묶음 독립 팝업 창** | 묶음 탭 & 굵기/연도 캡슐 실시간 미리보기 |
| 06 | `timers-4` | Deep Slate Classroom | 대형 **전광판 타이머(`05:00`, 활동 제목·설명)** | 우측 아날로그(60분)·모래시계·스톱워치 계단식 + 위젯 모드 | 전광판 글자 자동 맞춤 & 타이머 소리 선택 |
| 07 | `group-picker-3` | Obsidian Classroom Glow | **모둠 열차** 승강장 출발 + 실시간 모둠 현황판 채워짐 | 우하단 **북극 분열** & **엘리베이터** 서브 프레임 | 결석 제외·남녀 균형 조건 & 현황판 |
| 08 | `single-picker` | Deep Studio Emerald | **인형 뽑기** 집게가 이름 캡슐을 들어 올리는 절정 프레임 | 우측 **풍선 다트** 보조 패널 + `한 번씩 골고루` | 집게 포착 순간 & 당첨 축하 카드 |
| 09 | `class-vote-broadcast` | Broadcast Studio Dark | **학급 투표 개표 방송 / 실시간 레이스** 박빙 경합 그래프 | 우측 분리 **선생님 조종 창** + 하단 비밀 투표("투표했어요!") 컷 | 개표 경합 막대 & 당선 확실 배지 |
| 10 | `seating-chart` | Warm Architectural Desk | **자리 배치** 모둠/짝 대형 + 가림막 반열림 공개 순간 | 좌측 **선생님 조건 설정 창**(떨어져·앞쪽·성별 고르게) | 배치 조건 충돌 검사 & 교사/학생 방향 전환 |
| 11 | `scores-thermo` | Slate Mint Studio | **학급 온도계** 2개(긍정/약속) + 도장판 보상 팝업 | 좌측 **개인/모둠 점수판** 1위 왕관 + 우상 **미니 온도계** | 목표 달성 도장 & 롤링 점수 변화 |
| 12 | `notice-meal-roster` | Warm Cream Paper | **알림장 화이트보드(200%)** 전체 화면 준비물 안내 | 우측 **나이스(NEIS) 주간 급식창(알레르기 배지)** + 명렬표 미리보기 | 알레르기 주의 배지 & HWPX/XLSX 열 매핑 |

### 5.3. 신규 1분 30초 플래그십 홍보 영상 & 활동성 BGM · 효과음 사운드 디렉션

기존 YouTube 소개 영상(`O_snQZp20_k`)을 대체하지 않고 **더 화려하고 심미적으로 자극적인 신규 1분 30초 플래그십 필름**을 별도 제작한다.

#### A. 공용 BGM 라이브러리 정량 실측 TOP 3 후보 (BPM · 초반 진입 · 타격감 기준)
공용 음원 라이브러리의 밝고 경쾌한 후보 14곡을 FFmpeg PCM 온셋·자기상관 분석으로 실측한 결과, 110~130 BPM 격자 편집과 활동성 넘치는 교실 에너지에 최적인 상위 3곡을 선정했다(P0에서 30초 청취 최종 1곡 확정).

| 순위 | 트랙 ID | 곡명 (원제 / 작곡·출처) | 실측 BPM | 초반 3초 에너지 | 타격감(Punch) | 원곡 LUFS | 길이 | 선정 사유 및 약관 준수 |
|---|---|---|---:|---:|---:|---:|---:|---|
| **1순위 (강력 추천)** | `opentracks-9297` | **South Wind** (`FLASH☆BEAT` / OpenTracks) | **≈121 BPM** | **0.96** *(즉각 폭발)* | `0.064` | `-8.1` | `2:30` | 121 BPM 정중앙 + 첫 박부터 96% 풀 에너지로 진입(YouTube Stable Volume 역증폭 원천 차단). 시원·세련·활동적 추진력 최상. 원제·작곡가 크레딧 필수 |
| **2순위 (파스텔 특화)** | `opentracks-1021` | **パステルハウス** (`かずち` / OpenTracks) | **≈115 BPM** | `0.52` *(첫 타악 마디 점프)* | **0.079** *(1위)* | `-8.9` | `2:40` | 48kHz·256kbps 고음질, 14곡 중 최강 타악 펀치 + "파스텔 하우스"의 아기자기한 감성이 Tidy Task와 완벽 합치. 원제·작곡가 크레딧 필수 |
| **3순위 (모험·무크레딧 대안)** | `amacha-26` | **즐거운 모험 (`楽しい冒険`)** (甘茶の音楽工房) | **≈127 BPM** | `0.72` | `0.048` | `-11.0` | `1:48` | 경쾌한 오케스트라 모험 에너지, `1:48` 길이가 90초 본편과 1:1 매칭, Content ID 리스크 최저(표기 권장) |

- **자체 제작 무료 효과음 26종 Foley 레이어링 (저작권 0% · 영상 및 체험판 공용):**
  - UI 클릭/체크: `ui-tap.wav`, `ui-toggle-on.wav`, `ui-toggle-off.wav`
  - 포스트잇·카드·모둠 배정 팝: `bubble-pop-1..6.wav`, `place-card.wav`
  - 매크로 확대/전환·창 오픈: `zoom-in.wav`, `zoom-out.wav`, `sheet-open.wav`, `sheet-close.wav`
  - 목표 달성·당선·엔딩 축하: `enter-chime.wav`, `emote-cheer.wav`, `reaction-sent.wav`
- **음원 보안·마스터링 규격:** BGM 원본 파일은 **절대 Git 저장소에 커밋하지 않고** 렌더 파이프라인에서만 참조한다. 음악 트랙은 `-17 LUFS`(2.5~4.5kHz `-2dB` 다듬기), 최종 영상은 **`-14 LUFS / -1 dBTP`**, AAC 48kHz(2048샘플 42.67ms 싱크 보정), Content ID 비공개 체크 통과 후 공개한다.

#### B. 00:00 ~ 01:30 심미적 자극 극대화 마디 격자 스토리보드 (121 BPM 기준, 1마디 ≈ 1.98s)

| 구간 (마디) | 배경 명도 & 색채 드라마 | 화면 연출 · 카메라 물리 (`ζ=0.91`) · 폰트 키네틱 | 사운드 & 컷 리듬 |
|---|---|---|---|
| **00:00~00:06** *(1~3마디 · 3단 훅)* | Deep Obsidian + Amber Glow | ① 문제 한 줄(`Paperlogy-8EB`): *"수업 3분 전, 사이트 5개 켜세요?"*(1.5s) → ② 해결 + 글꼴 스플릿 플랩: *"Tidy Task 하나로 끝."*(1.5s) → ③ **`glassReveal`(0.5s)**로 로고가 유리막처럼 걷히며 4K 멀티 윈도우 데스크 직행! | 0.0초 첫 박 타격 진입 + `enter-chime` + `zoom-in` |
| **00:06~00:26** *(4~13마디 · Ch.1 메모·D-Day)* | **명도 반전 ①: Warm Paper** (`#fbf8f1`) | 5단계 마감일 뱃지(2.8× 매크로 확대) → 포인터 드래그 정렬 → 지우개 삭제·휴지통 친구 6초 되돌리기(`BMJUA` 콜아웃 알약) → 다중 선택 말랑 도크 아카이브 복사 → `w1`·`w4` D-Day 위젯 연동(2.2~3.0s 컷) | `ui-tap` · `bubble-pop` · `place-card` 실측 클릭 싱크 |
| **00:26~00:44** *(14~22마디 · Ch.2 감성·타이머)* | Warm Cream → Split Studio | 15종 테마 원형 파동 몽타주 + 72종 글꼴 굵기 호버 미리보기(동류 3컷 고정 틀 1.8s 몰아치기) → 전광판·아날로그·모래시계 타이머 + 집중벨 + 주사위 + 온도계 도장 쾅! | 0:42~0:44 요약 카드 + **드롭 직전 1박 저역통과 -14dB + 라이저** |
| **00:44~01:10** *(23~35마디 · Ch.3 교실 3대장 — 곡 드롭)* | **명도 반전 ②: Deep Electronic Board** (`#090c12`) | **곡 드롭 폭발!** ① 모둠 열차 출발 + 북극 분열 + 엘리베이터(`MaplestoryB` 무대 타이틀, 2.0s×3) → ② 인형 뽑기 집게 포착 → ③ 학급 비밀 투표 숫자키 자동 봉인 → **개표 방송 실시간 레이스 막판 역전** → ④ 스마트 자리 배치 **3·2·1 가림막 오픈**! | 풀 드럼 드롭 + `punchZoom`(1→1.07×) + `whipPan`(0.28s) + `emote-cheer` |
| **01:10~01:22** *(36~41마디 · Ch.4 알림장·급식·명단)* | Warm Cream Paper | HWPX/XLSX 명렬표 → 6도구 방사형 연동 → 알림장 화이트보드 200% 확대 → 나이스(NEIS) 주간 급식창 알레르기 하이라이트 | `sheet-open` · `ui-toggle-on` 깔끔한 리듬 정리 |
| **01:22~01:30** *(42~45마디 · 엔딩 CTA)* | Deep Obsidian + Warm Amber Glow | 1.5s 감성 한 문장(`KCCDodamdodam` 손글씨 + `Paperlogy`): *"선생님의 하루에 작은 여유를."* → 마지막 4.5초 고정 CTA: **Tidy Task · 무료 다운로드(Windows 10·11) · GitHub Pages 주소 · 초등교사 찰떡쌤** *(하단 양 모서리 YouTube 엔드스크린 안전 구역 비움)* | 4초 지수 페이드아웃 + 마무리 `enter-chime` |

#### C. 납품·호스팅 및 저장소 보호 규칙
- **마스터 출력:** `2560×1440` 60fps H.264 High · `yuv420p` · BT.709 · AAC 48kHz (`faststart`) → **YouTube 신규 플래그십 본편 게시**(+ 60초 쇼츠/릴스 파생본은 세로 `1080×1920` 실측 안전 영역 `stackV` 별도 장면표로 출력).
- **랜딩 임베드 전략 (Git 저장소 186MB 보호):**
  - 4K PNG 스크린샷 원본과 마스터 MP4는 Git에 커밋하지 않고 Drive 아카이브에 보관한다.
  - 랜딩 메인 영상은 **신규 게시 YouTube 2560×1440 영상의 초고속 라이트 파사드(`youtube-nocookie.com`)** + **Act 01 교시 쇼케이스용 4~6초 초경량 무음 루프 클립 4개(각 ≤ 1.2MB)**로 구성한다. 자체 호스팅 MP4가 필요하면 **앱 저장소가 아닌 별도 미디어 저장소(`Tidy-Task-Media`)** 릴리스에 원본을 두어 Pages 빌드 시 산출물에만 주입한다. *(⛔ 앱 저장소에 미디어 릴리스 생성 절대 금지 — `releases/latest` 파손 방지!)*
  - `landing/assets/img/shots/`에는 반응형 WebP 3폭(`1600w` ≤ 250KB, `960w`, `720w`)만 커밋하며 전체 이미지 합계 ≤ 8MB CI 예산 검사를 강제한다.

---

## 6. 공식 SNS & 출처 표기 고도화 사양 (Act 08)

| 플랫폼 | 공식 핸들 | 검증된 공식 URL | 공식 브랜드 SVG 아이콘 & 호버 규칙 |
|---|---|---|---|
| **YouTube** | `@찰떡쌤-g2z` | `https://www.youtube.com/channel/UCjv6N0MMoHqUd_5Ze8AE_9w` | 공식 YouTube Rounded Play 심볼 · 호버 시 공식 `#FF0000` 백플레이트 & `↗` 스프링 이동 |
| **Instagram** | `@chaltteokteacher` | `https://www.instagram.com/chaltteokteacher/` | 공식 Instagram Glyph · 호버 시 공식 스펙트럼 그라데이션(`#FFD600 → #FF7A00 → #FF0069 → #D300C5 → #7638FA`) 링 점등 |
| **Threads** | `@chaltteokteach` | `https://www.threads.com/@chaltteokteach` | 공식 Threads `@` Glyph · 호버 시 고대비 모노크롬 실버/화이트 글래스 림 점등 |

- **제작자 카드:** 초등교사 **찰떡쌤** 원형 프로필(`chaltteok.webp`) + 손글씨 서명(`KCCDodamdodam`: *"선생님의 하루에 작은 여유를."*) + 제작 앱 링크(`Tidy Task` · `슉쇽` · `롤린썬더`) + GitHub Issues + 공식 지원 이메일 **`dhrcjswh29@gmail.com`** 원클릭 복사(`복사됨 ✓`).
- **출처 표기 블록 (`<footer>`):** `© 2026 초등교사 찰떡쌤 · Tidy Task` / 급식 출처 **교육부·시도교육청 나이스(NEIS) 교육정보 개방 포털** / 표준시 출처 **KRISS · Google · Microsoft NTP** / 글꼴·효과음·영상 BGM 저작자 출처(`/privacy/#licenses` 및 영상 설명란 원제·작곡가 정확 표기).

---

## 7. 기술 아키텍처, 릴리스 리졸버 & CI/CD 무결성 설계

### 7.1. 3계층 하이브리드 프런트엔드 아키텍처 (`landing/`)
```text
Tidy-Task-Local/
├── src/app.css                     # 유일한 앱 쪽 1줄 예외: `@source not "../landing";`
├── landing/                        # 독립 package.json + package-lock.json (vite, svelte, gsap)
│   ├── vite.config.js              # root=landing, base=env(BASE_PATH, '/Tidy-Task-Local/'), MPA(index·privacy·guides·404)
│   ├── src/
│   │   ├── boot/        (≤12KB gz) # 즉시: release-links, 결정론적 헤더 톤·스파이·진행바, data-motion 3단 스위치
│   │   ├── motion/      (≤50KB gz) # LCP 뒤 유휴: gsap+ScrollTrigger(3.13+ 고정), hero(스플릿 플랩)·dayflow, 거버너, ?motion-debug
│   │   ├── islands/   (각 ≤30KB gz)# 1화면 전 dynamic import(): Memo·Atelier·Bento·Trio (Svelte 5 공유 런타임)
│   │   ├── app-pure/index.js       # 앱 순수 모듈 허용 목록 재수출 (유일한 결합 지점)
│   │   └── styles/                 # tokens.css(명시적 Hex, light-dark 금지), typography.css(6-Voice), scroll-driven.css
│   ├── media/
│   │   ├── shots.yaml              # 4K 실촬영 12컷 코드형 명세
│   │   └── film-v1.edl.json        # 신규 1:30 플래그십 영상 마디 격자 편집표
│   ├── scripts/                    # fetch-release-snapshot, inject-facts, build-fonts(서브셋/슬라이싱), generate-seo
│   └── tests/                      # release-links, app-pure-imports, facts-sync, pixel-match, loaf-perf
└── .github/workflows/
    ├── pages-deploy.yml            # main의 landing/** 푸시 · workflow_dispatch · 일 1회 cron 배포
    └── release-trigger-pages.yml   # release: published 시 `gh workflow run pages-deploy.yml --ref main`만 호출
```

- **계층 1 — CSS 스크롤 연동 (`@supports (animation-timeline: view())`):** 등장·패럴랙스·진행 바·마키를 합성 스레드 0 JS 비용으로 처리(미지원 브라우저 점진 향상).
- **계층 2 — GSAP `ScrollTrigger` (v3.13+ 표준 라이선스 고정, 지연 로드):** `Act 00`·`Act 01` Sticky 장면 2개에만 사용(`position: sticky` + `100svh` + `ignoreMobileResize: true`, `normalizeScroll` 금지).
- **계층 3 — Svelte 5 아일랜드:** 상태 많은 체험판 4종(`Act 02~05`)에만 사용. 앱 `.svelte` 파일 import 절대 금지.
- **앱 격리 보증:** `src/app.css` `@source not "../landing";` 1줄 예외 + `check-app-pure-imports.test.mjs`로 `@tauri-apps/*`·`.svelte`·`appState` 유입 시 즉시 실패.

### 7.2. GitHub Releases 최신본 자동 다운로드 리졸버
- **단일 조회 기준:** 앱 `updateChecker.js`와 동일한 **`https://api.github.com/repos/djqanrudgns12/Tidy-Task-Local/releases/latest`** (CORS 허용). `github.com/.../latest.json`은 CORS 차단되므로 **CI(Node) 스냅샷 생성 전용**으로만 사용.
- **3단계 무중단 폴백:** ① CI 빌드 스냅샷 `release-snapshot.json`(0ms 즉시 유효 링크) → ② 브라우저 `localStorage`(30분 Fresh / 30일 Stale, `try/catch` 보호) + 4초 `AbortController` 실시간 갱신 + **403/429 시 `x-ratelimit-reset`까지 재시도 금지**(학교 NAT 60회/시간 방어) → ③ HTML 원본 `/releases/latest`.
- **무결성 & XSS 방어:** `asset.state === 'uploaded'` & `size > 1_000_000` 조건 + `new URL()`로 `https:`/`github.com` 및 pathname `^/djqanrudgns12/Tidy-Task-Local/releases/download/v(\d+\.\d+\.\d+)/Tidy\.Task_\1_x64-setup\.exe$` 엄격 검증. 릴리스 노트는 `textContent`만 8줄 렌더(`innerHTML` 금지). `digest`(sha256) 접기 검증 가이드 제공.
- **2단계 다운로드 안내 UX:** 토스트 `"곧 다운로드가 시작돼요"` + **Edge 1차(`⋯ → 유지 → 그래도 유지`) · SmartScreen 2차(`추가 정보 → 실행`)** 친절 안내. iPadOS(터치 수 판별)·macOS·모바일·**카카오톡 인앱 브라우저** 감지 시 `[이 링크를 PC로 보내기]`.
- **CI 태그 되감김 방지:** `release: [published]`는 직접 배포하지 않고 `gh workflow run pages-deploy.yml --ref main`만 트리거(+ 일 1회 cron 안전망).

### 7.3. 접근성(`data-motion` 3단 스위치) · 성능 · 서브패스 SEO
- **학교 PC 대응 3단 스위치 (`html[data-motion="full|reduced"]`):** 첫 페인트 전 인라인 스크립트(CSP 해시 허용)로 `localStorage` 우선 적용 + 푸터/메뉴 `움직임: 자동 / 줄이기 / 모두 보기`. 축소판도 별도 설계된 고품격 정적 키노트 판으로 제공. 5초+ 마키·루프 클립 모두 **보이는 일시정지 버튼**(WCAG 2.2.2) 필수.
- **CSP (`<meta http-equiv>`):** `connect-src 'self' https://api.github.com`, `frame-src https://www.youtube-nocookie.com`, `object-src 'none'`.
- **성능 예산 & LoAF 게이트:** 즉시 JS ≤ 12KB gz · 지연 모션 ≤ 50KB gz · 아일랜드 각 ≤ 30KB gz · WebP 합계 ≤ 8MB · Playwright CPU `6×` 감속(`1920×1080`) **LoAF 50ms 초과 ≤ 2%**.
- **서브패스 SEO:** 단일 `SITE_URL="https://djqanrudgns12.github.io/Tidy-Task-Local/"`에서 `canonical`, `og:url`, `og:image`(1200×630 + 버전 쿼리, **카카오톡 공유 디버거 검증**), JSON-LD, `sitemap.xml` 일괄 생성. `<base href>` 금지. `404.html`은 절대 경로 자산 사용. 가이드 4쪽은 앱 `public/help.html`을 단일 원천으로 동기화.

---

## 8. 고도화 구현 계획서 (Phase 0 ~ Phase 4)

### 8.1. 단계별 실행 로드맵 및 통과 게이트

| Phase | 목표 및 핵심 작업 | 구체적 산출물 | 필수 통과 게이트 (DoD) |
|---|---|---|---|
| **P0. 라이선스 감사 & BGM 확정** *(반나절)* | ① 공용 59종 + 앱 62종 웹폰트·서브셋 라이선스 전수 감사표 작성<br>② 실측 TOP 3 BGM(`South Wind`·`パステルハウス`·`즐거운 모험`) 30초 청취 최종 1곡 선정 + Content ID 약관 확인<br>③ GitHub 저장소 `Settings → Pages → Source: GitHub Actions` 설정 확인 | 글꼴 라이선스 감사표, 최종 BGM 1곡 확정 기록, `src/app.css` `@source not "../landing";` 1줄 적용 | 웹폰트 배포 허용 목록 확정, BGM 약관/크레딧 확정, 앱 빌드 CSS 무변화 검증 |
| **P1. 걸어 다니는 뼈대 (Walking Skeleton)** | ① `landing/` Vite 8 MPA 스캐폴딩 + `tokens.css` + 6-Voice `typography.css` + `src/app-pure/index.js`<br>② `inject-facts.mjs`(코드 수치 자동 주입) + `build-fonts.mjs`(페이지 서브셋·CI `unicode-range` 조각)<br>③ `release-links.js` + 단위 테스트(`node --test`)<br>④ 9막 전체를 **최종 카피·정적 완성 HTML**로 선구현(지원 메일 `dhrcjswh29@gmail.com`·공식 SNS·기본 Pages URL)<br>⑤ `pages-deploy.yml` + `release-trigger-pages.yml` 구축 및 1차 배포 | 9막 정적 완성 랜딩, 자동 CI, 단위 테스트 | `djqanrudgns12.github.io/Tidy-Task-Local/` `200 OK`, `404.html` 정상, `check-app-pure-imports` 통과, 실 `.exe` 다운로드·카카오톡 OG 미리보기·Lighthouse 기준선 통과 |
| **P2-A. 모션 & 헤더 코레오그래피** *(병렬)* | ① `Act 00` 히어로(**20종 글꼴 스플릿 플랩** + 둥근 마스크 역`scale` 4K 전개) & `Act 01` 하루 스토리 트랙<br>② 문서 좌표 구간표 헤더 톤·스크롤 스파이·`navLock`<br>③ CSS `animation-timeline` 점진 향상 + `data-motion` 3단 스위치 + 성능 거버너 + `?motion-debug` | `src/boot/`, `src/motion/`, 정적 키노트 축소판 | Playwright CPU `6×` 감속 LoAF 50ms 초과 ≤ 2%, 헤더 경계 깜박임 0건, 축소판 육안 검수 통과 |
| **P2-B. 4K 실촬영 12컷 & 신규 1:30 플래그십 영상** *(병렬)* | ① `shots.yaml` + 가상 24명 픽스처 + 스튜디오 바탕화면 2종 제작<br>② Windows 4K 200% 실촬영(우선 4컷: `01`·`02`·`06`·`09` → 나머지 8컷) + Zero-Halo 접지 그림자·200% 원본 루페·블루 노이즈 디더 자동 합성<br>③ **신규 1:30 영상 제작**: 4K 60fps 실촬영 → 선정 BGM 마디 격자 조립 + 자체 효과음 26종 Foley + 다중 폰트 키네틱 + 명도 2회 반전 → `2560×1440` 60fps 마스터 렌더 → 시청 비평(≥ 8/10) → YouTube 게시 & 4~6초 무음 루프 클립 4개 추출 | 4K PNG 12컷(Drive 보관), 반응형 WebP(≤ 8MB), OG 1200×630, 신규 1:30 YouTube 본편 + 무음 루프 4개 | 2/3 안전 구역, 개인정보·작업표시줄 0건, 720w 선명도·ClearType·밴딩 통과, 영상 자동 납품 검사(-14 LUFS·1.5s 저동작 0·싱크) 및 비평 ≥ 8/10 통과 |
| **P2-C. 풀-인터랙티브 아일랜드 4종** *(병렬)* | ① `Act 02` 메모·할 일·D-Day·아카이브(Shot→Live 120ms 픽셀 모프)<br>② `Act 03` 테마 15종 × 글꼴 72종 아틀리에(View Transitions 원형 파동 + 6묶음 호버/탭 미리보기)<br>③ `Act 04` 툴킷 13종 독 & 리빙 벤토(`scores/motion.js` 스프링·자체 효과음 옵션 공유) + 알림장/급식<br>④ `Act 05` 교실 3대장(모둠 열차·북극 분열·엘리베이터 / 비밀 투표·개표 레이스 / 자리 배치) | `src/islands/*` 4대 모듈 | `check-app-pure-imports` 통과, 앱 하네스 대비 Playwright 픽셀 비교 통과, 활성 데모 ≤ 1개, 키보드 격리·터치 44px+·마키 일시정지 확인 |
| **P3. 하위 페이지 · 갤러리 · 출처 완성** | ① `/privacy/` (한/영, `dhrcjswh29@gmail.com` 및 폰트·음원·NEIS 출처 통합)<br>② `/guides/*` (`public/help.html` 단일 원천 4쪽)<br>③ `Act 06` 시네마 영상 시어터(신규 1:30 + 기존 `O_snQZp20_k`) & 4K 갤러리(View Transitions 라이트박스) · `Act 07` FAQ/다운로드 · `Act 08` 공식 SNS 3종 | 전체 MPA 완료, SEO 스크립트 | HTML↔JSON-LD 단일 소스 일치, 내부 링크 0 깨짐, `grep` 금지어/경로 0건 |
| **P4. 크로스 브라우저 최종 QA & 출시** | ① 실기 매트릭스: 저사양 Win10(Edge·Chrome·**Whale**), macOS Safari, iOS Safari, 삼성 인터넷, **카카오톡 인앱 브라우저**<br>② `axe-core` 접근성 감사 · 최종 Lighthouse · 구글 Search Console(`sitemap.xml` 직접 제출) · 네이버/Bing 등록 | 최종 QA 리포트, 운영 GitHub Pages 공개 | 콘솔 에러 0건, 390~1920px 가로 넘침 0px, Lighthouse P≥90/A≥95/SEO=100, 실 `.exe` 다운로드 완료 |

### 8.2. 병렬 워크스트림 분담 (P1 공유 기반 고정 후 P2 3트랙 병렬)
- **트랙 1 (인프라 · 릴리스 · 자동 검증):** `release-links.js`, `fetch-release-snapshot.mjs`, `inject-facts.mjs`, `build-fonts.mjs`, `pages-deploy.yml`, `release-trigger-pages.yml`, `check-app-pure-imports`, 용량 예산 테스트.
- **트랙 2 (4K 실촬영 · 신규 1:30 영상 · 문서 · 라이선스):** `shots.yaml`, 스튜디오 배경판·실촬영·합성, 신규 1:30 영상(BGM 마디 조립·Foley·키네틱·렌더·검수), 62종 폰트 라이선스 감사, `/privacy/`, `/guides/*`.
- **트랙 3 (모션 코레오그래피 · 6-Voice 타이포 · 체험판 아일랜드):** `src/boot/`, `src/motion/`(스플릿 플랩·히어로·하루·헤더·거버너), `src/islands/*`(메모·아틀리에·벤토·교실 3대장), View Transitions & Shot→Live 픽셀 정합.
