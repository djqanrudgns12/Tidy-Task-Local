// 결정론적 적응형 헤더(문서 좌표 구간표 + 단일 판정선) & 스크롤 진행 레일 & 모바일 드로어.
// IntersectionObserver는 빠른 스크롤·앵커 점프 시 경계 깜박임을 유발하므로 문서 좌표 구간표만 사용합니다.

export function initHeaderNav() {
  const header = document.querySelector('[data-nav]');
  const progressBar = document.querySelector('[data-progress-bar]');
  // 장마다 한 칸씩 채워지는 진행 막대(01 내 책상 ~ 04 설치 안내)
  const chapterFills = [...document.querySelectorAll('[data-ch-fill]')];
  const spyLinks = [...document.querySelectorAll('[data-spy]')];
  const drawer = document.querySelector('[data-nav-drawer]');
  const menuBtn = document.querySelector('[data-nav-toggle]');
  if (!header) return;

  const HEADER_MID_Y = 44;
  let bands = [];
  let chapters = [];
  let docMaxScroll = 1;
  let lastTone = '';
  let lastChapter = '';
  let navLock = null;
  let navLockTimer = 0;
  let rafId = 0;
  let heroToneOverride = null;

  function measure() {
    const scrollY = window.scrollY;
    const bandEls = [...document.querySelectorAll('[data-band-tone]')];
    bands = bandEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        top: r.top + scrollY,
        bottom: r.bottom + scrollY,
        tone: el.getAttribute('data-band-tone') || 'dark',
        isHero: el.hasAttribute('data-hero'),
      };
    });

    const chapEls = [...document.querySelectorAll('[data-chapter]')];
    chapters = chapEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.getAttribute('data-chapter') || el.id,
        top: r.top + scrollY,
        bottom: r.bottom + scrollY,
      };
    });

    docMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    update();
  }

  function bandAt(y) {
    for (let i = 0; i < bands.length; i++) {
      if (y >= bands[i].top && y < bands[i].bottom) return bands[i];
    }
    return bands[bands.length - 1] || { tone: 'paper', isHero: false };
  }

  function chapterAt(y) {
    let matched = chapters[0]?.id || '';
    for (let i = 0; i < chapters.length; i++) {
      if (y >= chapters[i].top) matched = chapters[i].id;
    }
    return matched;
  }

  function update() {
    rafId = 0;
    const y = window.scrollY;
    const ratio = Math.min(1, Math.max(0, y / docMaxScroll));

    if (progressBar) {
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    const probe = y + window.innerHeight * 0.35;
    for (const el of chapterFills) {
      const ch = chapters.find((c) => c.id === el.dataset.chFill);
      if (!ch) continue;
      const p = Math.min(1, Math.max(0, (probe - ch.top) / Math.max(1, ch.bottom - ch.top)));
      el.style.setProperty('--p', p.toFixed(3));
    }

    header.classList.toggle('is-scrolled', y > 24);

    const activeBand = bandAt(y + HEADER_MID_Y);
    const tone = activeBand.isHero && heroToneOverride ? heroToneOverride : activeBand.tone;
    if (tone !== lastTone) {
      lastTone = tone;
      header.dataset.navTone = tone;
    }

    const activeChapter = navLock || chapterAt(y + window.innerHeight * 0.35);
    if (activeChapter !== lastChapter) {
      lastChapter = activeChapter;
      spyLinks.forEach((a) => {
        const on = a.getAttribute('data-spy') === activeChapter;
        a.classList.toggle('is-active', on);
        if (on) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }
  }

  function scheduleUpdate() {
    if (!rafId) rafId = requestAnimationFrame(update);
  }

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', measure, { passive: true });
  window.addEventListener('load', measure, { once: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(measure).catch(() => {});
  }

  // FAQ <details> 열림 · 아일랜드 마운트 등으로 문서 높이가 변하면 구간표 자동 재측정
  if (typeof ResizeObserver === 'function') {
    let roTimer = 0;
    const ro = new ResizeObserver(() => {
      clearTimeout(roTimer);
      roTimer = setTimeout(measure, 120);
    });
    ro.observe(document.body);
  }

  // 앵커 클릭 시 목표 챕터 즉시 잠금 → 경유 챕터 깜박임 제거
  function lockChapter(id) {
    if (!id) return;
    navLock = id;
    update();
    clearTimeout(navLockTimer);
    navLockTimer = setTimeout(() => {
      navLock = null;
      update();
    }, 950);
  }

  window.addEventListener('scrollend', () => {
    if (navLock) {
      clearTimeout(navLockTimer);
      navLock = null;
      update();
    }
  }, { passive: true });

  spyLinks.forEach((a) => {
    a.addEventListener('click', () => {
      lockChapter(a.getAttribute('data-spy'));
      setDrawer(false);
    });
  });

  // 히어로 라이트/다크 토글과 헤더 톤 동기화
  window.addEventListener('tidy:hero-tone', (e) => {
    heroToneOverride = e.detail?.tone || null;
    update();
  });

  // 모바일 드로어
  function setDrawer(open) {
    if (!drawer || !menuBtn) return;
    drawer.hidden = !open;
    drawer.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('is-drawer-open', open);
  }

  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => setDrawer(drawer.hidden));
    drawer.addEventListener('click', (e) => {
      if (e.target === drawer || (e.target instanceof Element && e.target.closest('a[href^="#"]'))) {
        setDrawer(false);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !drawer.hidden) setDrawer(false);
    });
  }

  // 다운로드 시작 안내 토스트
  const toastEl = document.querySelector('[data-dl-toast]');
  let toastTimer = 0;
  window.addEventListener('tidy:download-start', (e) => {
    if (!toastEl) return;
    const msg = toastEl.querySelector('[data-dl-toast-msg]');
    const fileName = e.detail?.fileName || (e.detail?.url ? e.detail.url.split('/').pop() : '');
    if (msg && fileName) {
      msg.textContent = `${fileName} — 곧 다운로드가 시작돼요. Edge 경고가 뜨면 [⋯ → 유지 → ∨ → 그래도 계속], Windows 보호 창은 [추가 정보 → 실행]을 눌러 주세요.`;
    }
    toastEl.hidden = false;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-show');
      setTimeout(() => { toastEl.hidden = true; }, 320);
    }, 9000);
  });

  measure();
}
