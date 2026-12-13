// 체험 무대: 실제 앱 화면(체험판 빌드)을 iframe으로 띄우고, 크기를 맞추고, 장면 명령을 주고받는다.
//
// 왜 iframe인가: 랜딩용으로 다시 그린 흉내 화면은 글꼴·색·움직임이 앱과 달라 "AI가 그린 가짜"처럼 보였다(2026-12-14 지적).
// 체험판은 앱과 같은 Svelte 컴포넌트를 그대로 빌드한 것이고, 같은 출처(/demo/)라 postMessage로 안전하게 조종한다.
//
// 지키는 것
// - 처음에는 실제 촬영한 포스터 그림만 보인다(빠른 첫 화면). 화면 가까이 오면 그때 iframe을 붙인다.
// - 동시에 살아 있는 iframe 수를 제한한다(학교 PC 메모리 보호). 넘치면 화면에서 가장 먼 것부터 포스터로 되돌린다.
// - 실제 창 크기(예: 960×680)로 그린 뒤 transform으로 줄인다 — 앱의 배치 규칙이 창 크기에 맞춰 그대로 동작하게.

const DEMO_BASE = `${import.meta.env.BASE_URL}demo/`;
const SESSION = Math.random().toString(36).slice(2, 10);
const coarse = window.matchMedia('(pointer: coarse)').matches;
const MAX_LIVE = coarse ? 2 : 4;

/** @type {Map<HTMLElement, Stage>} */
const stages = new Map();
let liveOrder = /** @type {Stage[]} */ ([]);
let io = /** @type {IntersectionObserver | null} */ (null);

class Stage {
  /** @param {HTMLElement} el */
  constructor(el) {
    this.el = el;
    this.poster = /** @type {HTMLImageElement | null} */ (el.querySelector('.demo-frame__poster'));
    this.demo = el.dataset.demo || 'memo';
    this.w = Number(el.dataset.demoW) || 340;
    this.h = Number(el.dataset.demoH) || 560;
    this.query = el.dataset.demoQuery || '';
    this.role = el.dataset.demoRole || '';
    this.iframe = /** @type {HTMLIFrameElement | null} */ (null);
    this.ready = false;
    this.near = false;
    this.queue = /** @type {object[]} */ ([]);
    this.el.style.setProperty('--dw', String(this.w));
    this.el.style.setProperty('--dh', String(this.h));
    if (coarse) this.addTouchGate();
  }

  src() {
    const q = new URLSearchParams(this.query);
    q.set('demo', this.demo);
    q.set('session', SESSION);
    return `${DEMO_BASE}?${q.toString()}`;
  }

  /** 휴대폰·태블릿: 무대가 손가락 스크롤을 가로채지 않게, 한 번 눌러야 조작이 켜진다. */
  addTouchGate() {
    const gate = document.createElement('button');
    gate.type = 'button';
    gate.className = 'demo-frame__gate';
    gate.textContent = '눌러서 직접 써 보기';
    gate.addEventListener('click', () => {
      this.el.classList.add('is-touch-on');
      this.attach();
    });
    this.el.append(gate);
    this.el.classList.add('has-gate');
  }

  attach() {
    if (this.iframe) return;
    const frame = document.createElement('iframe');
    frame.title = `${this.poster?.alt || 'Tidy Task'} (체험판)`;
    frame.loading = 'eager';
    frame.setAttribute('allow', 'autoplay; fullscreen');
    frame.src = this.src();
    frame.addEventListener('load', () => {
      // 체험판이 준비 신호를 못 보내는 경우(오류 등)를 대비한 안전망
      window.setTimeout(() => this.markReady(), 2500);
    });
    this.iframe = frame;
    this.ready = false;
    this.el.append(frame);
    liveOrder = liveOrder.filter((s) => s !== this);
    liveOrder.push(this);
    trimLive();
  }

  detach() {
    if (!this.iframe) return;
    this.iframe.remove();
    this.iframe = null;
    this.ready = false;
    this.el.classList.remove('is-live', 'is-touch-on');
    liveOrder = liveOrder.filter((s) => s !== this);
  }

  markReady() {
    if (this.ready || !this.iframe) return;
    this.ready = true;
    this.el.classList.add('is-live');
    for (const data of this.queue.splice(0)) this.post(data);
    this.el.dispatchEvent(new CustomEvent('tidy-demo-ready', { bubbles: true }));
  }

  /** @param {object} data */
  post(data) {
    this.iframe?.contentWindow?.postMessage({ type: 'tidy-demo:look', ...data }, location.origin);
  }

  /** 장면 명령 보내기. 아직 준비 전이면 모아 두었다가 준비되는 순간 보낸다. @param {object} data */
  send(data) {
    if (this.ready) this.post(data);
    else this.queue.push(data);
  }

  /** 다른 도구로 바꾸기(우리 교실 탭). @param {{ demo: string, w: number, h: number, alt?: string }} next */
  swap(next) {
    this.demo = next.demo;
    this.w = next.w;
    this.h = next.h;
    this.el.dataset.demo = next.demo;
    this.el.style.setProperty('--dw', String(this.w));
    this.el.style.setProperty('--dh', String(this.h));
    if (this.poster) {
      this.poster.src = `${import.meta.env.BASE_URL}img/demo/${next.demo}.webp`;
      this.poster.width = this.w;
      this.poster.height = this.h;
      if (next.alt) this.poster.alt = next.alt;
    }
    this.reload();
  }

  /** 주소 값을 바꿔 다시 불러오기(D-Day 위젯 모양처럼 시작할 때만 읽는 값). @param {string} [query] */
  reload(query) {
    if (typeof query === 'string') this.query = query;
    const wasLive = !!this.iframe;
    this.detach();
    fit(this);
    if (wasLive || this.near) this.attach();
  }
}

/** 화면에서 가장 먼 무대부터 포스터로 되돌려, 살아 있는 iframe을 MAX_LIVE개 이하로 둔다. */
function trimLive() {
  while (liveOrder.length > MAX_LIVE) {
    const victim = liveOrder.find((s) => !s.near) || liveOrder[0];
    victim.detach();
  }
}

/** 무대 크기 맞추기. 역할마다 기준이 다르다. @param {Stage} s */
function fit(s) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const wide = vw >= 1024;
  let ds = 1;
  const parent = /** @type {HTMLElement} */ (s.el.parentElement);
  if (s.el.classList.contains('demo-frame--fit')) {
    ds = s.el.clientWidth / s.w;
  } else if (s.el.dataset.demoFit === 'contain') {
    const box = parent.getBoundingClientRect();
    ds = Math.min(box.width / s.w, box.height / s.h);
  } else if (s.role === 'story' || s.role === 'theme') {
    // 창 높이에 맞춰 줄이되 앱의 실제 크기보다 키우지 않는다(글자가 흐려지지 않게)
    const maxH = wide ? vh - 190 : vh * (s.role === 'story' ? 0.42 : 0.6);
    const maxW = Math.min(parent.clientWidth || vw, vw - 32) - 24;
    ds = Math.min(1, maxH / s.h, maxW / s.w);
  } else {
    ds = Math.min(1, (parent.clientWidth || vw) / s.w);
  }
  s.el.style.setProperty('--ds', String(Math.max(0.2, ds).toFixed(4)));
}

function fitAll() {
  for (const s of stages.values()) fit(s);
}

/** 체험판이 보낸 신호를 해당 무대 요소의 DOM 이벤트로 바꿔 준다. */
function onMessage(/** @type {MessageEvent} */ event) {
  if (event.origin !== location.origin) return;
  const data = event.data;
  if (!data || typeof data.type !== 'string' || !data.type.startsWith('tidy-demo:')) return;
  for (const s of stages.values()) {
    if (s.iframe && s.iframe.contentWindow === event.source) {
      if (data.type === 'tidy-demo:ready') s.markReady();
      else s.el.dispatchEvent(new CustomEvent('tidy-demo', { bubbles: true, detail: data }));
      return;
    }
  }
}

/** @param {Element | null} el */
export function stageOf(el) {
  return el ? stages.get(/** @type {HTMLElement} */ (el)) || null : null;
}

export function initDemoStages(root = document) {
  window.addEventListener('message', onMessage);
  io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const s = stages.get(/** @type {HTMLElement} */ (entry.target));
      if (!s) continue;
      s.near = entry.isIntersecting;
      // 휴대폰에서는 "눌러서 직접 써 보기"를 누를 때만 붙인다(데이터·메모리 아끼기)
      if (s.near && !coarse) s.attach();
    }
    trimLive();
  }, { rootMargin: '60% 0px 60% 0px' });

  root.querySelectorAll('.demo-frame[data-demo]').forEach((el) => {
    const s = new Stage(/** @type {HTMLElement} */ (el));
    stages.set(s.el, s);
    fit(s);
    io?.observe(s.el);
  });

  let raf = 0;
  const onResize = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fitAll);
  };
  window.addEventListener('resize', onResize, { passive: true });
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(onResize);
    root.querySelectorAll('.board__screen, .tk-strip__stage').forEach((el) => ro.observe(el));
  }

  // "처음으로" 단추: 메모 창을 처음 자료로 되돌린다
  root.querySelectorAll('[data-demo-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn.closest('.stage-sticky')?.querySelector('.demo-frame');
      stageOf(el ?? null)?.send({ reset: true });
    });
  });
}
