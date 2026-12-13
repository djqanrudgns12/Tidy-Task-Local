import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareVersions, isValidExeUrl, parseReleasePayload, sanitizeReleaseNotes, formatSize,
  formatKoDate, detectClientEnv, resolveLatestRelease, initReleaseLinks,
} from '../src/boot/release-links.js';

const url = (v = '6.1.2') => 'https://github.com/djqanrudgns12/Tidy-Task-Local/releases/download/v' + v + '/Tidy.Task_' + v + '_x64-setup.exe';
const hash = 'ab'.repeat(32);
function payload(v = '6.1.2') {
  return {
    tag_name: 'v' + v, published_at: '2026-12-10T16:00:00Z',
    body: '# 변경\n* **수정** [설명](https://example.org)\n<img onerror=alert(1)>안전\n1\n2\n3\n4\n5\n6',
    assets: [{ browser_download_url: url(v), size: 95439336, state: 'uploaded', digest: 'sha256:' + hash }],
  };
}
const snapshot = parseReleasePayload(payload('6.1.1'));
const now = 1800000000000;
function memory() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
const ok = version => async () => Response.json(payload(version));

test('버전 비교는 자릿수와 v 접두사를 처리한다', () => {
  assert.ok(compareVersions('6.1.10', '6.1.2') > 0);
  assert.ok(compareVersions('6.1.2', '6.1.1') > 0);
  assert.equal(compareVersions('v6.1.2', '6.1.2'), 0);
  assert.ok(compareVersions('6.10.2', '7.0.0') < 0);
});

test('공식 저장소의 정확한 태그·파일명 조합만 허용한다', () => {
  assert.equal(isValidExeUrl(url()), true);
  for (const bad of [
    url().replace('https:', 'http:'), url().replace('github.com', 'github.com.example.org'),
    url().replace('github.com', 'user@github.com'), url().replace('v6.1.2', 'v6.1.3'),
    url().replace('/download/', '/other/../download/'), url().replace('/download/', '/x/%2e%2e/download/'),
    url() + '?x', url() + '#test', url() + '.zip', 'invalid', null,
  ]) assert.equal(isValidExeUrl(bad), false, String(bad));
});

test('업로드 상태·용량·공개 여부·태그가 잘못된 릴리스를 거른다', () => {
  const data = payload();
  for (const change of [{ draft: true }, { prerelease: true }, { tag_name: 'v6.1.3' }, { assets: [] }]) {
    assert.equal(parseReleasePayload({ ...data, ...change }), null);
  }
  for (const change of [{ state: 'new' }, { size: 1_000_000 }, { size: 0 }, { size: '2000000' }]) {
    assert.equal(parseReleasePayload({ ...data, assets: [{ ...data.assets[0], ...change }] }), null);
  }
  data.assets.unshift({ state: 'uploaded', browser_download_url: 'latest.json' });
  const release = parseReleasePayload(data);
  assert.equal(release.sha256, hash);
  assert.equal(release.url, url());
  assert.deepEqual(release.notes, ['변경', '수정 설명', '안전', '1', '2', '3', '4', '5']);
  assert.deepEqual(sanitizeReleaseNotes('<script>alert(1)</script>\n\n`코드`'), ['alert(1)', '코드']);
  assert.equal(formatSize(95439336), '95.4 MB');
  assert.equal(formatKoDate(data.published_at), '2026. 12. 11.');
  assert.equal(formatKoDate('bad'), '');
});

test('30분 이내 캐시는 조회를 생략하고 만료 시 API만 다시 조회한다', async () => {
  const storage = memory();
  const calls = [];
  const fetchImpl = async endpoint => { calls.push(endpoint); return Response.json(payload()); };
  for (const offset of [0, 1799999, 1800000]) {
    const result = await resolveLatestRelease({ storage, fetchImpl, now: now + offset });
    assert.equal(result.version, '6.1.2');
    assert.equal(calls.length, offset < 1800000 ? 1 : 2);
  }
  assert.deepEqual([...new Set(calls)], ['https://api.github.com/repos/djqanrudgns12/Tidy-Task-Local/releases/latest']);
});

for (const status of [403, 429]) test(status + ' 제한 해제 시각까지 요청을 차단한다', async () => {
  const storage = memory();
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response(null, { status, headers: { 'x-ratelimit-reset': String(now / 1000 + 60) } });
  };
  for (const offset of [0, 59999, 60000]) {
    const result = await resolveLatestRelease({ snapshot, now: now + offset, storage, fetchImpl });
    assert.equal(result.version, '6.1.1');
    assert.equal(calls, offset < 60000 ? 1 : 2);
  }
});

test('4초에 요청을 중단하고 30일 이내 캐시 또는 스냅샷을 사용한다', async t => {
  const storage = memory();
  await resolveLatestRelease({ storage, now, fetchImpl: ok('6.1.2') });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const [days, expected] of [[29, '6.1.2'], [30, '6.1.1']]) {
    let request;
    const fetchImpl = (_, { signal }) => new Promise((_, reject) => {
      request = signal;
      signal.addEventListener('abort', () => reject(signal.reason));
    });
    const pending = resolveLatestRelease({ storage, snapshot, now: now + days * 86400000, fetchImpl });
    t.mock.timers.tick(3999);
    assert.equal(request.aborted, false);
    t.mock.timers.tick(1);
    assert.equal(request.aborted, true);
    assert.equal((await pending).version, expected);
  }
});

test('저장소 접근·쓰기가 차단되어도 조회하고 오프라인이면 HTML 링크를 유지한다', async () => {
  const fail = () => { throw new Error('SecurityError'); };
  const storage = { getItem: fail, setItem: fail };
  assert.equal((await resolveLatestRelease({ storage, fetchImpl: ok('6.1.2') })).version, '6.1.2');
  assert.equal(await resolveLatestRelease({ storage, fetchImpl: fail }), null);
});

test('낮은 API 버전으로 캐시와 스냅샷을 덮어쓰지 않는다', async () => {
  const storage = memory();
  await resolveLatestRelease({ storage, now, fetchImpl: ok('6.1.2') });
  const options = { storage, now: now + 1800000, fetchImpl: ok('6.1.0') };
  assert.equal((await resolveLatestRelease(options)).version, '6.1.2');
  const newer = parseReleasePayload(payload('6.1.10'));
  assert.equal((await resolveLatestRelease({ ...options, snapshot: newer })).version, '6.1.10');
  assert.equal((await resolveLatestRelease({ ...options, fetchImpl: async () => new Response(null, { status: 500 }) })).version, '6.1.2');
});

test('카카오톡과 터치 지원 iPadOS를 데스크톱보다 먼저 식별한다', () => {
  for (const [userAgent, maxTouchPoints, expected] of [
    ['Windows NT 10.0', 0, 'win'], ['Macintosh', 0, 'mac'], ['Macintosh', 5, 'handheld'],
    ['Android', 3, 'handheld'], ['iPhone KAKAOTALK', 4, 'kakao'],
  ]) assert.equal(detectClientEnv({ userAgent, maxTouchPoints }), expected);
});

test('다운로드 링크와 해시·노트는 검증된 값과 텍스트로 바인딩한다', async t => {
  t.mock.method(globalThis, 'fetch', ok('6.1.2'));
  const link = new EventTarget();
  const digest = {};
  const list = { replaceChildren(...items) { this.items = items; } };
  const nodes = { '[data-dl="exe"]': [link], '[data-rel-sha256]': [digest], '[data-rel-notes]': [list] };
  const doc = Object.assign(new EventTarget(), {
    defaultView: { navigator: { userAgent: 'Windows' }, CustomEvent },
    documentElement: { dataset: {} }, querySelectorAll: key => nodes[key] ?? [], createElement: () => ({}),
  });
  let message;
  doc.addEventListener('tidy:download-start', event => { message = event.detail.message; });
  await initReleaseLinks(doc);
  assert.equal(link.href, url());
  assert.equal(digest.textContent, hash);
  assert.equal(list.items[2].textContent, '안전');
  link.dispatchEvent(new Event('click'));
  assert.equal(message, '곧 다운로드가 시작돼요');
});
