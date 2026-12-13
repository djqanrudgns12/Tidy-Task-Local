// 스크롤 연출(GSAP ScrollTrigger). 첫 화면을 그린 뒤 따로 불러온다.
//
// 원칙
// - 움직임 줄이기 스위치나 OS 설정 분기를 두지 않는다(사용자 결정 2026-12-14). Windows에서 애니메이션 효과를 꺼도 같은 연출이 나온다.
// - 기본 CSS가 완성된 모습이다. 여기서 시작 상태를 잡고 되감아 재생하므로, 이 파일이 실패해도 내용은 모두 보인다.
// - transform·opacity·clip-path·stroke-dashoffset만 움직인다.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
gsap.config({ nullTargetWarn: false });

const EASE_SPRING = 'back.out(1.5)';
const EASE_OUT = 'power3.out';

/** 처음부터 화면 안에 있던 요소는 숨겼다 보이지 않게(깜박임 방지) 아래쪽에 있는 것만 고른다. */
const belowFold = (/** @type {Element[]} */ els) => els.filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.92);

/** 맨 위 상영관: 화면이 켜지듯 빛줄이 가로로 번진 뒤 위아래로 열리고, 목차가 차례로 들어온다. */
function filmScene() {
  const film = document.querySelector('[data-film]');
  if (!film) return;
  const q = (/** @type {string} */ s) => film.querySelector(s);
  const screen = q('.film__screen');
  const facade = q('.film__facade');
  const power = q('.film__power');
  // 머리의 인라인 스크립트가 잠깐 숨겨 둔 상영관을, 시작 상태를 잡은 바로 다음에 풀어 준다(깜박임 없이)
  requestAnimationFrame(() => document.documentElement.classList.remove('js-intro'));
  const tl = gsap.timeline({ defaults: { ease: EASE_OUT } });
  tl.from(film.querySelectorAll('.film__kicker, .film__title, .film__lead'), { y: 24, opacity: 0, duration: 0.8, stagger: 0.08 }, 0)
    .from(q('.film__ambient'), { opacity: 0, duration: 1.6, ease: 'power1.out' }, 0)
    // 화면 틀은 아래에서 올라와 제자리에 선다. 끝나면 변형을 지운다 — 재생 중 작은 화면(fixed)이 이 틀을 기준으로 잡히지 않게
    .from(screen, { y: 48, scale: 0.965, opacity: 0, duration: 1, clearProps: 'transform,opacity' }, 0.1)
    // 무대 켜기: 가는 빛줄이 가운데에서 가로로 번지고(0.4초) → 화면이 위아래로 열린다
    .fromTo(power, { opacity: 1, scaleX: 0 }, { scaleX: 1, duration: 0.42, ease: 'power2.out' }, 0.45)
    .from(facade, { clipPath: 'inset(49.6% 0% 49.6% 0%)', duration: 0.6, ease: 'power3.inOut', clearProps: 'clipPath' }, 0.82)
    .to(power, { opacity: 0, scaleY: 6, duration: 0.45, ease: 'power2.out' }, 0.9)
    .from(q('.film__poster'), { scale: 1.08, duration: 1.4, ease: 'power2.out', clearProps: 'transform' }, 0.82)
    // 재생 단추·라벨은 CSS의 translate·scale 속성으로 가운데를 잡고 있어서, transform 대신 CSS 변수(--pop · --ly)로 움직인다
    // (GSAP가 transform을 건드리면 가운데 정렬이 px 값으로 굳어 창 크기를 바꿀 때 어긋난다)
    .from(q('.film__play'), { '--pop': 0.3, opacity: 0, duration: 0.7, ease: 'back.out(2.2)' }, 1.2)
    .from(q('.film__play-label'), { '--ly': '10px', opacity: 0, duration: 0.5 }, 1.35)
    .from(q('.film__chip'), { y: -10, opacity: 0, duration: 0.5 }, 1.4)
    // 장면 띠는 왼쪽부터 한 칸씩 그어지고, 목차는 오른쪽에서 한 줄씩 들어온다
    .from(film.querySelectorAll('.film__seg'), { scaleX: 0, transformOrigin: '0 50%', duration: 0.5, stagger: 0.05, clearProps: 'transform' }, 0.9)
    .from(film.querySelectorAll('.film__chapters li'), { x: 28, opacity: 0, duration: 0.6, stagger: 0.05 }, 0.75)
    .from(q('.film__foot'), { y: 16, opacity: 0, duration: 0.6 }, 1.3);

  // 내려가면 상영관 글과 빛이 먼저 물러나고, 종이 밴드(첫 화면)가 그 위로 덮여 올라온다.
  // 플레이어의 조상(화면 틀)은 움직이지 않는다 — 작은 화면(fixed)이 틀을 기준으로 잡히면 사라지므로.
  const mm = gsap.matchMedia();
  mm.add('(min-width: 1024px)', () => {
    const st = { trigger: film, start: 'top top', end: 'bottom top', scrub: 0.6 };
    gsap.to(q('.film__head'), { y: -70, opacity: 0.2, ease: 'none', scrollTrigger: { ...st, end: '55% top' } });
    gsap.to(q('.film__ambient'), { opacity: 0.25, ease: 'none', scrollTrigger: st });
    gsap.to(q('.film__chapters'), { y: -36, ease: 'none', scrollTrigger: st });
  });
  // 종이 밴드 위쪽의 금빛 괘선이 상영관을 벗어나는 동안 왼쪽부터 그어진다
  const hero = document.querySelector('.film + .hero');
  if (hero) gsap.fromTo(hero, { '--rule': 0 }, { '--rule': 1, ease: 'none', scrollTrigger: { trigger: hero, start: 'top bottom', end: 'top 45%', scrub: true } });
}

/** 첫 화면: 바탕화면 위에 실제 앱 창이 하나씩 내려앉는다(이제 상영관 아래에 있어서, 화면에 들어올 때 시작). */
function heroIntro() {
  const desk = document.querySelector('[data-desk]');
  if (!desk) return;
  const q = (/** @type {string} */ s) => desk.querySelector(s);
  const tl = gsap.timeline({ defaults: { ease: EASE_OUT }, scrollTrigger: { trigger: '.hero', start: 'top 72%', once: true } });
  tl.from('.hero__kicker, .hero__title, .hero__lead, .hero__actions, .hero__fine', { y: 24, opacity: 0, duration: 0.8, stagger: 0.08 }, 0)
    .from(desk, { y: 60, opacity: 0, rotateX: 8, transformPerspective: 1400, duration: 1.1 }, 0.15)
    .from(q('[data-layer="toolbar"]'), { y: -40, opacity: 0, duration: 0.7, ease: EASE_SPRING }, 0.7)
    .from(q('[data-layer="memo"]'), { y: 70, scale: 0.92, opacity: 0, duration: 0.9, ease: EASE_SPRING }, 0.85)
    .from(q('[data-layer="timer"]'), { x: 80, y: 30, scale: 0.94, opacity: 0, duration: 0.9, ease: EASE_SPRING }, 1.05)
    .from(q('[data-layer="dday"]'), { y: -30, rotate: -6, scale: 0.8, opacity: 0, duration: 0.8, ease: EASE_SPRING }, 1.25)
    .from(q('[data-layer="note"]'), { y: -50, rotate: -14, scale: 1.15, opacity: 0, duration: 0.7, ease: 'back.out(2.2)' }, 1.45)
    .from(q('.desk__taskbar'), { yPercent: 100, duration: 0.6 }, 0.9)
    // 메모 창 첫 할 일의 완료 동그라미에 체크가 그어진다
    .to(q('[data-desk-check] path'), { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, 2.1);

  // D-Day 위젯은 두 모양(플립 달력 · 폴라로이드)을 번갈아 보여 준다
  const dday = q('[data-layer="dday"]');
  if (dday) window.setInterval(() => dday.classList.toggle('is-flipped'), 4200);

  // 스크롤을 내리면 창들이 서로 다른 깊이로 흩어지며 다음 장으로 넘겨준다(넓은 화면)
  const mm = gsap.matchMedia();
  mm.add('(min-width: 1024px)', () => {
    // 처음 등장은 y, 스크롤 시차는 yPercent로 나눠 두 연출이 같은 값을 다투지 않게 한다
    const depth = [
      ['[data-layer="toolbar"]', -40],
      ['[data-layer="memo"]', -18],
      ['[data-layer="timer"]', -10],
      ['[data-layer="dday"]', -45],
      ['[data-layer="note"]', -70],
    ];
    const st = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.6 };
    for (const [sel, yPercent] of depth) gsap.to(q(String(sel)), { yPercent, ease: 'none', scrollTrigger: st });
    gsap.to('.hero__copy', { y: -80, opacity: 0.2, ease: 'none', scrollTrigger: { ...st, end: '60% top' } });
    gsap.to(desk, { scale: 1.04, ease: 'none', scrollTrigger: st });
  });
}

/** 장 머리: 금빛 번호 줄이 그어지고 제목이 아래에서 올라온다. */
function chapterHeads() {
  document.querySelectorAll('.chapter-head').forEach((head) => {
    if (!belowFold([head]).length) return;
    const tl = gsap.timeline({ scrollTrigger: { trigger: head, start: 'top 82%' }, defaults: { ease: EASE_OUT } });
    tl.from(head.querySelector('.chapter-head__no'), { scaleX: 0, transformOrigin: '0 50%', duration: 0.6 })
      .from(head.querySelector('.chapter-head__name'), { y: 14, opacity: 0, duration: 0.5 }, 0.1)
      .from(head.querySelector('.chapter-head__title'), { y: 40, opacity: 0, clipPath: 'inset(0 0 100% 0)', duration: 0.9 }, 0.15)
      .from(head.querySelector('.chapter-head__lead'), { y: 20, opacity: 0, duration: 0.7 }, 0.35);
  });
  // 장 사이 금빛 괘선이 왼쪽부터 그어진다
  document.querySelectorAll('.chapter').forEach((ch) => {
    gsap.fromTo(ch, { '--rule': 0 }, { '--rule': 1, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'top 40%', scrub: true } });
  });
}

/** 카드·묶음이 아래에서 차례로 떠오른다. */
function reveals() {
  const items = belowFold([...document.querySelectorAll('[data-reveal]:not(.chapter-head)')])
    .filter((el) => !el.matches('.groups .group:not(.group--hero)'));
  gsap.set(items, { y: 48, opacity: 0 });
  ScrollTrigger.batch(items, {
    start: 'top 88%',
    onEnter: (batch) => gsap.to(batch, { y: 0, opacity: 1, duration: 0.9, ease: EASE_OUT, stagger: 0.1, overwrite: true }),
  });
  // 묶음 안 카드들(보조 기능 셋, 업데이트 4단계)은 한 장씩 늦게
  belowFold([...document.querySelectorAll('.groups .group:not(.group--hero), .update__steps li, .maker__sns li')]).forEach((el, i) => {
    gsap.from(el, { y: 36, opacity: 0, rotate: i % 2 ? 0.6 : -0.6, duration: 0.8, ease: EASE_SPRING, scrollTrigger: { trigger: el, start: 'top 90%' } });
  });
}

/** 03 우리 교실: 전자칠판이 살짝 기울어진 채 들어와 바로 선다. */
function boards() {
  document.querySelectorAll('.board__frame').forEach((frame) => {
    gsap.fromTo(frame,
      { rotateX: 10, y: 60, scale: 0.94, transformPerspective: 1600, transformOrigin: '50% 100%' },
      { rotateX: 0, y: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: frame, start: 'top bottom', end: 'top 35%', scrub: 0.5 } });
  });
  // 탭 목록은 한 줄씩 미끄러져 들어온다
  document.querySelectorAll('.board__tabs').forEach((tabs) => {
    gsap.from(tabs.children, { x: -24, opacity: 0, duration: 0.6, ease: EASE_OUT, stagger: 0.06, scrollTrigger: { trigger: tabs, start: 'top 85%' } });
  });
  const shot = document.querySelector('.toolbar-shot img');
  if (shot) gsap.from(shot, { y: -30, scale: 0.96, opacity: 0, duration: 1, ease: EASE_SPRING, scrollTrigger: { trigger: shot, start: 'top 85%' } });
}

/** 04 개인정보 "0": 숫자가 굴러 내려와 0에 멈추고 체크가 그어진다. */
function privacyZero() {
  const zero = document.querySelector('.privacy__zero');
  if (!zero) return;
  const num = zero.querySelector('span');
  const path = zero.querySelector('path');
  if (!num || !path) return;
  const len = path.getTotalLength();
  gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
  const counter = { v: 24 };
  gsap.timeline({ scrollTrigger: { trigger: zero, start: 'top 80%' } })
    .to(counter, { v: 0, duration: 1.2, ease: 'power3.out', onUpdate: () => { num.textContent = String(Math.round(counter.v)); } })
    .from(zero.querySelector('svg'), { scale: 0, rotate: -30, duration: 0.5, ease: 'back.out(2.4)' }, '-=0.25')
    .to(path, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, '-=0.1');
}

/** 마무리: 금빛 메모지 카드가 올라오고 체크가 크게 그어진다. */
function finale() {
  const card = document.querySelector('[data-finale-card]');
  if (!card) return;
  const path = card.querySelector('.finale__check path');
  const len = path ? /** @type {SVGPathElement} */ (path).getTotalLength() : 0;
  if (path) gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
  gsap.timeline({ scrollTrigger: { trigger: card, start: 'top 78%' } })
    .from(card, { y: 80, scale: 0.94, rotate: -1.2, duration: 1, ease: EASE_SPRING })
    .from(card.querySelector('.finale__rules'), { scaleY: 0, transformOrigin: '50% 0', duration: 0.8, ease: EASE_OUT }, 0.2)
    .to(path, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut' }, 0.6)
    .from(card.querySelectorAll('.finale__title, .finale__lead, .finale__actions, .finale__date'), { y: 24, opacity: 0, stagger: 0.08, duration: 0.6, ease: EASE_OUT }, 0.5);
}

/** 직접 해 보기 과제를 모두 마치면 작은 금빛 종이 조각이 터진다. */
function taskCelebration() {
  const list = document.querySelector('[data-tasks]');
  if (!list) return;
  new MutationObserver(() => {
    if (!list.classList.contains('is-all-done') || list.dataset.celebrated) return;
    list.dataset.celebrated = '1';
    const colors = ['#edd29a', '#ddbd8a', '#c9a77a', '#7a5a2b', '#f4dfae'];
    for (let i = 0; i < 26; i++) {
      const bit = document.createElement('i');
      bit.className = 'confetti';
      bit.style.background = colors[i % colors.length];
      list.append(bit);
      gsap.fromTo(bit,
        { x: 0, y: 0, rotate: 0, opacity: 1 },
        { x: gsap.utils.random(-180, 180), y: gsap.utils.random(-160, 40), rotate: gsap.utils.random(-260, 260), opacity: 0, duration: gsap.utils.random(0.9, 1.5), ease: 'power2.out', onComplete: () => bit.remove() });
    }
  }).observe(list, { attributes: true, attributeFilter: ['class'] });
}

export function initMotionEngine() {
  document.documentElement.classList.add('motion-ready');
  filmScene();
  heroIntro();
  chapterHeads();
  reveals();
  boards();
  privacyZero();
  finale();
  taskCelebration();
  // 글꼴이 늦게 와서 높이가 바뀌면 위치표를 다시 잰다
  document.fonts?.ready.then(() => ScrollTrigger.refresh()).catch(() => {});
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}
