// 본 페이지의 "앱 자료에서 나오는" 마크업을 빌드 때 만든다.
// 테마 이름·색, 글꼴 묶음, 툴킷 테마, 교실 도구 목록을 손으로 옮겨 적으면 앱과 어긋나므로
// 앱 코드(src/lib)와 체험 목록(scripts/web-demo/demo-catalog.mjs)을 그대로 읽어 HTML로 바꾼다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TIDY_THEMES, FONT_CATALOG, TOOLKIT_THEMES } from '../src/app-pure/index.js';
import { CLASSROOM_GROUPS } from '../../scripts/web-demo/demo-catalog.mjs';

const landingRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const esc = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const KOREAN_COUNT = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const GROUP_META = {
  classic: { name: '클래식', line: (n) => `또렷한 클래식 ${KOREAN_COUNT[n] || n} 가지.` },
  modern: { name: '모던', line: (n) => `부드러운 모던 ${KOREAN_COUNT[n] || n} 가지.` },
  paper: { name: '페이퍼', line: (n) => `종이 질감의 페이퍼 ${KOREAN_COUNT[n] || n} 가지.` },
};

/** 테마 고르개: 묶음별 줄 + 실제 테마 바탕색·강조색 견본 */
function themeSwatches() {
  const groups = ['classic', 'modern', 'paper'];
  const rows = groups.map((group) => {
    const themes = TIDY_THEMES.filter((t) => t.group === group);
    const buttons = themes.map((t) => `<button type="button" class="swatch" role="radio" aria-checked="${t.id === 'amber'}" aria-label="${esc(t.label)}" title="${esc(t.label)}" data-theme-id="${esc(t.id)}" style="--sw-bg:${t.tidy.bg};--sw-ac:${t.tidy.accent}"></button>`).join('');
    return `<div class="swatches__row"><span class="swatches__label">${GROUP_META[group].name}</span>${buttons}</div>`;
  });
  return `<div class="swatches" role="radiogroup" aria-label="메모 창 테마 ${TIDY_THEMES.length}가지" data-swatches>${rows.join('')}</div>`;
}

/** 스크립트가 쓰는 테마 자료(JSON) — 이름·묶음·색을 앱에서 그대로 가져온다 */
function themeData() {
  const counts = Object.fromEntries(['classic', 'modern', 'paper'].map((g) => [g, TIDY_THEMES.filter((t) => t.group === g).length]));
  const data = TIDY_THEMES.map((t) => ({
    id: t.id,
    label: t.label,
    group: GROUP_META[t.group]?.name || t.group,
    line: GROUP_META[t.group]?.line(counts[t.group]) || '',
    bg: t.tidy.bg,
    section: t.tidy.section,
    border: t.tidy.border,
    accent: t.tidy.accent,
    accentDark: t.tidy.accentDark,
  }));
  return `<script type="application/json" id="theme-data">${JSON.stringify(data)}</script>`;
}

/** 글꼴 묶음별 대표 글꼴(시스템 기본 묶음은 Windows에만 있어 웹에서 보여 줄 수 없으므로 뺀다) */
function fontChips() {
  const chips = FONT_CATALOG.filter((c) => c.id !== 'system').map((c, i) => {
    const family = c.families[0];
    const name = family.defaultVariant || family.variants?.[0]?.name || family.label;
    return `<button type="button" aria-pressed="${i === 0}" data-font="${esc(name)}">${esc(family.fullName || family.label)}<small>${esc(c.label)}</small></button>`;
  });
  return `<div class="font-chips" role="group" aria-label="글꼴 묶음별 대표 글꼴" data-font-chips>${chips.join('')}</div>`;
}

function toolkitSwatches() {
  const buttons = TOOLKIT_THEMES.map((t, i) => `<button type="button" aria-pressed="${i === 0}" data-tk="${esc(t.id)}" style="--c:${t.swatch}"><i></i>${esc(t.label)}</button>`);
  return `<div class="tk-swatches" role="group" aria-label="툴킷 테마" data-tk-swatches>${buttons.join('')}</div>`;
}

/** 우리 교실: 묶음마다 도구 탭 + 전자칠판 틀 하나(탭을 고르면 그 도구의 실제 화면을 불러옴) */
function classroomGroups() {
  return CLASSROOM_GROUPS.map((group, gi) => {
    const first = group.tools[0];
    const tabs = group.tools.map((tool, ti) => `
          <button type="button" class="board__tab" role="tab" id="tab-${esc(tool.id)}" aria-selected="${ti === 0}" aria-controls="board-${esc(group.id)}" data-tool="${esc(tool.id)}" data-w="${tool.w}" data-h="${tool.h}" data-line="${esc(tool.line)}"${tool.note ? ` data-note="${esc(tool.note)}"` : ''}><b>${esc(tool.name)}</b><span>${esc(tool.line)}</span></button>`).join('');
    return `
    <article class="board-group" id="cls-${esc(group.id)}" data-reveal>
      <div class="wrap">
        <header class="board-group__head">
          <h3 class="board-group__k"><span class="t-mono">0${gi + 1}</span>${esc(group.name)}</h3>
          <p class="board-group__lead">${esc(group.lead)}</p>
        </header>
        <div class="board" data-board>
          <div class="board__tabs" role="tablist" aria-label="${esc(group.name)} 도구">${tabs}
          </div>
          <div>
            <div class="board__frame">
              <div class="board__screen" id="board-${esc(group.id)}" role="tabpanel" data-board-screen>
                <div class="demo-frame" data-demo="${esc(first.id)}" data-demo-w="${first.w}" data-demo-h="${first.h}" data-demo-fit="contain" data-demo-role="board">
                  <img class="demo-frame__poster" src="__BASE_PATH__img/demo/${esc(first.id)}.webp" width="${first.w}" height="${first.h}" alt="${esc(first.name)} 실제 화면" loading="lazy" />
                </div>
              </div>
            </div>
            <p class="board__note"><span data-board-note>${first.note ? `<b>${esc(first.note)}</b>` : '실제 앱과 같은 화면입니다 · 눌러서 써 보세요'}</span><span>처음 여는 창 크기 <span class="t-mono" data-board-size>${first.w}×${first.h}</span></span></p>
          </div>
        </div>
      </div>
    </article>`;
  }).join('\n');
}

/** WebP 머리글에서 가로·세로 픽셀을 읽는다(빌드에 이미지 라이브러리를 들이지 않으려고). */
function webpSize(file) {
  const b = fs.readFileSync(file);
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`WebP 크기를 읽지 못함: ${file}`);
}

/**
 * 설치 4단계. Windows 실기 촬영 기록(content/install-capture/manifest.json)이 있으면
 * 단계마다 실제 화면 여러 장과 "눌러야 할 곳" 고리를 넣는다. 고리 좌표는 UI 자동화로 읽은 단추 사각형이다.
 */
function installSteps() {
  let manifest = [];
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(landingRoot, 'content/install-capture/manifest.json'), 'utf8'));
  } catch {
    manifest = [];
  }
  const shots = new Map(manifest.filter((s) => s.file_crop).map((s) => [s.id, s]));
  const STEPS = [
    {
      id: 'download', title: '내려받기', sub: 'Edge 경고에서 [유지]',
      frames: [
        { shot: 'edge-download', button: '다운로드, 파일 경고', ring: '경고 표시', cap: '내려받으면 다운로드 단추에 노란 경고가 붙고 “일반적으로 다운로드되지 않습니다”가 보여요.' },
        { shot: 'edge-keep-menu', button: '유지', ring: '유지', cap: '파일 줄에 마우스를 올리고 ⋯를 누른 뒤 [유지]를 고릅니다.' },
        { shot: 'edge-keep-anyway', button: '그래도 계속', ring: '그래도 계속', cap: '파란 [삭제] 오른쪽의 ∨를 열면 [그래도 계속]이 나옵니다.' },
      ],
      body: '<p>Chrome에서는 이 경고 없이 바로 내려받아지는 경우가 많아요. 그럴 땐 2단계로 넘어가세요.</p>',
      why: '코드 서명 인증서가 없는 새 프로그램이라 Edge가 한 번 더 확인합니다. 이 페이지의 단추는 공식 GitHub 릴리스 파일로만 연결돼요.',
    },
    {
      id: 'smartscreen', title: '경고 창 넘기기', sub: '[추가 정보] → [실행]',
      frames: [
        { shot: 'smartscreen-1', button: '추가 정보', ring: '추가 정보', cap: '파란 “Windows의 PC 보호” 창에는 처음에 [실행 안 함]만 보여요. 글자 [추가 정보]를 누릅니다.' },
        { shot: 'smartscreen-2', button: '실행', ring: '실행', cap: '앱 이름과 “알 수 없는 게시자”가 나타나고 [실행] 단추가 생깁니다.' },
      ],
      body: '<p>[실행] 단추가 끝내 보이지 않으면 학교·회사 PC 관리 정책이 막은 경우예요. 아래 문제 해결 길잡이를 보세요.</p>',
      why: '게시자가 “알 수 없는 게시자”로 보이는 것은 서명 인증서가 없어서입니다. 관리자 권한(UAC) 창은 뜨지 않아요.',
    },
    {
      id: 'setup', title: '설치', sub: '[Next >]로 진행',
      frames: [
        { shot: 'installer-1', button: 'Next >', ring: 'Next', cap: '설치 창은 영어로 나옵니다. [Next >]를 눌러 진행하면 내 계정에만 설치돼요.' },
      ],
      body: '<p>설치가 끝나면 Tidy Task가 바로 열립니다. 이미 설치되어 있다면 같은 자리에 덮어 설치되고, 쓰던 자료는 그대로 남아요.</p>',
      why: '설치 위치는 내 계정의 앱 폴더(%LOCALAPPDATA%\\Tidy Task)라서 관리자 비밀번호를 묻지 않습니다.',
    },
    {
      id: 'first', title: '첫 실행', sub: '트레이 아이콘 확인',
      frames: [],
      body: '<ol><li>메모 창이 열리고, 화면 오른쪽 아래 시계 근처에 Tidy Task 아이콘이 생깁니다.</li><li>창이 보이지 않으면 그 아이콘을 오른쪽 단추로 눌러 <b>좌표 초기화</b>를 고르세요.</li><li>툴킷 막대는 같은 메뉴의 <b>Tidy 툴킷 열기</b>로 엽니다.</li></ol>',
      why: '컴퓨터를 켜면 자동으로 열리는 설정이 기본으로 켜져 있어요. 설정 → 동작에서 끌 수 있습니다.',
    },
  ];
  const check = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const list = STEPS.map((s, i) => `
          <li><button type="button" role="tab" id="inst-tab-${s.id}" aria-selected="${i === 0}" aria-controls="inst-${s.id}" data-install-step="${i}"><span class="install__no"><span>${i + 1}</span>${check}</span><b>${s.title}</b><small>${s.sub}</small></button></li>`).join('');

  let capturedWith = '';
  const views = STEPS.map((s, i) => {
    const frames = s.frames.map((f) => {
      const shot = shots.get(f.shot);
      if (!shot) return '';
      capturedWith ||= `${shot.windows_build} · ${shot.browser_version.replace(/\s*\(.*\)$/, '')}`;
      const { w, h } = webpSize(path.join(landingRoot, 'public/img/install', shot.file_crop));
      const btn = shot.buttons.find((b) => b.label === f.button);
      const pct = (v, total) => `${((v / total) * 100).toFixed(2)}%`;
      // 고리는 단추보다 조금 넓게(사방 4px) 둘러 단추 글자를 가리지 않게 한다
      const ring = btn
        ? `<span class="shot__ring" style="--x:${pct(btn.x - 4, w)};--y:${pct(btn.y - 4, h)};--w:${pct(btn.w + 8, w)};--h:${pct(btn.h + 8, h)}" data-label="${esc(f.ring)}"></span>`
        : '';
      return `<figure class="shot" data-shot><div class="shot__pic"><img src="__BASE_PATH__img/install/${esc(shot.file_crop)}" width="${w}" height="${h}" alt="${esc(f.cap)}" loading="lazy" />${ring}</div><figcaption>${esc(f.cap)}</figcaption></figure>`;
    }).filter(Boolean);
    const reel = frames.length
      ? `<div class="shot-reel" data-shot-reel data-count="${frames.length}">${frames.join('')}${frames.length > 1 ? `<div class="shot-reel__dots" role="group" aria-label="${s.title} 화면 고르기">${frames.map((_, k) => `<button type="button" aria-pressed="${k === 0}" aria-label="${k + 1}번째 화면" data-shot-dot="${k}"><span class="t-mono">${k + 1}</span></button>`).join('')}</div>` : ''}</div>`
      : '';
    return `
          <div class="install__step" role="tabpanel" id="inst-${s.id}" aria-labelledby="inst-tab-${s.id}"${i === 0 ? '' : ' hidden'}>
            ${reel}
            <div class="install__panel"><h4>${i + 1}. ${s.title}</h4>${s.body}<p class="install__why">${s.why}</p></div>
          </div>`;
  }).join('');
  const meta = capturedWith ? `<p class="install__meta">실제 화면 촬영: ${esc(capturedWith)}. 브라우저·Windows 버전에 따라 문구가 조금 다를 수 있어요.</p>` : '';
  return `
        <div class="install" data-reveal data-install>
          <div class="install__head">
            <p class="group__k"><svg class="ico" aria-hidden="true"><use href="#i-shield"/></svg>설치 네 단계</p>
            <h3 class="group__title">무엇을 눌러야 하는지 실제 화면으로.</h3>
            ${meta}
          </div>
          <div class="install__body">
            <ol class="install__list" role="tablist" aria-label="설치 단계">${list}
            </ol>
            <div class="install__view">${views}
            </div>
          </div>
        </div>`;
}

/** 기능 전체 페이지의 교실 도구 목록 — 체험 목록과 같은 이름·설명을 쓴다. */
function featureTools() {
  return CLASSROOM_GROUPS.map((group) => `
      <section class="feat-group" id="tools-${esc(group.id)}">
        <h3 class="feat-group__title">${esc(group.name)}</h3>
        <p class="feat-group__lead">${esc(group.lead)}</p>
        <ul class="feat-list">${group.tools.map((tool) => `
          <li><a href="__BASE_PATH__#cls-${esc(group.id)}"><img src="__BASE_PATH__img/demo/${esc(tool.id)}.webp" width="${tool.w}" height="${tool.h}" alt="" loading="lazy" /><b>${esc(tool.name)}</b><span>${esc(tool.line)}</span></a></li>`).join('')}
        </ul>
      </section>`).join('\n');
}

/** partials/ 폴더의 공용 조각(아이콘 묶음 · 머리 · 바닥)을 <!--PARTIAL:이름--> 자리에 넣는다. */
function partials() {
  const dir = path.join(landingRoot, 'partials');
  /** @type {Record<string, string>} */
  const out = {};
  for (const file of fs.readdirSync(dir)) {
    if (file.endsWith('.html')) out[`<!--PARTIAL:${file.slice(0, -5)}-->`] = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd();
  }
  return out;
}

export function renderHomeMarkup() {
  return {
    ...partials(),
    '<!--FEATURE_TOOLS-->': featureTools(),
    '<!--THEME_SWATCHES-->': themeSwatches() + themeData(),
    '<!--FONT_CHIPS-->': fontChips(),
    '<!--TOOLKIT_SWATCHES-->': toolkitSwatches(),
    '<!--CLASSROOM_GROUPS-->': classroomGroups(),
    '<!--INSTALL_STEPS-->': installSteps(),
  };
}
