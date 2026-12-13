// 02 내 취향: 테마 견본을 고르거나 스크롤로 넘기면 실제 메모 창의 테마가 바뀌고,
// 이 장의 바탕·강조색도 같은 테마 값으로 함께 물든다. 테마 값은 빌드 때 앱 코드(themes.js)에서 가져온다.
import { stageOf } from './demo-stage.js';

/** @typedef {{ id: string, label: string, group: string, line: string, bg: string, section: string, border: string, accent: string, accentDark: string }} Theme */

/** "#rrggbb"를 흰색 쪽으로 섞는다(장 바탕은 테마 바탕보다 한 톤 밝게). @param {string} hex @param {number} t */
function tint(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * t);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function initThemeShow(root = document) {
  const band = /** @type {HTMLElement | null} */ (root.querySelector('[data-taste]'));
  const show = /** @type {HTMLElement | null} */ (root.querySelector('[data-theme-show]'));
  const dataEl = root.getElementById ? root.getElementById('theme-data') : document.getElementById('theme-data');
  if (!band || !show || !dataEl) return;
  /** @type {Theme[]} */
  const themes = JSON.parse(dataEl.textContent || '[]');
  const frame = show.querySelector('.demo-frame');
  const desk = /** @type {HTMLElement | null} */ (show.querySelector('.demo-desk--tint'));
  const nameEl = show.querySelector('[data-theme-name]');
  const groupEl = show.querySelector('[data-theme-group]');
  const lineEl = show.querySelector('[data-theme-line]');
  const swatches = /** @type {HTMLButtonElement[]} */ ([...show.querySelectorAll('[data-theme-id]')]);
  let current = 'amber';
  let dark = false;
  let userTouched = false;

  const send = (/** @type {object} */ data) => stageOf(frame)?.send(data);

  function paint() {
    const t = themes.find((x) => x.id === current) || themes[0];
    if (!t) return;
    band.classList.toggle('is-dark', dark);
    band.style.setProperty('--tint-bg', dark ? '#171a20' : tint(t.section, 0.35));
    band.style.setProperty('--tint-accent', dark ? t.accentDark : t.accent);
    desk?.style.setProperty('--tint-a', dark ? '#2b3039' : tint(t.section, 0.1));
    desk?.style.setProperty('--tint-b', dark ? '#1f232a' : t.border);
    desk?.style.setProperty('--tint-glow', dark ? 'rgba(255,255,255,0.06)' : tint(t.bg, 0.4));
    if (nameEl && nameEl.textContent !== t.label) {
      nameEl.textContent = t.label;
      nameEl.animate?.([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    if (groupEl) groupEl.textContent = t.group;
    if (lineEl) lineEl.textContent = t.line;
    swatches.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeId === t.id)));
  }

  /** @param {string} id */
  function setTheme(id) {
    if (id === current) return;
    current = id;
    paint();
    send({ theme: id });
  }

  swatches.forEach((b) => b.addEventListener('click', () => {
    userTouched = true;
    setTheme(b.dataset.themeId || 'amber');
  }));
  // 견본 묶음은 라디오처럼 화살표로 옮겨 다닌다
  show.querySelector('[data-swatches]')?.addEventListener('keydown', (/** @type {any} */ e) => {
    const i = swatches.indexOf(document.activeElement);
    if (i < 0) return;
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = swatches[(i + step + swatches.length) % swatches.length];
    next.focus();
    next.click();
  });

  show.querySelectorAll('[data-theme-dark]').forEach((b) => b.addEventListener('click', () => {
    userTouched = true;
    dark = /** @type {HTMLElement} */ (b).dataset.themeDark === '1';
    show.querySelectorAll('[data-theme-dark]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    paint();
    send({ dark });
    // 머리 막대도 밤 바탕에 맞는 글자색으로 바뀌게 구간표를 다시 재게 한다
    band.dataset.bandTone = dark ? 'night' : 'paper';
    window.dispatchEvent(new Event('resize'));
  }));
  show.querySelectorAll('[data-theme-design]').forEach((b) => b.addEventListener('click', () => {
    userTouched = true;
    show.querySelectorAll('[data-theme-design]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    send({ design: /** @type {HTMLElement} */ (b).dataset.themeDesign });
  }));
  show.querySelectorAll('[data-font]').forEach((b) => b.addEventListener('click', () => {
    userTouched = true;
    show.querySelectorAll('[data-font]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    send({ font: /** @type {HTMLElement} */ (b).dataset.font });
  }));

  // 넓은 화면: 이 장을 지나는 동안 스크롤만으로 테마 열다섯 가지를 차례로 넘겨 본다.
  // 사람이 한 번이라도 직접 고르면 그 선택을 존중해, 장을 벗어날 때까지 스크롤로 바꾸지 않는다.
  const wide = window.matchMedia('(min-width: 1024px)');
  const order = swatches.map((b) => b.dataset.themeId || '');
  let raf = 0;
  function onScroll() {
    raf = 0;
    if (!wide.matches) return;
    const r = show.getBoundingClientRect();
    const vh = window.innerHeight;
    if (r.bottom < 0 || r.top > vh) {
      userTouched = false;
      return;
    }
    if (userTouched) return;
    const span = Math.max(1, r.height - vh * 0.8);
    const p = Math.min(0.999, Math.max(0, (vh * 0.2 - r.top) / span));
    setTheme(order[Math.floor(p * order.length)] || current);
  }
  const applyMode = () => show.classList.toggle('is-scrubbed', wide.matches);
  applyMode();
  wide.addEventListener('change', applyMode);
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(onScroll); }, { passive: true });

  // 툴킷 테마 띠: 전광판 타이머에 툴킷 테마를 입힌다
  const tkFrame = root.querySelector('[data-demo-role="toolkit"]');
  root.querySelectorAll('[data-tk]').forEach((b) => b.addEventListener('click', () => {
    root.querySelectorAll('[data-tk]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    stageOf(tkFrame)?.send({ toolkitTheme: /** @type {HTMLElement} */ (b).dataset.tk });
  }));

  paint();
}
