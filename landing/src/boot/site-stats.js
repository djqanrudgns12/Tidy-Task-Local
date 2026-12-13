// 공식 홈페이지 방문 통계(익명): 페이지 조회와 내려받기 단추 누름만 Tidy Task PostHog 프로젝트(615314)로 보낸다.
// 슉쇽 홈페이지(screen-ink site/assets/site-stats.js)와 같은 이벤트 계약을 쓰며, 집계는 Calentask "Tidy task 통계 → 홈페이지 유입".
// - 쿠키·localStorage를 쓰지 않는다. 방문 구분은 탭을 닫으면 사라지는 sessionStorage 임시 ID 하나뿐이다.
// - 주소의 쿼리·해시, 입력값, 화면 내용은 보내지 않는다. 유입 출처는 호스트 이름만, 캠페인은 utm_* 세 값만 보낸다.
// - 검색 로봇·자동화 브라우저, 추적 거부(DNT)·GPC 신호를 켠 브라우저는 아무것도 보내지 않는다.
// - IP 속성은 0.0.0.0으로 덮어쓰고 위치 추정(GeoIP)·사용자 프로필 생성을 끈다(앱 통계와 같은 설정).
// - 공개 Project token이 빌드에 없거나, 개인정보 처리방침 개정 시행일 전이면 아무것도 보내지 않는다.

export const ENDPOINT = 'https://us.i.posthog.com/batch/';
export const SITE_HOST = 'djqanrudgns12.github.io';
/** 개인정보 처리방침 제16조 개정 시행 시각. 처리방침 페이지의 시행일과 같아야 한다(landing-policy 시험이 확인). */
export const COLLECT_FROM = '2026-12-21T00:00:00+09:00';
const VISIT_KEY = 'tidy-site-visit';
const VISIT_RE = /^site-[A-Za-z0-9]{20}$/;
const TOKEN_RE = /^(phc_|ph_project_)[A-Za-z0-9_]{16,}$/;
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|yeti|daumoa|pingdom|uptime|monitor|phantom|puppeteer|playwright|selenium/i;
// 값은 문자·숫자·/_.:+- 64자 이하만 보낸다(슉쇽 프록시와 같은 허용 문자). '|'는 집계에서 utm 구분자로 쓰므로 들어오지 않는다.
const VALUE_RE = (() => {
  try { return new RegExp('^[\\p{L}\\p{N}/_.:+-]{1,64}$', 'u'); } catch { return /^[A-Za-z0-9/_.:+-]{1,64}$/; }
})();
// 시험(Node)에서는 import.meta.env가 없다. 빌드에서는 Vite가 객체로 바꿔 넣는다.
const ENV = import.meta.env || {};
const KNOWN_SECTIONS = { film: 'film', top: 'hero', install: 'install', finale: 'finale', download: 'guide' };

function clean(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return v && VALUE_RE.test(v) ? v : null;
}

/** 페이지 주소 → 집계용 경로(홈페이지 기준 경로를 뗀 값). 없는 주소는 '/404'로 묶어 아무 주소나 쌓이지 않게 한다. */
export function normalizePath(pathname, base, is404) {
  if (is404) return '/404';
  let p = typeof pathname === 'string' && pathname.startsWith('/') ? pathname : '/';
  p = p.replace(/\/index\.html$/, '/').replace(/\/{2,}/g, '/');
  const root = base.endsWith('/') ? base : base + '/';
  if (p === root.slice(0, -1)) p = '/';
  else if (p.startsWith(root)) p = '/' + p.slice(root.length);
  else return 'other';
  const last = p.slice(p.lastIndexOf('/') + 1);
  if (last && !last.includes('.')) p += '/';
  return clean(p) || 'other';
}

/** 들어온 곳: 없으면 'direct', 이 홈페이지 안이면 'internal', 그 밖에는 호스트 이름만. 같은 github.io의 다른 저장소 페이지는 외부로 본다. */
export function referrerHost(referrer, base) {
  if (!referrer) return 'direct';
  let url;
  try { url = new URL(referrer); } catch { return 'direct'; }
  const host = url.hostname.toLowerCase();
  if (!host) return 'direct';
  const root = base.endsWith('/') ? base : base + '/';
  if (host === SITE_HOST && (url.pathname === root.slice(0, -1) || url.pathname.startsWith(root))) return 'internal';
  return clean(host) || 'other';
}

function utmValue(raw) {
  if (typeof raw !== 'string') return null;
  let v = raw.trim().toLowerCase().replace(/\s+/g, '-');
  try { v = v.replace(new RegExp('[^\\p{L}\\p{N}/_.:+-]', 'gu'), ''); } catch { v = v.replace(/[^a-z0-9/_.:+-]/g, ''); }
  return clean(Array.from(v).slice(0, 64).join(''));
}

export function utmParams(search) {
  const out = {};
  let params;
  try { params = new URLSearchParams(search || ''); } catch { return out; }
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) {
    const v = utmValue(params.get(k));
    if (v) out[k] = v;
  }
  return out;
}

export function deviceType(ua, maxTouchPoints) {
  ua = ua || '';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return 'mobile';
  return ua ? 'desktop' : 'unknown';
}

/** 보내지 말아야 할 때 true: 자동화·로봇, 추적 거부(DNT), GPC. */
export function shouldSkip(nav = {}, win = {}) {
  if (nav.webdriver === true) return true;
  if (BOT_RE.test(nav.userAgent || '')) return true;
  if (nav.doNotTrack === '1' || nav.doNotTrack === 'yes' || win.doNotTrack === '1' || nav.msDoNotTrack === '1') return true;
  if (nav.globalPrivacyControl === true) return true;
  return false;
}

/**
 * 내려받기 링크면 { target, release }, 아니면 null.
 * release-links.js가 data-dl="exe" 주소를 최신 설치 파일로 바꾸므로, 누른 순간의 실제 주소에서 버전을 읽는다.
 */
export function classifyDownload(href, dl) {
  let url;
  try { url = new URL(href || ''); } catch { return null; }
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  if (host === 'apps.microsoft.com') return { target: 'win-store', release: null };
  if (host !== 'github.com' || !path.startsWith('/djqanrudgns12/Tidy-Task-Local/releases')) return dl === 'exe' ? { target: 'win-exe', release: null } : null;
  const exe = /\/releases\/download\/v(\d+\.\d+\.\d+)\/[^/]+\.(?:exe|msi)$/i.exec(path);
  if (exe) return { target: 'win-exe', release: exe[1] };
  if (dl === 'exe') return { target: 'win-exe', release: null };
  return { target: 'releases', release: null };
}

/** 단추가 놓인 곳: 상단 메뉴·바닥글·알려진 구역 이름, 그 밖의 본문은 'body'. */
export function placementOf(el) {
  if (!el || typeof el.closest !== 'function') return 'other';
  if (el.closest('[data-nav], [data-nav-drawer]')) return 'nav';
  if (el.closest('footer.site-foot, body > footer')) return 'footer';
  const section = el.closest('section[id]');
  if (section && KNOWN_SECTIONS[section.id]) return KNOWN_SECTIONS[section.id];
  if (el.closest('main')) return 'body';
  return 'other';
}

function randomId(cryptoObj) {
  let bytes = null;
  try { if (cryptoObj?.getRandomValues) bytes = cryptoObj.getRandomValues(new Uint8Array(20)); } catch { bytes = null; }
  let s = 'site-';
  for (let i = 0; i < 20; i++) s += ALNUM.charAt((bytes ? bytes[i] : Math.floor(Math.random() * 256)) % ALNUM.length);
  return s;
}

export function visitId(storage, cryptoObj) {
  try {
    const saved = storage?.getItem(VISIT_KEY);
    if (saved && VISIT_RE.test(saved)) return saved;
  } catch { /* 저장소를 막아 둔 브라우저: 이 페이지에서만 쓰는 ID */ }
  const id = randomId(cryptoObj);
  try { storage?.setItem(VISIT_KEY, id); } catch { /* 저장 안 돼도 그만 */ }
  return id;
}

/** PostHog batch 본문. 개인 식별·위치 추정을 끄는 속성을 항상 덮어쓴다. */
export function payload(token, event, distinctId, props) {
  const properties = { ...props, environment: 'production', $ip: '0.0.0.0', $geoip_disable: true, $process_person_profile: false, $lib: 'tidy-landing' };
  return JSON.stringify({ api_key: token, batch: [{ event, distinct_id: distinctId, properties }] });
}

export function isCollecting(token, now = Date.now()) {
  return TOKEN_RE.test(token || '') && now >= Date.parse(COLLECT_FROM);
}

export function initSiteStats({ win = globalThis.window, token = ENV.VITE_TIDY_SITE_STATS_TOKEN, base = ENV.BASE_URL || '/' } = {}) {
  const doc = win?.document;
  const loc = win?.location;
  const nav = win?.navigator;
  // 실제 공식 주소에서만 보낸다(로컬 미리보기·시험·다른 주소에서는 보내지 않음).
  if (!doc || !loc || !nav || loc.hostname !== SITE_HOST || !isCollecting(token)) return false;
  if (shouldSkip(nav, win)) return false;

  let storage = null;
  try { storage = win.sessionStorage; } catch { storage = null; }
  const distinctId = visitId(storage, win.crypto);
  const device = deviceType(nav.userAgent, nav.maxTouchPoints || 0);
  const is404 = !!doc.querySelector('main.notfound');
  const path = normalizePath(loc.pathname, base, is404);

  function send(event, props) {
    const body = payload(token, event, distinctId, props);
    try {
      // text/plain 단순 요청이라 사전 요청(OPTIONS)이 생기지 않고, 페이지를 떠나는 중에도 전송된다.
      if (nav.sendBeacon && nav.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain' }))) return;
    } catch { /* 아래 fetch로 */ }
    try {
      win.fetch?.(ENDPOINT, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, mode: 'no-cors', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer' }).catch(() => {});
    } catch { /* 통계는 실패해도 홈페이지에 영향 없음 */ }
  }

  send('site_pageview', { path, referrer_host: referrerHost(doc.referrer, base), device, ...utmParams(loc.search) });

  function onClick(event) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    const a = event.target?.closest?.('a[href]');
    if (!a) return;
    const hit = classifyDownload(a.href, a.getAttribute('data-dl'));
    if (!hit) return;
    send('site_download_click', { path, target: hit.target, placement: placementOf(a), device, ...(hit.release ? { release: hit.release } : {}) });
  }
  doc.addEventListener('click', onClick, true);
  doc.addEventListener('auxclick', onClick, true);
  return true;
}
