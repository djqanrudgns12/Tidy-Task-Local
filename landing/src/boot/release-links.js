export const RELEASE_API = 'https://api.github.com/repos/djqanrudgns12/Tidy-Task-Local/releases/latest';
const CACHE = 'tidy:release:v1';
const RESET = 'tidy:release:reset';
const FRESH = 30 * 60_000;
const STALE = 30 * 86400_000;

// Node에서도 스냅샷을 처음 생성할 때 같은 검증기를 불러올 수 있어야 한다.
const snapshots = import.meta.env
  ? import.meta.glob('../generated/release-snapshot.json', { eager: true, import: 'default' })
  : {};
const bundled = Object.values(snapshots)[0];

export function compareVersions(a, b) {
  const parts = v => v.replace(/^v/, '').split('.').map(Number);
  const right = parts(b);
  for (const [i, value] of parts(a).entries()) {
    if (value !== right[i]) return Math.sign(value - right[i]);
  }
  return 0;
}

function exeVersion(raw) {
  try {
    const url = new URL(raw);
    // URL 파서가 정규화한 상위 경로, 사용자 정보, 쿼리 등도 거부한다.
    if (url.protocol !== 'https:' || url.host !== 'github.com' ||
        raw !== 'https://github.com' + url.pathname) return null;
    return /^\/djqanrudgns12\/Tidy-Task-Local\/releases\/download\/v(\d+\.\d+\.\d+)\/Tidy\.Task_\1_x64-setup\.exe$/.exec(url.pathname)?.[1] ?? null;
  } catch { return null; }
}

export function isValidExeUrl(url) {
  return exeVersion(url) !== null;
}

export function sanitizeReleaseNotes(body) {
  if (typeof body !== 'string') return [];
  return body.split(/\r?\n/).map(line => line
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '').replace(/[#*`]/g, '')
    .replace(/^\s*[-+>]\s+/, '').trim()).filter(line => line && !/^[-_=]{3,}$/.test(line)).slice(0, 8);
}

export function formatSize(bytes) {
  return Number.isFinite(bytes) && bytes > 0 ? (bytes / 1e6).toFixed(1) + ' MB' : '';
}

export function formatKoDate(date) {
  return Number.isFinite(Date.parse(date))
    ? new Date(date).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' }) : '';
}

// 저장소에서 읽은 값도 네트워크 응답과 같은 기준으로 다시 검사한다.
export function normalizeRelease(value) {
  const version = exeVersion(value?.url);
  if (!version || version !== value.version || !Number.isSafeInteger(value.size) || value.size <= 1_000_000) return null;
  const date = typeof value.date === 'string' ? value.date : '';
  return {
    version, tag: 'v' + version, url: value.url, size: value.size, sizeLabel: formatSize(value.size),
    date, dateLabel: formatKoDate(date),
    sha256: typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(value.sha256) ? value.sha256 : '',
    notes: Array.isArray(value.notes) ? sanitizeReleaseNotes(value.notes.filter(n => typeof n === 'string').join('\n')) : [],
  };
}

export function parseReleasePayload(data) {
  if (!data || data.draft || data.prerelease || typeof data.tag_name !== 'string' || !Array.isArray(data.assets)) return null;
  for (const asset of data.assets) {
    if (asset?.state !== 'uploaded') continue;
    const release = normalizeRelease({
      version: data.tag_name.slice(1), url: asset.browser_download_url,
      size: asset.size, date: data.published_at, notes: [data.body],
      sha256: /^sha256:[a-f0-9]{64}$/i.test(asset.digest) ? asset.digest.slice(7) : '',
    });
    if (release && release.tag === data.tag_name) return release;
  }
  return null;
}

export async function resolveLatestRelease({
  snapshot = bundled, storage, fetchImpl = globalThis.fetch, now = Date.now(), onInitial,
} = {}) {
  let best = normalizeRelease(snapshot);
  let fresh = false;
  let reset = 0;
  try {
    if (storage === undefined) storage = globalThis.localStorage;
    reset = Number(storage?.getItem(RESET));
    const cached = JSON.parse(storage?.getItem(CACHE) ?? 'null');
    const age = now - cached?.time;
    const saved = normalizeRelease(cached?.release);
    if (saved && age >= 0 && age < STALE && (!best || compareVersions(saved.version, best.version) >= 0)) {
      best = saved;
      fresh = age < FRESH;
    }
  } catch { /* 사생활 보호 모드 또는 손상된 캐시 */ }
  if (best) onInitial?.(best);
  if (fresh || reset > now) return best;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetchImpl(RELEASE_API, { signal: controller.signal });
    if ([403, 429].includes(response.status)) {
      const until = Number(response.headers.get('x-ratelimit-reset')) * 1000;
      storage?.setItem(RESET, String(until > now ? until : now + FRESH));
    } else if (response.ok) {
      const release = parseReleasePayload(await response.json());
      if (release && (!best || compareVersions(release.version, best.version) >= 0)) {
        best = release;
        storage?.setItem(CACHE, JSON.stringify({ time: now, release }));
      }
    }
  } catch { /* 오프라인, 시간 초과, 저장 공간 부족 시 검증된 최신값을 유지한다. */ }
  finally { clearTimeout(timer); }
  return best;
}

export function detectClientEnv(nav) {
  const ua = nav.userAgent || '';
  if (/KAKAOTALK/i.test(ua)) return 'kakao';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1)) return 'handheld';
  const platform = nav.userAgentData?.platform || nav.platform || ua;
  if (/^Win|Windows/i.test(platform)) return 'win';
  return /Mac/i.test(platform) ? 'mac' : 'handheld';
}

export function initReleaseLinks(doc = document) {
  const win = doc.defaultView || window;
  const nav = win.navigator;
  doc.documentElement.dataset.client = detectClientEnv(nav);
  const each = (selector, fn) => doc.querySelectorAll(selector).forEach(fn);
  let current;
  function render(release) {
    if (!release || current === release) return;
    current = release;
    each('[data-dl="exe"]', link => {
      link.href = release.url;
      link.title = 'Tidy Task ' + release.tag + ' 다운로드 (' + release.sizeLabel + ')';
    });
    for (const [name, value] of Object.entries({
      version: release.tag, size: release.sizeLabel, date: release.dateLabel, sha256: release.sha256,
    })) each('[data-rel-' + name + ']', el => { el.textContent = value; });
    // 파일 확인 명령에 보여 줄 실제 설치 파일 이름(버전마다 바뀐다)
    each('[data-rel-file]', el => { el.textContent = release.url.split('/').pop(); });
    each('[data-rel-notes]', list => list.replaceChildren(...release.notes.map(note => {
      const item = doc.createElement('li');
      item.textContent = note;
      return item;
    })));
    each('[data-copy-hash], [data-copy-sha256]', button => { button.hidden = !release.sha256; });
  }

  each('[data-dl="exe"]', link => link.addEventListener('click', () => {
    if (isValidExeUrl(link.href)) doc.dispatchEvent(new win.CustomEvent('tidy:download-start', {
      bubbles: true, detail: { message: '곧 다운로드가 시작돼요', url: link.href },
    }));
  }));
  each('[data-share-link], [data-copy-email], [data-copy-hash], [data-copy-sha256]', button => {
    const original = [...button.childNodes];
    let timer;
    button.addEventListener('click', async event => {
      event.preventDefault();
      let text;
      if (button.hasAttribute('data-share-link')) {
        text = win.location.href;
        if (nav.share) {
          try { await nav.share({ title: 'Tidy Task', url: text }); return; }
          catch (error) { if (error.name === 'AbortError') return; }
        }
      } else if (button.hasAttribute('data-copy-email')) {
        text = 'dhrcjswh29@gmail.com';
      } else if (current?.sha256) {
        text = "Get-FileHash -Algorithm SHA256 '.\\" + current.url.split('/').pop() + "'";
      } else return;
      try {
        await nav.clipboard.writeText(text);
        button.textContent = '복사됨 ✓';
      } catch { button.textContent = '복사 실패'; }
      clearTimeout(timer);
      timer = setTimeout(() => button.replaceChildren(...original), 1800);
    });
  });
  return resolveLatestRelease({ onInitial: render }).then(result => { render(result); return result; });
}
