// 랜딩 체험 무대의 단일 목록 — 랜딩 화면(탭·창 크기)과 포스터 촬영 스크립트가 함께 씁니다.
// 창 크기는 앱이 처음 여는 크기(src-tauri/src/toolkit.rs `work_window_size`의 base)와 같게 둡니다.
// 그래야 무대 안에서 글자·단추의 비율이 학교 PC에서 실제로 열린 창과 같아집니다.

/** @typedef {{ id: string, name: string, line: string, w: number, h: number, note?: string }} DemoTool */

/** @type {{ id: string, name: string, lead: string, tools: DemoTool[] }[]} */
export const CLASSROOM_GROUPS = [
  {
    id: 'time',
    name: '시간',
    lead: '수업 흐름을 끊지 않게, 남은 시간을 교실 뒤에서도 읽히게.',
    tools: [
      { id: 'digital', name: '전광판 타이머', line: '큰 숫자로 남은 시간을 보여 줘요. 빠른 설정으로 30초부터 40분까지.', w: 960, h: 680 },
      { id: 'analog', name: '아날로그 타이머', line: '줄어드는 부채꼴로 남은 시간을 한눈에.', w: 960, h: 680 },
      { id: 'hourglass', name: '모래시계', line: '모래가 떨어지는 모습으로 시간 감각을 길러요.', w: 960, h: 680 },
      { id: 'stopwatch', name: '스톱워치', line: '기록 재기와 구간 기록.', w: 960, h: 680 },
      { id: 'clock', name: '시계', line: '표준시에 맞춘 시계. 화면 구석에 작게 띄워 둘 수 있어요.', w: 880, h: 560 },
      { id: 'focus-bell', name: '집중벨', line: '소리와 캐릭터로 아이들의 시선을 모아요.', w: 960, h: 720 },
    ],
  },
  {
    id: 'pick',
    name: '뽑기·편성',
    lead: '공정하게, 그리고 아이들이 숨죽여 지켜보게.',
    tools: [
      { id: 'picker', name: '한 명 뽑기', line: '클래식 · 인형 뽑기 · 풍선 다트 중에 골라 뽑아요.', w: 1440, h: 920 },
      { id: 'picker-group', name: '모둠원 뽑기', line: '모둠 열차 · 북극 분열 · 엘리베이터 무대에서 모둠을 나눠요.', w: 1440, h: 920 },
      { id: 'seating', name: '자리 배치', line: '떨어져 앉기·함께 앉기 조건을 지켜 자리를 바꾸고, 가림막·순차 공개로 보여 줘요.', w: 1280, h: 840 },
      { id: 'tournament', name: '토너먼트', line: '대진표를 만들고 한 경기씩 올려 보내요.', w: 1180, h: 800 },
      { id: 'dice', name: '주사위', line: '주사위를 굴리고 합계를 바로 보여 줘요.', w: 960, h: 720 },
    ],
  },
  {
    id: 'cheer',
    name: '참여·보상',
    lead: '모두가 참여하고, 함께 쌓아 가는 기쁨.',
    tools: [
      { id: 'vote', name: '학급 투표', line: '숫자키로 비밀 투표하고 개표 방송처럼 결과를 공개해요.', w: 1280, h: 820, note: '실제 앱은 키보드 숫자키로만 투표해요' },
      { id: 'scoreboard-group', name: '모둠 점수판', line: '모둠별 점수를 누르는 즉시 올리고 내려요.', w: 1180, h: 800 },
      { id: 'scoreboard-personal', name: '개인 점수판', line: '학급 명단과 이어진 학생별 점수.', w: 1280, h: 820 },
      { id: 'thermometer', name: '학급 온도계', line: '칭찬이 쌓이면 온도가 오르고 목표에 닿으면 축하해요.', w: 760, h: 820 },
    ],
  },
  {
    id: 'board',
    name: '안내·기록',
    lead: '알릴 것은 크게, 기록은 한곳에.',
    tools: [
      { id: 'noticeboard', name: '알림장', line: '오늘의 알림을 칠판처럼 크게 띄워요.', w: 1040, h: 720 },
      { id: 'roster', name: '학급 명단', line: '한 번 만든 명단을 뽑기·투표·자리 배치가 함께 써요.', w: 1040, h: 720 },
      { id: 'dday', name: 'D-Day 위젯', line: '바탕화면에 붙여 두는 작은 D-Day 달력.', w: 236, h: 256 },
    ],
  },
];

/** 내 책상 장의 체험(메모 창) */
export const DESK_DEMOS = [
  { id: 'memo', name: '메모 창', w: 340, h: 560 },
];

export const ALL_DEMOS = [...DESK_DEMOS, ...CLASSROOM_GROUPS.flatMap((g) => g.tools)];
