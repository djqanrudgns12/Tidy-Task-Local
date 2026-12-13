// 탭으로 고르는 장면들: 우리 교실 전자칠판, D-Day 위젯 모양, 설치 단계와 실제 화면 넘김, 문제 해결 갈래, 파일 확인.
import { stageOf } from './demo-stage.js';

/** 화살표·Home·End로 탭 사이를 옮기는 공통 규칙(WAI-ARIA 탭 패턴). */
function arrowTabs(/** @type {HTMLElement[]} */ tabs, /** @type {(tab: HTMLElement) => void} */ select) {
  tabs.forEach((tab, i) => {
    tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
    tab.addEventListener('keydown', (e) => {
      const map = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 };
      if (!(e.key in map)) return;
      e.preventDefault();
      const next = tabs[(map[/** @type {keyof typeof map} */ (e.key)] + tabs.length) % tabs.length];
      next.focus();
      select(next);
    });
  });
}

/** 03 우리 교실: 묶음마다 탭을 고르면 전자칠판 속 실제 도구가 바뀐다. */
function initBoards(root) {
  root.querySelectorAll('[data-board]').forEach((board) => {
    const tabs = /** @type {HTMLElement[]} */ ([...board.querySelectorAll('[role="tab"]')]);
    const screen = /** @type {HTMLElement | null} */ (board.querySelector('[data-board-screen]'));
    const frame = screen?.querySelector('.demo-frame');
    const note = board.querySelector('[data-board-note]');
    const size = board.querySelector('[data-board-size]');
    const select = (/** @type {HTMLElement} */ tab) => {
      if (tab.getAttribute('aria-selected') === 'true') return;
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      const stage = stageOf(frame ?? null);
      if (!stage || !screen) return;
      screen.setAttribute('aria-labelledby', tab.id);
      screen.classList.add('is-switching');
      window.setTimeout(() => {
        stage.swap({
          demo: tab.dataset.tool || 'digital',
          w: Number(tab.dataset.w) || 960,
          h: Number(tab.dataset.h) || 680,
          alt: `${tab.querySelector('b')?.textContent || ''} 실제 화면`,
        });
        if (note) {
          note.replaceChildren();
          if (tab.dataset.note) {
            const b = document.createElement('b');
            b.textContent = tab.dataset.note;
            note.append(b);
          } else note.textContent = '실제 앱과 같은 화면입니다 · 눌러서 써 보세요';
        }
        if (size) size.textContent = `${tab.dataset.w}×${tab.dataset.h}`;
        screen.classList.remove('is-switching');
      }, 220);
    };
    tabs.forEach((tab) => tab.addEventListener('click', () => select(tab)));
    arrowTabs(tabs, select);
  });
}

/** D-Day 위젯 모양(플립 달력 · 폴라로이드). 위젯은 시작할 때 모양을 읽으므로 주소를 바꿔 다시 불러온다. */
function initDdaySkin(root) {
  const seg = root.querySelector('[data-dday-skin]');
  const frame = root.querySelector('.demo-frame[data-demo="dday"]');
  if (!seg || !frame) return;
  seg.querySelectorAll('[data-skin]').forEach((b) => b.addEventListener('click', () => {
    const skin = /** @type {HTMLElement} */ (b).dataset.skin === 'w4' ? 'w4' : 'w1';
    seg.querySelectorAll('[data-skin]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const poster = /** @type {HTMLImageElement | null} */ (frame.querySelector('.demo-frame__poster'));
    if (poster) poster.src = `${import.meta.env.BASE_URL}img/desk/dday-${skin}.webp`;
    stageOf(frame)?.reload(`skin=${skin}`);
  }));
}

/** 04 설치 안내: 단계 탭 + 단계 안의 실제 화면 여러 장을 차례로 넘긴다. */
function initInstall(root) {
  const box = root.querySelector('[data-install]');
  if (!box) return;
  const tabs = /** @type {HTMLElement[]} */ ([...box.querySelectorAll('[data-install-step]')]);
  const select = (/** @type {HTMLElement} */ tab) => {
    const index = Number(tab.dataset.installStep);
    tabs.forEach((t, i) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      // 지나온 단계에는 금빛 체크를 그어 "여기까지 했어요"를 보여 준다
      t.classList.toggle('is-passed', i < index);
      const panel = document.getElementById(t.getAttribute('aria-controls') || '');
      if (panel) panel.hidden = !on;
    });
    const reel = document.getElementById(tab.getAttribute('aria-controls') || '')?.querySelector('[data-shot-reel]');
    if (reel) reels.get(reel)?.go(0, true);
  };
  tabs.forEach((tab) => tab.addEventListener('click', () => select(tab)));
  arrowTabs(tabs, select);

  /** @type {Map<Element, { go: (i: number, restart?: boolean) => void }>} */
  const reels = new Map();
  const HOLD_MS = 3600;
  box.querySelectorAll('[data-shot-reel]').forEach((reel) => {
    const shots = /** @type {HTMLElement[]} */ ([...reel.querySelectorAll('[data-shot]')]);
    const dots = /** @type {HTMLElement[]} */ ([...reel.querySelectorAll('[data-shot-dot]')]);
    reel.setAttribute('data-js', '');
    let index = 0;
    let timer = 0;
    let visible = false;
    let pausedUntil = 0;
    const go = (/** @type {number} */ i, restart = false) => {
      index = (i + shots.length) % shots.length;
      shots.forEach((s, k) => s.classList.toggle('is-on', k === index));
      dots.forEach((d, k) => {
        d.setAttribute('aria-pressed', String(k === index));
        // 다음 장으로 넘어가기까지 남은 시간을 밑줄로(전환 없이 0으로 되돌린 뒤 다시 채움)
        const bar = /** @type {HTMLElement} */ (d);
        bar.style.setProperty('--tick', '0');
        bar.style.removeProperty('--tick-dur');
        if (k === index && visible && shots.length > 1) {
          requestAnimationFrame(() => requestAnimationFrame(() => {
            bar.style.setProperty('--tick-dur', `${HOLD_MS}ms`);
            bar.style.setProperty('--tick', '1');
          }));
        }
      });
      if (restart) pausedUntil = 0;
      schedule();
    };
    const schedule = () => {
      clearTimeout(timer);
      if (!visible || shots.length < 2) return;
      const wait = Math.max(HOLD_MS, pausedUntil - Date.now());
      timer = window.setTimeout(() => go(index + 1), wait);
    };
    dots.forEach((d, k) => d.addEventListener('click', () => {
      pausedUntil = Date.now() + 9000;
      go(k);
    }));
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      go(index);
    }, { threshold: 0.4 }).observe(reel);
    reels.set(reel, { go });
    go(0);
  });
}

/** 문제 해결 갈래 탭 */
function initHelp(root) {
  const list = root.querySelector('[data-help-tabs]');
  if (!list) return;
  const tabs = /** @type {HTMLElement[]} */ ([...list.querySelectorAll('[role="tab"]')]);
  const select = (/** @type {HTMLElement} */ tab) => tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute('aria-controls') || '');
    if (panel) panel.hidden = !on;
  });
  tabs.forEach((tab) => tab.addEventListener('click', () => select(tab)));
  arrowTabs(tabs, select);
}

/** 파일 확인: 붙여 넣은 SHA-256 값을 공식 값과 이 자리에서 비교한다(어디에도 보내지 않음). */
function initVerify(root) {
  const input = /** @type {HTMLInputElement | null} */ (root.querySelector('[data-sha-input]'));
  const result = root.querySelector('[data-sha-result]');
  const official = root.querySelector('[data-rel-sha256]');
  if (!input || !result || !official) return;
  const check = () => {
    // PowerShell 결과를 통째로 붙여 넣어도 64자리 값만 골라 비교한다
    const mine = (input.value.match(/[0-9a-f]{64}/i)?.[0] || '').toLowerCase();
    const theirs = (official.textContent || '').trim().toLowerCase();
    result.classList.remove('is-ok', 'is-bad');
    if (!input.value.trim()) { result.textContent = ''; return; }
    if (!mine) { result.textContent = '64자리 값을 찾지 못했어요. Hash 줄의 값을 붙여 넣어 주세요.'; return; }
    if (!/^[0-9a-f]{64}$/.test(theirs)) { result.textContent = '공식 값을 아직 불러오지 못했어요. 잠시 뒤 다시 확인해 주세요.'; return; }
    const same = mine === theirs;
    result.classList.add(same ? 'is-ok' : 'is-bad');
    result.textContent = same
      ? '같아요. 공식 릴리스 파일이 맞습니다.'
      : '달라요. 받은 파일을 지우고 이 페이지의 단추로 다시 받아 주세요.';
  };
  input.addEventListener('input', check);
}

/** 첫 화면 [소개 영상] 모달: 열릴 때만 영상을 불러와 초기 로딩에 부담을 주지 않는다. */
function initFilmModal(root) {
  const dlg = /** @type {HTMLDialogElement | null} */ (root.querySelector('[data-film-modal]'));
  const stage = /** @type {HTMLElement | null} */ (dlg?.querySelector('[data-film-stage]'));
  if (!dlg || !stage) return;

  const tabs = /** @type {HTMLElement[]} */ ([...dlg.querySelectorAll('[data-film-mode]')]);
  const src = stage.dataset.src || '';
  const poster = stage.dataset.poster || '';
  const ytId = stage.dataset.yt || 'hnhz12NE7Rw';
  let mode = 'local';

  const mount = (startSec = 0) => {
    stage.replaceChildren();
    if (mode === 'local' && src) {
      const v = document.createElement('video');
      v.className = 'film-modal__media';
      v.src = src;
      if (poster) v.poster = poster;
      v.controls = true;
      v.playsInline = true;
      v.autoplay = true;
      if (startSec > 0) {
        v.addEventListener('loadedmetadata', () => { v.currentTime = startSec; }, { once: true });
      }
      stage.append(v);
      return;
    }
    const f = document.createElement('iframe');
    f.className = 'film-modal__media';
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?autoplay=1&rel=0&start=${Math.max(0, Math.floor(startSec))}`;
    f.title = 'Tidy Task 공식 소개 영상';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    stage.append(f);
  };

  const setMode = (next) => {
    mode = next === 'yt' ? 'yt' : 'local';
    tabs.forEach((t) => {
      const on = t.dataset.filmMode === mode;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    if (dlg.open) mount(0);
  };

  root.querySelectorAll('[data-film-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!dlg.open) dlg.showModal();
      mount(0);
    });
  });

  dlg.querySelector('[data-film-close]')?.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => stage.replaceChildren());

  tabs.forEach((t) => t.addEventListener('click', () => setMode(t.dataset.filmMode || 'local')));
  arrowTabs(tabs, (t) => setMode(t.dataset.filmMode || 'local'));

  dlg.querySelectorAll('[data-film-seek]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = Number(/** @type {HTMLElement} */ (btn).dataset.filmSeek) || 0;
      const v = stage.querySelector('video');
      if (mode === 'local' && v) {
        v.currentTime = sec;
        v.play().catch(() => {});
        return;
      }
      mount(sec);
    });
  });
}

export function initPanels(root = document) {
  initBoards(root);
  initDdaySkin(root);
  initInstall(root);
  initHelp(root);
  initVerify(root);
  initFilmModal(root);
}
