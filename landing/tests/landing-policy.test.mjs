// 랜딩 v3 정책 시험: 사용자 결정(2026-12-14)과 "AI 슬롭 걷어내기" 원칙이 소스에서 지켜지는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const landingRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = path.resolve(landingRoot, '..');
const read = (rel) => fs.readFileSync(path.join(landingRoot, rel), 'utf8');

const PAGES = [
  'index.html', '404.html', 'privacy/index.html', 'features/index.html', 'guides/index.html',
  'guides/memo-dday/index.html', 'guides/classroom-toolkit/index.html', 'guides/install-update/index.html',
  'guides/troubleshooting/index.html',
  'guides/class-timer/index.html', 'guides/random-picker/index.html', 'guides/seating-chart/index.html', 'guides/class-vote/index.html',
];

function walk(dir, exts) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((x) => e.name.endsWith(x))) out.push(full);
  }
  return out;
}

test('움직임 줄이기 분기가 없다(OS 설정 · 페이지 스위치 모두 기각)', () => {
  const files = [...walk(path.join(landingRoot, 'src'), ['.js', '.css', '.svelte']), ...PAGES.map((p) => path.join(landingRoot, p))]
    .filter((f) => !f.includes(`${path.sep}generated${path.sep}`));
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /prefers-reduced-motion/, `움직임 줄이기 분기: ${path.relative(landingRoot, f)}`);
    assert.doesNotMatch(text, /data-motion/, `움직임 스위치 흔적: ${path.relative(landingRoot, f)}`);
  }
});

test('페이지 문구에 그림 문자(이모지)를 쓰지 않는다', () => {
  // 아이콘은 SVG로 그린다. 그림 문자는 글꼴마다 모양이 달라 "AI가 만든 페이지" 같은 인상을 준다.
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;
  for (const rel of [...PAGES, ...fs.readdirSync(path.join(landingRoot, 'partials')).map((f) => `partials/${f}`)]) {
    const text = read(rel).replace(/<script[\s\S]*?<\/script>/g, '');
    const hit = text.match(emoji);
    assert.equal(hit, null, `${rel}: 그림 문자 ${hit?.[0]}`);
  }
});

test('모든 페이지가 공식 앱 아이콘을 쓴다', () => {
  assert.ok(fs.existsSync(path.join(landingRoot, 'public/favicon.ico')));
  const officialIco = fs.readFileSync(path.join(repoRoot, 'src-tauri/icons/icon.ico'));
  assert.ok(fs.readFileSync(path.join(landingRoot, 'public/favicon.ico')).equals(officialIco), 'favicon.ico가 앱 공식 아이콘과 다름');
  for (const rel of PAGES) {
    const html = read(rel);
    assert.ok(/favicon\.ico|PARTIAL:head-icons/.test(html), `${rel}: 공식 아이콘 연결 없음`);
    assert.doesNotMatch(html, /favicon\.svg/, `${rel}: 예전 Vite 기본 아이콘`);
  }
});

test('모둠원 뽑기 무대 이름은 앱과 같은 "북극 분열"이다', () => {
  for (const rel of PAGES) assert.doesNotMatch(read(rel), /빙하 갈라지기/, rel);
  const releaseNews = fs.readFileSync(path.join(repoRoot, 'src/components/ReleaseNews.svelte'), 'utf8');
  assert.doesNotMatch(releaseNews, /빙하 갈라지기/);
  const picker = fs.readFileSync(path.join(repoRoot, 'src/components/group-picker/GroupPickerApp.svelte'), 'utf8');
  assert.match(picker, /label: '북극 분열'/);
});

test('설치 안내는 실제 촬영한 화면과 문구를 따른다', () => {
  const manifest = JSON.parse(read('content/install-capture/manifest.json'));
  for (const shot of manifest.filter((s) => s.file_crop)) {
    assert.ok(fs.existsSync(path.join(landingRoot, 'public/img/install', shot.file_crop)), `촬영 그림 없음: ${shot.file_crop}`);
  }
  // Edge 159의 실제 단추 이름은 "그래도 계속"이다(예전 문구 "그래도 유지"는 화면에 없음)
  const anyway = manifest.find((s) => s.id === 'edge-keep-anyway');
  assert.ok(anyway.buttons.some((b) => b.label === '그래도 계속'));
  for (const rel of [...PAGES, 'src/boot/header-nav.js', 'partials/site-foot.html']) {
    assert.doesNotMatch(read(rel), /그래도 유지/, rel);
  }
});

test('체험판 분기는 web-demo 모드에서만 살아난다', () => {
  const main = fs.readFileSync(path.join(repoRoot, 'src/main.js'), 'utf8');
  assert.match(main, /import\.meta\.env\.MODE === "web-demo" && !isTauri\(\)/);
  assert.match(main, /await import\("\.\/demo\/webDemo\.js"\)/);
});

test('교실 도구 안내의 FAQ 구조화 데이터가 화면의 질문·답과 같다', () => {
  const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  for (const slug of ['class-timer', 'random-picker', 'seating-chart', 'class-vote']) {
    const html = read(`guides/${slug}/index.html`);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const faq = ld['@graph'].find((node) => node['@type'] === 'FAQPage').mainEntity
      .map((q) => [q.name, q.acceptedAnswer.text]);
    const shown = [...html.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)]
      .map((m) => [plain(m[1]), plain(m[2])]);
    assert.deepEqual(faq, shown, slug);
    assert.match(html, new RegExp(`<link rel="canonical" href="__SITE_URL__guides/${slug}/" />`), slug);
  }
});

test('맨 위 소개 영상은 재생 단추를 누르기 전에 YouTube에 연결하지 않는다', () => {
  // 이 홈페이지는 "추적 없음"을 약속한다. 포스터는 자체 호스팅하고, 플레이어는 누른 뒤에만 넣는다.
  const html = read('index.html');
  assert.doesNotMatch(html, /<iframe/i, '첫 HTML에 iframe이 있으면 열자마자 YouTube에 연결됨');
  assert.doesNotMatch(html, /ytimg\.com|youtube\.com\/(?:embed|iframe_api)/, 'YouTube 그림·플레이어를 첫 HTML에서 부름');
  const poster = html.match(/class="film__poster" src="__BASE_PATH__(img\/film\/[^"]+)"/);
  assert.ok(poster && fs.existsSync(path.join(landingRoot, 'public', poster[1])), '자체 호스팅 포스터 없음');
  // 주석의 설명 문구가 아니라 실제 코드만 본다
  const film = read('src/home/film.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.match(film, /https:\/\/www\.youtube-nocookie\.com/, '개인정보 보호 강화 모드 주소가 아님');
  assert.doesNotMatch(film, /iframe_api|www\.youtube\.com/, 'youtube.com 스크립트를 부르면 그 쿠키가 실린 요청이 생김');
  // 목차의 무대 이름도 앱과 같아야 한다(영상 설명의 옛 이름을 옮겨 적지 않기)
  assert.match(html, /모둠 열차 · 북극 분열 · 엘리베이터/);
});
