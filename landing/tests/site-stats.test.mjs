// 홈페이지 방문 통계(site-stats.js) 시험: 보내는 값의 범위, 거부 신호, 시행일 전 미전송, 처리방침과의 일치를 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  COLLECT_FROM, ENDPOINT, SITE_HOST, classifyDownload, deviceType, initSiteStats, isCollecting, normalizePath,
  payload, placementOf, referrerHost, shouldSkip, utmParams, visitId,
} from '../src/boot/site-stats.js';

const landingRoot = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(landingRoot + rel, 'utf8');
const BASE = '/Tidy-Task-Local/';
const TOKEN = 'phc_' + 'a'.repeat(40);

test('경로는 홈페이지 기준 경로를 떼고, 다른 저장소 주소·없는 주소는 묶는다', () => {
  assert.equal(normalizePath('/Tidy-Task-Local/', BASE), '/');
  assert.equal(normalizePath('/Tidy-Task-Local', BASE), '/');
  assert.equal(normalizePath('/Tidy-Task-Local/index.html', BASE), '/');
  assert.equal(normalizePath('/Tidy-Task-Local/guides/install-update', BASE), '/guides/install-update/');
  assert.equal(normalizePath('/Tidy-Task-Local//privacy/', BASE), '/privacy/');
  assert.equal(normalizePath('/other-repo/', BASE), 'other');
  assert.equal(normalizePath('/Tidy-Task-Local/아무거나', BASE, true), '/404');
});

test('유입 경로는 호스트 이름만 보내고, 같은 github.io의 다른 저장소는 외부로 본다', () => {
  assert.equal(referrerHost('', BASE), 'direct');
  assert.equal(referrerHost('not a url', BASE), 'direct');
  assert.equal(referrerHost('https://djqanrudgns12.github.io/Tidy-Task-Local/features/?q=1', BASE), 'internal');
  assert.equal(referrerHost('https://djqanrudgns12.github.io/architecture-agent-archive/', BASE), 'djqanrudgns12.github.io');
  assert.equal(referrerHost('https://search.naver.com/search.naver?query=비밀', BASE), 'search.naver.com');
});

test('utm 값은 허용 문자 64자까지만, 구분자 |와 공백·기호는 남기지 않는다', () => {
  assert.deepEqual(utmParams('?utm_source=Kakao&utm_medium=social|x&utm_campaign=겨울 방학&other=1'),
    { utm_source: 'kakao', utm_medium: 'socialx', utm_campaign: '겨울-방학' });
  assert.equal(utmParams('?utm_campaign=' + 'a'.repeat(100)).utm_campaign.length, 64);
  assert.deepEqual(utmParams('?utm_source=%40%40'), {});
});

test('기기 구분', () => {
  assert.equal(deviceType('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0), 'desktop');
  assert.equal(deviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile', 5), 'mobile');
  assert.equal(deviceType('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), 'tablet');
  assert.equal(deviceType('', 0), 'unknown');
});

test('로봇·자동화·DNT·GPC는 보내지 않는다', () => {
  assert.equal(shouldSkip({ userAgent: 'Mozilla/5.0 Chrome/120' }), false);
  for (const nav of [{ webdriver: true }, { userAgent: 'Googlebot/2.1' }, { userAgent: 'HeadlessChrome' }, { doNotTrack: '1' }, { globalPrivacyControl: true }]) {
    assert.equal(shouldSkip(nav), true, JSON.stringify(nav));
  }
  assert.equal(shouldSkip({}, { doNotTrack: '1' }), true);
});

test('내려받기 분류는 누른 순간의 실제 주소에서 버전을 읽는다', () => {
  assert.deepEqual(classifyDownload('https://github.com/djqanrudgns12/Tidy-Task-Local/releases/download/v6.1.1/Tidy.Task_6.1.1_x64-setup.exe', 'exe'), { target: 'win-exe', release: '6.1.1' });
  assert.deepEqual(classifyDownload('https://github.com/djqanrudgns12/Tidy-Task-Local/releases/latest', 'exe'), { target: 'win-exe', release: null });
  assert.deepEqual(classifyDownload('https://github.com/djqanrudgns12/Tidy-Task-Local/releases', null), { target: 'releases', release: null });
  assert.deepEqual(classifyDownload('https://apps.microsoft.com/detail/abc', null), { target: 'win-store', release: null });
  assert.equal(classifyDownload('https://github.com/djqanrudgns12/screen-ink/releases', null), null);
  assert.equal(classifyDownload('https://djqanrudgns12.github.io/Tidy-Task-Local/features/', null), null);
});

test('단추 위치', () => {
  const el = (hits) => ({ closest: (sel) => hits[sel] ?? null });
  assert.equal(placementOf(el({ '[data-nav], [data-nav-drawer]': {} })), 'nav');
  assert.equal(placementOf(el({ 'footer.site-foot, body > footer': {} })), 'footer');
  assert.equal(placementOf(el({ 'section[id]': { id: 'top' } })), 'hero');
  assert.equal(placementOf(el({ 'section[id]': { id: 'download' } })), 'guide');
  assert.equal(placementOf(el({ 'section[id]': { id: 'desk' }, main: {} })), 'body');
  assert.equal(placementOf(null), 'other');
});

test('방문 ID는 탭 저장소에서만 재사용하고, 저장소가 막혀도 동작한다', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const id = visitId(storage, globalThis.crypto);
  assert.match(id, /^site-[A-Za-z0-9]{20}$/);
  assert.equal(visitId(storage, globalThis.crypto), id);
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.match(visitId(broken, globalThis.crypto), /^site-[A-Za-z0-9]{20}$/);
});

test('보내는 본문은 IP·위치 추정·프로필을 항상 끄고 운영 환경으로 표시한다', () => {
  const body = JSON.parse(payload(TOKEN, 'site_pageview', 'site-x', { path: '/', $ip: '1.2.3.4', environment: 'test' }));
  assert.equal(body.api_key, TOKEN);
  const p = body.batch[0].properties;
  assert.equal(p.$ip, '0.0.0.0'); assert.equal(p.$geoip_disable, true); assert.equal(p.$process_person_profile, false);
  assert.equal(p.environment, 'production');
  assert.equal(ENDPOINT, 'https://us.i.posthog.com/batch/');
});

test('토큰이 없거나 형식이 틀리거나 시행일 전이면 보내지 않는다', () => {
  const after = Date.parse(COLLECT_FROM);
  assert.equal(isCollecting(TOKEN, after), true);
  assert.equal(isCollecting(TOKEN, after - 1), false);
  assert.equal(isCollecting('', after), false);
  assert.equal(isCollecting(undefined, after), false);
  assert.equal(isCollecting('phx_personal_key_should_not_be_here_000', after), false);
});

function fakeWindow({ host = SITE_HOST, nav = {} } = {}) {
  const sent = [];
  const listeners = {};
  const win = {
    location: { hostname: host, pathname: '/Tidy-Task-Local/features/', search: '?utm_source=blog' },
    navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120', maxTouchPoints: 0, sendBeacon: (url, blob) => { sent.push({ url, blob }); return true; }, ...nav },
    document: { referrer: 'https://www.google.com/', querySelector: () => null, addEventListener: (type, fn) => { listeners[type] = fn; } },
    sessionStorage: null,
    crypto: globalThis.crypto,
  };
  return { win, sent, listeners };
}

test('실제 공식 주소·시행일 이후에만 조회를 보내고, 단추 누름을 분류해 보낸다', async () => {
  const realNow = Date.now;
  Date.now = () => Date.parse(COLLECT_FROM) + 1000;
  try {
    const { win, sent, listeners } = fakeWindow();
    assert.equal(initSiteStats({ win, token: TOKEN, base: BASE }), true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, ENDPOINT);
    assert.equal(sent[0].blob.type, 'text/plain');   // 사전 요청 없는 단순 요청
    const view = JSON.parse(await sent[0].blob.text()).batch[0];
    assert.equal(view.event, 'site_pageview');
    assert.deepEqual({ ...view.properties, $ip: undefined, $geoip_disable: undefined, $process_person_profile: undefined, $lib: undefined, environment: undefined },
      { path: '/features/', referrer_host: 'www.google.com', device: 'desktop', utm_source: 'blog', $ip: undefined, $geoip_disable: undefined, $process_person_profile: undefined, $lib: undefined, environment: undefined });
    const link = {
      href: 'https://github.com/djqanrudgns12/Tidy-Task-Local/releases/download/v6.1.1/Tidy.Task_6.1.1_x64-setup.exe',
      getAttribute: () => 'exe',
      closest: (sel) => (sel === 'a[href]' ? link : sel === '[data-nav], [data-nav-drawer]' ? {} : null),
    };
    listeners.click({ type: 'click', target: link });
    const click = JSON.parse(await sent[1].blob.text()).batch[0];
    assert.equal(click.event, 'site_download_click');
    assert.equal(click.distinct_id, view.distinct_id);
    assert.deepEqual([click.properties.target, click.properties.placement, click.properties.release], ['win-exe', 'nav', '6.1.1']);
    listeners.click({ type: 'click', target: { closest: () => null } });   // 링크가 아닌 곳은 보내지 않음
    assert.equal(sent.length, 2);

    // 다른 주소(로컬 미리보기)·거부 신호·시행일 전에는 아무것도 보내지 않는다.
    const local = fakeWindow({ host: 'localhost' });
    assert.equal(initSiteStats({ win: local.win, token: TOKEN, base: BASE }), false);
    const dnt = fakeWindow({ nav: { doNotTrack: '1' } });
    assert.equal(initSiteStats({ win: dnt.win, token: TOKEN, base: BASE }), false);
    assert.equal(local.sent.length + dnt.sent.length, 0);
    Date.now = () => Date.parse(COLLECT_FROM) - 1000;
    const early = fakeWindow();
    assert.equal(initSiteStats({ win: early.win, token: TOKEN, base: BASE }), false);
    assert.equal(early.sent.length, 0);
  } finally {
    Date.now = realNow;
  }
});

test('처리방침 시행일과 수집 시작 시각이 같고, 처리방침이 실제 수집 항목을 적고 있다', () => {
  const policy = read('privacy/index.html');
  const d = new Date(Date.parse(COLLECT_FROM) + 9 * 3600_000);
  const ko = `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
  assert.match(policy, new RegExp(`<strong>시행일:</strong> ${ko}`));
  assert.match(policy, new RegExp(`이 개인정보 처리방침은 <strong>${ko}</strong>부터 적용됩니다`));
  for (const item of ['임시 방문 ID', '페이지의 경로', 'utm_source', '기기 종류', '내려받기 단추', 'sessionStorage', 'Do Not Track', 'Global Privacy Control', 'us.i.posthog.com']) {
    assert.ok(policy.includes(item), `처리방침에 없음: ${item}`);
  }
  assert.doesNotMatch(policy.replace(/개정 전 제16조는[^<]*/, ''), /방문자 추적 스크립트를 사용하지 않습니다/);
});

test('모든 페이지 진입점이 방문 통계를 켜고, 수집 코드는 쿠키·localStorage를 쓰지 않는다', () => {
  for (const entry of ['src/main.js', 'src/subpage.js']) assert.match(read(entry), /initSiteStats\(\)/, entry);
  const code = read('src/boot/site-stats.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /document\.cookie|localStorage/);
  for (const rel of ['index.html', 'partials/site-foot.html']) assert.doesNotMatch(read(rel), /추적 스크립트를 쓰지 않습니다|추적 스크립트나 쿠키가 없어요/, rel);
});
