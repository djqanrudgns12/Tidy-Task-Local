// 맨 위 소개 영상 상영관.
//
// 원칙
// - 재생 단추를 누르기 전에는 YouTube에 아무것도 요청하지 않는다(포스터는 자체 호스팅).
//   이 홈페이지의 "추적 없음" 약속을 지키려고, 재생은 사용자가 고른 순간에만 시작한다.
// - 재생하면 youtube-nocookie.com 플레이어를 넣는다. YouTube 스크립트(iframe_api)는 불러오지 않는다 —
//   youtube.com으로 가는 요청(그 쿠키가 실림)을 만들지 않으려고. 대신 플레이어가 공개하는
//   iframe 메시지(enablejsapi)로 장면 목차·진행 띠를 맞춘다.
// - 메시지가 오지 않으면(차단·형식 변경) 목차는 "시작 시각을 바꿔 다시 불러오기"로 물러선다.
//   영상 재생 자체는 어떤 경우에도 된다.
// - 재생 중 상영관을 벗어나면 플레이어가 오른쪽 아래 작은 화면으로 따라온다. iframe을 다른 곳으로
//   옮기면 영상이 처음부터 다시 불러와지므로, 옮기지 않고 CSS(position: fixed)만 바꾼다.

const ORIGIN = 'https://www.youtube-nocookie.com';
const ST = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 };
/** 이 폭보다 좁으면 작은 화면을 띄우지 않는다(휴대폰에서는 내용을 가리므로) */
const DOCK_MIN_WIDTH = 720;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function initFilm() {
  const root = /** @type {HTMLElement|null} */ (document.querySelector('[data-film]'));
  if (!root) return;
  const q = (/** @type {string} */ s) => /** @type {HTMLElement|null} */ (root.querySelector(s));

  const videoId = root.dataset.filmId || '';
  const duration = Number(root.dataset.filmDuration) || 0;
  const screen = q('[data-film-screen]');
  const player = q('[data-film-player]');
  const frameHost = q('[data-film-frame]');
  const facade = q('[data-film-play]');
  const endCard = q('[data-film-end]');
  const timeline = q('[data-film-timeline]');
  const tip = q('[data-film-tip]');
  const bridge = /** @type {HTMLAnchorElement|null} */ (q('[data-film-bridge]'));
  const bridgeLabel = q('[data-film-bridge-label]');
  const nowLabel = q('[data-film-now]');
  const chapterBtns = /** @type {HTMLButtonElement[]} */ ([...root.querySelectorAll('[data-film-chapters] button[data-t]')]);
  const segs = /** @type {HTMLElement[]} */ ([...root.querySelectorAll('[data-film-timeline] [data-t]')]);
  if (!videoId || !screen || !player || !frameHost || !facade || !duration) return;

  // 목차 하나가 원천이다: 시작 시각은 목차 단추의 data-t, 끝은 다음 장면의 시작(마지막은 영상 길이)
  const starts = chapterBtns.map((b) => Number(b.dataset.t) || 0);
  const ends = starts.map((s, i) => starts[i + 1] ?? duration);
  const titles = chapterBtns.map((b) => b.querySelector('b')?.textContent?.trim() || '');
  const defaultBridge = { href: bridge?.getAttribute('href') || '#desk', label: bridgeLabel?.textContent || '' };

  /** @type {HTMLIFrameElement|null} */
  let iframe = null;
  let talking = false; // 플레이어가 메시지로 답하기 시작했는가
  let handshake = 0;
  let state = -1;
  let lastTime = 0;
  let lastStamp = 0;
  let rate = 1;
  let raf = 0;
  let current = -1;
  let screenVisible = true;
  let dockDismissed = false;

  const chapterAt = (t) => {
    let i = 0;
    for (let k = 0; k < starts.length; k++) if (t >= starts[k] - 0.05) i = k;
    return i;
  };

  /** 지금 시각을 목차·띠에 그린다. 장면이 바뀔 때만 전체를 다시 칠하고, 평소에는 지금 장면 하나만 고친다. */
  function paint(t) {
    const ci = chapterAt(t);
    const p = clamp01((t - starts[ci]) / Math.max(0.1, ends[ci] - starts[ci])).toFixed(4);
    if (ci !== current) {
      current = ci;
      chapterBtns.forEach((b, i) => {
        const done = i < ci;
        b.classList.toggle('is-current', i === ci);
        b.classList.toggle('is-done', done);
        if (i === ci) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
        b.style.setProperty('--p', done ? '1' : '0');
        segs[i]?.classList.toggle('is-current', i === ci);
        segs[i]?.style.setProperty('--p', done ? '1' : '0');
      });
      updateBridge(ci);
      if (nowLabel) nowLabel.textContent = `${fmt(starts[ci])} ${titles[ci]}`;
    }
    chapterBtns[ci]?.style.setProperty('--p', p);
    segs[ci]?.style.setProperty('--p', p);
  }

  /** 지금 보는 장면과 이어지는 아래 장으로 다리를 놓는다(예: 테마 장면 → 02 내 취향) */
  function updateBridge(ci) {
    if (!bridge || !bridgeLabel) return;
    const btn = chapterBtns[ci];
    const href = btn?.dataset.go || defaultBridge.href;
    const label = btn?.dataset.goLabel || defaultBridge.label;
    if (bridge.getAttribute('href') === href && bridgeLabel.textContent === label) return;
    bridge.setAttribute('href', href);
    bridgeLabel.textContent = label;
    bridgeLabel.classList.remove('is-swap');
    void bridgeLabel.offsetWidth; // 같은 연출을 다시 켜려고 한 번 읽어 둔다
    bridgeLabel.classList.add('is-swap');
  }

  // ── 플레이어 메시지 ──────────────────────────────────────────────
  const post = (/** @type {object} */ msg) => iframe?.contentWindow?.postMessage(JSON.stringify(msg), ORIGIN);
  const command = (/** @type {string} */ func, /** @type {unknown[]} */ args = []) => post({ event: 'command', func, args, id: 1, channel: 'widget' });

  function startHandshake() {
    window.clearInterval(handshake);
    let tries = 0;
    const ping = () => {
      post({ event: 'listening', id: 1, channel: 'widget' });
      if (talking || ++tries > 40) window.clearInterval(handshake);
    };
    ping();
    handshake = window.setInterval(ping, 250);
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== ORIGIN || !iframe || e.source !== iframe.contentWindow) return;
    let data;
    try {
      data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
    } catch {
      return;
    }
    if (!data || typeof data !== 'object') return;
    if (!talking) {
      talking = true;
      window.clearInterval(handshake);
      command('addEventListener', ['onStateChange']);
    }
    const info = data.info;
    if (data.event === 'onStateChange' && typeof info === 'number') setState(info);
    if ((data.event === 'infoDelivery' || data.event === 'initialDelivery') && info && typeof info === 'object') {
      if (typeof info.playbackRate === 'number' && info.playbackRate > 0) rate = info.playbackRate;
      if (typeof info.currentTime === 'number') {
        lastTime = info.currentTime;
        lastStamp = performance.now();
      }
      if (typeof info.playerState === 'number') setState(info.playerState);
      if (state !== ST.PLAYING) paint(lastTime);
    }
  });

  function setState(s) {
    if (s === state) return;
    state = s;
    root.dataset.filmState = String(s);
    window.cancelAnimationFrame(raf);
    if (s === ST.PLAYING) {
      lastStamp = performance.now();
      if (endCard) endCard.hidden = true;
      loop();
    }
    if (s === ST.ENDED) {
      paint(duration);
      showEnd();
    }
    dockCheck();
  }

  /** 메시지 사이를 시간으로 이어 그려 띠가 뚝뚝 끊기지 않게 한다(재생 중에만 돈다) */
  function loop() {
    raf = window.requestAnimationFrame(() => {
      if (state !== ST.PLAYING) return;
      paint(Math.min(duration, lastTime + ((performance.now() - lastStamp) / 1000) * rate));
      loop();
    });
  }

  // ── 재생 · 장면 이동 ─────────────────────────────────────────────
  function embedUrl(start) {
    const params = new URLSearchParams({
      autoplay: '1',
      start: String(Math.max(0, Math.floor(start))),
      rel: '0',
      playsinline: '1',
      enablejsapi: '1',
      hl: 'ko',
      cc_lang_pref: 'ko',
    });
    if (/^https?:$/.test(location.protocol)) params.set('origin', location.origin);
    return `${ORIGIN}/embed/${encodeURIComponent(videoId)}?${params}`;
  }

  function mount(start) {
    root.classList.add('is-playing');
    dockDismissed = false;
    if (endCard) endCard.hidden = true;
    if (iframe) {
      seek(start);
      return;
    }
    iframe = document.createElement('iframe');
    iframe.src = embedUrl(start);
    iframe.title = '소개 영상: 할 일부터 학급 툴킷까지? 올인원 Tidy Task';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen; web-share';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.addEventListener('load', startHandshake);
    frameHost.append(iframe);
    lastTime = start;
    lastStamp = performance.now();
    paint(start);
    // 키보드로 누른 사람은 곧바로 플레이어 안에서 조작할 수 있게(스페이스로 멈춤 등)
    window.requestAnimationFrame(() => iframe?.focus({ preventScroll: true }));
  }

  function seek(t) {
    if (!iframe) {
      mount(t);
      return;
    }
    if (endCard) endCard.hidden = true;
    dockDismissed = false;
    lastTime = t;
    lastStamp = performance.now();
    paint(t);
    if (talking) {
      command('seekTo', [t, true]);
      command('playVideo');
    } else {
      // 메시지가 안 통하면 시작 시각을 바꿔 다시 불러온다(영상은 그 장면부터 다시 재생)
      iframe.src = embedUrl(t);
    }
  }

  function showEnd() {
    if (!endCard) return;
    endCard.hidden = false;
    // 끝 화면이 뜨면 첫 단추로 초점을 옮겨, 키보드 사용자도 바로 다음 걸음을 고를 수 있게
    const first = /** @type {HTMLElement|null} */ (endCard.querySelector('a:not([hidden]), button'));
    if (document.activeElement === iframe) first?.focus({ preventScroll: true });
  }

  facade.addEventListener('click', () => mount(0));
  chapterBtns.forEach((btn, i) => {
    btn.addEventListener('click', () => seek(starts[i]));
    // 재생 전에도 목차에 손을 올리면 띠의 해당 구간이 밝아진다
    const hint = (on) => segs[i]?.classList.toggle('is-hint', on);
    btn.addEventListener('pointerenter', () => hint(true));
    btn.addEventListener('pointerleave', () => hint(false));
    btn.addEventListener('focus', () => hint(true));
    btn.addEventListener('blur', () => hint(false));
  });
  q('[data-film-replay]')?.addEventListener('click', () => seek(0));
  // 끝 화면의 "브라우저에서 체험"은 아래로 내려가므로 작은 화면이 뒤따라오지 않게 한다
  q('[data-film-try]')?.addEventListener('click', () => { dockDismissed = true; dockCheck(); });

  // ── 장면 띠: 누른 곳부터 재생, 올리면 그 시각과 장면 이름 ─────────────
  if (timeline) {
    const timeAt = (/** @type {number} */ clientX) => {
      const r = timeline.getBoundingClientRect();
      return clamp01((clientX - r.left) / Math.max(1, r.width)) * duration;
    };
    timeline.addEventListener('click', (e) => seek(Math.min(duration - 1, timeAt(e.clientX))));
    timeline.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !tip) return;
      const t = timeAt(e.clientX);
      const r = timeline.getBoundingClientRect();
      tip.textContent = `${fmt(t)} · ${titles[chapterAt(t)]}`;
      timeline.style.setProperty('--tip-x', `${Math.round(e.clientX - r.left)}px`);
      timeline.classList.add('is-hover');
    });
    timeline.addEventListener('pointerleave', () => timeline.classList.remove('is-hover'));
  }

  // ── 작은 화면(재생 중 상영관을 벗어나면 오른쪽 아래로 따라온다) ─────────
  function setDocked(on) {
    if (root.classList.contains('is-docked') === on) return;
    root.classList.toggle('is-docked', on);
    if (on && typeof player.animate === 'function') {
      player.animate(
        [{ transform: 'translateY(24px) scale(0.92)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    }
  }
  function dockCheck() {
    const active = state === ST.PLAYING || state === ST.BUFFERING;
    const keep = root.classList.contains('is-docked') && state === ST.PAUSED;
    setDocked(Boolean(iframe) && !screenVisible && !dockDismissed && window.innerWidth >= DOCK_MIN_WIDTH && (active || keep));
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      screenVisible = entry.isIntersecting;
      if (screenVisible) dockDismissed = false; // 상영관으로 돌아오면 다음에 다시 따라올 수 있게
      dockCheck();
    }, { rootMargin: '-72px 0px 0px 0px', threshold: 0 }).observe(screen);
  }
  window.addEventListener('resize', dockCheck, { passive: true });
  q('[data-film-return]')?.addEventListener('click', () => {
    screen.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  q('[data-film-close]')?.addEventListener('click', () => {
    command('pauseVideo');
    dockDismissed = true;
    dockCheck();
  });

  // ── 재생 전 손맛: 화면이 마우스 쪽으로 살짝 기울고, 재생 단추가 따라온다(정밀 포인터에서만) ──
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const play = /** @type {HTMLElement|null} */ (facade.querySelector('.film__play'));
    let frame = 0;
    /** @type {PointerEvent|null} */
    let pending = null;
    const apply = () => {
      frame = 0;
      const e = pending;
      if (!e || root.classList.contains('is-playing')) return;
      const r = screen.getBoundingClientRect();
      const nx = clamp01((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = clamp01((e.clientY - r.top) / r.height) * 2 - 1;
      screen.style.setProperty('--ry', `${(nx * 2.4).toFixed(2)}deg`);
      screen.style.setProperty('--rx', `${(-ny * 1.8).toFixed(2)}deg`);
      if (play) {
        const pr = play.getBoundingClientRect();
        const dx = e.clientX - (pr.left + pr.width / 2 - (parseFloat(play.style.getPropertyValue('--mx')) || 0));
        const dy = e.clientY - (pr.top + pr.height / 2 - (parseFloat(play.style.getPropertyValue('--my')) || 0));
        play.style.setProperty('--mx', `${Math.max(-14, Math.min(14, dx * 0.08)).toFixed(1)}px`);
        play.style.setProperty('--my', `${Math.max(-10, Math.min(10, dy * 0.08)).toFixed(1)}px`);
      }
    };
    facade.addEventListener('pointermove', (e) => {
      pending = e;
      if (!frame) frame = window.requestAnimationFrame(apply);
    });
    facade.addEventListener('pointerleave', () => {
      pending = null;
      screen.style.removeProperty('--rx');
      screen.style.removeProperty('--ry');
      play?.style.removeProperty('--mx');
      play?.style.removeProperty('--my');
    });

    // 화면 뒤 빛이 마우스를 천천히 따라간다(상영관 안에서만)
    let glowFrame = 0;
    root.addEventListener('pointermove', (e) => {
      if (glowFrame) return;
      glowFrame = window.requestAnimationFrame(() => {
        glowFrame = 0;
        const r = root.getBoundingClientRect();
        root.style.setProperty('--gx', `${Math.round((e.clientX - r.left - r.width / 2) * 0.18)}px`);
        root.style.setProperty('--gy', `${Math.round((e.clientY - r.top - r.height / 2) * 0.12)}px`);
      });
    });
  }
}
