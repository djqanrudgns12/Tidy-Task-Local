// 지연 로드 모션 엔진 (LCP 이후 유휴 시점 마운트)
// - GSAP 3.14 + ScrollTrigger: Act 00(히어로 Sticky) · Act 01(하루 스토리 트랙) 스크럽 전담
// - 글꼴 스플릿 플랩 11종 순환 엔진
// - 4대 숫자 카운트업 · 스포트라이트 · View Transitions 라이트박스/모달 · 마키 일시정지
// - 성능 거버너 (p95 > 24ms 자동 하향) + ?motion-debug HUD (LoAF 50ms 초과 측정)

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const FLAP_STEPS = [
  { word: '메모', font: "'Flap-Paperlogy', sans-serif", label: '페이퍼로지' },
  { word: '타이머', font: "'Flap-BMDOHYEON', sans-serif", label: '배달의민족 도현' },
  { word: 'D-Day', font: "'Flap-BMJUA', sans-serif", label: '배달의민족 주아' },
  { word: '뽑기', font: "'Flap-Dongdong', sans-serif", label: 'Cafe24 동동' },
  { word: '투표', font: "'Flap-Elice', sans-serif", label: '엘리스 DX 널리' },
  { word: '자리', font: "'Flap-BMYEONSUNG', sans-serif", label: '배달의민족 연성' },
  { word: '알림장', font: "'Flap-RIDI', serif", label: '리디바탕' },
  { word: '수업', font: "'Flap-Ssukssuk', sans-serif", label: 'Cafe24 쑥쑥' },
  { word: '급식', font: "'Flap-BMEULJIRO', sans-serif", label: '배달의민족 을지로' },
  { word: '하루', font: "'Flap-Danjunghae', serif", label: 'Cafe24 단정해' },
  { word: '책상', font: "'Flap-Eulyoo', serif", label: '을유1945' },
];

export function initMotionEngine() {
  const root = document.documentElement;
  let gsapCtx = null;

  const isReduced = () => root.dataset.motion === 'reduced';

  // ── 1. 성능 거버너 & ?motion-debug HUD ──────────────────────
  const debugMode = new URLSearchParams(location.search).has('motion-debug');
  let loafOver50 = 0;
  let totalFrames = 0;
  let hudEl = null;

  if (debugMode) {
    hudEl = document.createElement('aside');
    hudEl.className = 'motion-debug-hud';
    hudEl.setAttribute('aria-live', 'off');
    document.body.appendChild(hudEl);
  }

  try {
    if (typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) loafOver50++;
        }
      });
      po.observe({ type: 'long-animation-frame', buffered: true });
    }
  } catch {
    // LoAF 미지원 브라우저 무시
  }

  // 초기 2초 스크롤 p95 측정 → 저사양 기기 자동 lite 등급 전환
  const frameDts = [];
  let govStart = 0;
  let prevTs = 0;
  let govDone = false;
  function sampleGovernor(ts) {
    if (!govStart) govStart = ts;
    if (prevTs) {
      const dt = ts - prevTs;
      if (dt > 0 && dt < 250) {
        frameDts.push(dt);
        totalFrames++;
      }
    }
    prevTs = ts;
    if (ts - govStart < 2200) {
      requestAnimationFrame(sampleGovernor);
    } else if (!govDone) {
      govDone = true;
      frameDts.sort((a, b) => a - b);
      const p95 = frameDts[Math.floor(frameDts.length * 0.95)] || 16.7;
      const lowMem = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4;
      const lowCpu = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
      if (p95 > 24 || (lowMem && lowCpu && p95 > 19)) {
        root.dataset.perf = 'lite';
      }
    }
  }
  window.addEventListener('scroll', () => {
    if (!govStart) requestAnimationFrame(sampleGovernor);
  }, { passive: true, once: true });

  // ── 2. 히어로 글꼴 스플릿 플랩 ─────────────────────────────
  const flapWord = document.querySelector('[data-flap-word]');
  const flapBadge = document.querySelector('[data-flap-badge]');
  const flapTrigger = document.querySelector('[data-flap-trigger]');
  let flapIdx = 0;
  let flapTimer = 0;
  let flapVisible = true;

  function setFlap(idx) {
    if (!flapWord) return;
    const item = FLAP_STEPS[idx % FLAP_STEPS.length];
    flapWord.classList.remove('is-flipping');
    void flapWord.offsetWidth;
    flapWord.textContent = item.word;
    flapWord.style.fontFamily = item.font;
    if (!isReduced()) flapWord.classList.add('is-flipping');
    if (flapBadge) flapBadge.textContent = item.label;
  }

  if (flapWord) {
    const heroEl = document.querySelector('[data-hero]');
    if (heroEl && typeof IntersectionObserver === 'function') {
      new IntersectionObserver((entries) => {
        flapVisible = entries[0]?.isIntersecting ?? true;
      }, { threshold: 0.05 }).observe(heroEl);
    }
    flapTimer = window.setInterval(() => {
      if (!flapVisible || isReduced() || document.hidden) return;
      flapIdx = (flapIdx + 1) % FLAP_STEPS.length;
      setFlap(flapIdx);
    }, 2200);

    if (flapTrigger) {
      flapTrigger.addEventListener('click', () => {
        flapIdx = (flapIdx + 1) % FLAP_STEPS.length;
        setFlap(flapIdx);
      });
    }
  }

  // 히어로 데스크 라이트/다크 미리보기 토글
  const heroToneBtns = [...document.querySelectorAll('[data-hero-tone-set]')];
  const heroStage = document.querySelector('[data-hero-stage]');
  heroToneBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tone = btn.getAttribute('data-hero-tone-set') || 'dark';
      heroToneBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      if (heroStage) heroStage.dataset.previewTone = tone;
      window.dispatchEvent(new CustomEvent('tidy:hero-tone', { detail: { tone } }));
    });
  });

  // ── 3. Act 01 선생님의 하루 인터랙티브 선택 & 교시 전환 ────
  const dayItems = [...document.querySelectorAll('[data-day-step]')];
  const daySlides = [...document.querySelectorAll('[data-day-slide]')];
  let activeDay = 0;
  let dayPinnedByUser = false;

  function activateDay(idx, fromUser = false) {
    if (idx < 0 || idx >= dayItems.length) return;
    if (fromUser) dayPinnedByUser = true;
    activeDay = idx;
    dayItems.forEach((el, i) => {
      el.dataset.active = String(i === idx);
      const btn = el.querySelector('button');
      if (btn) btn.setAttribute('aria-expanded', String(i === idx));
    });
    daySlides.forEach((el, i) => {
      el.classList.toggle('is-active', i === idx);
      const vid = el.querySelector('video');
      if (vid) {
        if (i === idx && !isReduced() && !el.dataset.paused) vid.play().catch(() => {});
        else vid.pause();
      }
    });
  }

  dayItems.forEach((el, i) => {
    const btn = el.querySelector('button');
    if (btn) btn.addEventListener('click', () => activateDay(i, true));
  });

  // ── 4. GSAP ScrollTrigger 2대 Sticky 장면 (Act 00 · Act 01) ─
  function buildScrollScenes() {
    if (gsapCtx) {
      gsapCtx.revert();
      gsapCtx = null;
    }
    if (isReduced()) {
      // 축소판: 정적 완성 키노트 상태로 깔끔히 복원
      document.querySelectorAll('[data-hero-frame]').forEach((el) => {
        el.style.transform = '';
      });
      activateDay(0, false);
      return;
    }

    gsapCtx = gsap.context(() => {
      const mm = gsap.matchMedia();

      // 데스크톱(>=960px)에서만 Sticky 스크럽 실행, 모바일은 선형 완성 레이아웃 유지
      mm.add('(min-width: 960px)', () => {
        const hero = document.querySelector('[data-hero]');
        const maskBox = document.querySelector('[data-hero-mask]');
        const shotInner = document.querySelector('[data-hero-shot-inner]');
        const heroCopy = document.querySelector('[data-hero-copy]');
        const callouts = [...document.querySelectorAll('[data-hero-callout]')];

        if (hero && maskBox && shotInner) {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: hero,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.25,
              onUpdate: (self) => {
                if (hudEl) {
                  hudEl.textContent = `HERO p=${self.progress.toFixed(2)} | LoAF>50ms=${loafOver50} | perf=${root.dataset.perf || 'full'}`;
                }
              },
            },
          });

          // GPU 합성 전용: 둥근 마스크 scale + 안쪽 이미지 역scale (clip-path 매프레임 재페인트 회피)
          tl.to(heroCopy, { y: -36, opacity: 0.22, ease: 'none', duration: 0.45 }, 0.08)
            .fromTo(maskBox, { scale: 0.88, y: 24 }, { scale: 1.04, y: -12, ease: 'none', duration: 0.7 }, 0.05)
            .fromTo(shotInner, { scale: 1.13 }, { scale: 1.0, ease: 'none', duration: 0.7 }, 0.05);

          callouts.forEach((chip, i) => {
            tl.fromTo(
              chip,
              { y: 18, opacity: 0.25, scale: 0.94 },
              { y: 0, opacity: 1, scale: 1, ease: 'none', duration: 0.25 },
              0.38 + i * 0.1,
            );
          });
        }

        const dayTrack = document.querySelector('[data-day-track]');
        const dayMeters = [...document.querySelectorAll('[data-day-meter]')];
        if (dayTrack && dayItems.length > 0) {
          ScrollTrigger.create({
            trigger: dayTrack,
            start: 'top top',
            end: 'bottom bottom',
            scrub: true,
            onUpdate: (self) => {
              const p = self.progress;
              const seg = 1 / dayItems.length;
              const idx = Math.min(dayItems.length - 1, Math.floor(p * dayItems.length));
              if (!dayPinnedByUser && idx !== activeDay) {
                activateDay(idx, false);
              }
              dayMeters.forEach((m, i) => {
                const local = Math.min(1, Math.max(0, (p - i * seg) / seg));
                m.style.transform = `scaleX(${local.toFixed(3)})`;
              });
            },
          });
        }
      });

      // 명렬표 4형식 -> 6도구 SVG 라인 드로잉 (Act 04)
      const flowPaths = [...document.querySelectorAll('[data-flow-line]')];
      if (flowPaths.length) {
        flowPaths.forEach((pathEl) => {
          const len = pathEl.getTotalLength ? pathEl.getTotalLength() : 220;
          pathEl.style.strokeDasharray = `${len}`;
          gsap.fromTo(
            pathEl,
            { strokeDashoffset: len },
            {
              strokeDashoffset: 0,
              ease: 'power2.out',
              duration: 1.1,
              scrollTrigger: {
                trigger: pathEl.closest('section') || pathEl,
                start: 'top 76%',
                once: true,
              },
            },
          );
        });
      }
    });
  }

  buildScrollScenes();
  window.addEventListener('tidy:motion-change', () => buildScrollScenes());

  // ── 5. 숫자 카운트업 (초기 HTML 완성 수치 보존 → 진입 시 0→목표 재생) ─
  const countEls = [...document.querySelectorAll('[data-count]')];
  if (countEls.length && typeof IntersectionObserver === 'function') {
    const countIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        countIO.unobserve(e.target);
        if (isReduced()) return;
        const el = e.target;
        const target = Number(el.getAttribute('data-count'));
        if (!Number.isFinite(target) || target <= 0) return;
        const start = performance.now();
        const dur = 1150;
        const tick = (now) => {
          const t = Math.min(1, (now - start) / dur);
          const eased = 1 - Math.pow(1 - t, 3);
          el.textContent = String(Math.round(target * eased));
          if (t < 1) requestAnimationFrame(tick);
        };
        el.textContent = '0';
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.55 });
    countEls.forEach((el) => countIO.observe(el));
  }

  // ── 6. 포인터 스포트라이트 (--mx, --my) & 히어로 3D 마이크로 틸트 ─
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer) {
    document.querySelectorAll('[data-spot]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
        card.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
      }, { passive: true });
    });

    const tiltBox = document.querySelector('[data-hero-mask]');
    if (tiltBox) {
      let tiltRaf = 0;
      tiltBox.addEventListener('pointermove', (e) => {
        if (isReduced()) return;
        const r = tiltBox.getBoundingClientRect();
        const nx = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
        const ny = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
        if (tiltRaf) cancelAnimationFrame(tiltRaf);
        tiltRaf = requestAnimationFrame(() => {
          tiltBox.style.setProperty('--gx', `${Math.round((nx + 0.5) * 100)}%`);
          tiltBox.style.setProperty('--gy', `${Math.round((ny + 0.5) * 100)}%`);
          tiltBox.style.transform = `rotateX(${(-ny * 3.4).toFixed(2)}deg) rotateY(${(nx * 4.2).toFixed(2)}deg)`;
        });
      }, { passive: true });
      tiltBox.addEventListener('pointerleave', () => {
        tiltBox.style.transform = '';
      });
    }
  }

  // 직군별 추천 페르소나 인터랙티브 필터 (Act 06)
  const roleBtns = [...document.querySelectorAll('[data-role-filter]')];
  const roleCards = [...document.querySelectorAll('[data-role-card]')];
  roleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-role-filter') || 'all';
      roleBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      roleCards.forEach((card) => {
        const hit = target !== 'all' && card.getAttribute('data-role-card') === target;
        card.classList.toggle('is-highlight', hit);
      });
    });
  });

  // ── 7. 마키 일시정지 버튼 (WCAG 2.2.2) ─────────────────────
  document.querySelectorAll('[data-marquee-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetSel = btn.getAttribute('data-marquee-toggle');
      const scope = targetSel ? document.querySelector(targetSel) : btn.closest('section');
      if (!scope) return;
      const paused = scope.classList.toggle('is-marquee-paused');
      btn.setAttribute('aria-pressed', String(paused));
      btn.textContent = paused ? '▶ 흐름 재개' : '⏸ 흐름 멈춤';
    });
  });

  // ── 8. 4K 갤러리 필터 + View Transitions 라이트박스 ────────
  const filterBtns = [...document.querySelectorAll('[data-gal-filter]')];
  const galCards = [...document.querySelectorAll('[data-gal-cat]')];

  function applyFilter(cat) {
    filterBtns.forEach((b) => {
      const on = b.getAttribute('data-gal-filter') === cat;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const updateDom = () => {
      galCards.forEach((card) => {
        const show = cat === 'all' || card.getAttribute('data-gal-cat') === cat;
        card.hidden = !show;
      });
    };
    if (!isReduced() && typeof document.startViewTransition === 'function') {
      document.startViewTransition(updateDom);
    } else {
      updateDom();
    }
  }
  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyFilter(btn.getAttribute('data-gal-filter') || 'all'));
  });

  const lightbox = document.querySelector('[data-lightbox]');
  const lbImg = lightbox?.querySelector('[data-lb-img]');
  const lbTitle = lightbox?.querySelector('[data-lb-title]');
  const lbDesc = lightbox?.querySelector('[data-lb-desc]');
  const lbTip = lightbox?.querySelector('[data-lb-tip]');
  const lbJump = lightbox?.querySelector('[data-lb-jump]');
  let lbIndex = 0;

  function visibleGalCards() {
    return galCards.filter((c) => !c.hidden);
  }

  function openLightbox(card) {
    if (!lightbox || !lbImg) return;
    const list = visibleGalCards();
    lbIndex = Math.max(0, list.indexOf(card));
    const show = () => {
      lbImg.src = card.getAttribute('data-lb-src') || card.querySelector('img')?.src || '';
      lbImg.alt = card.querySelector('img')?.alt || '';
      if (lbTitle) lbTitle.textContent = card.getAttribute('data-lb-title') || '';
      if (lbDesc) lbDesc.textContent = card.getAttribute('data-lb-desc') || '';
      if (lbTip) lbTip.textContent = card.getAttribute('data-lb-tip') || '';
      if (lbJump) {
        const href = card.getAttribute('data-lb-href') || '';
        lbJump.hidden = !href;
        if (href) lbJump.setAttribute('href', href);
      }
      if (!lightbox.open) lightbox.showModal();
    };
    if (!isReduced() && typeof document.startViewTransition === 'function') {
      document.startViewTransition(show);
    } else {
      show();
    }
  }

  galCards.forEach((card) => {
    const btn = card.querySelector('[data-gal-open]') || card;
    btn.addEventListener('click', () => openLightbox(card));
  });

  lightbox?.querySelector('[data-lb-close]')?.addEventListener('click', () => lightbox.close());
  lbJump?.addEventListener('click', () => lightbox?.close());
  lightbox?.querySelector('[data-lb-prev]')?.addEventListener('click', () => {
    const list = visibleGalCards();
    if (!list.length) return;
    openLightbox(list[(lbIndex - 1 + list.length) % list.length]);
  });
  lightbox?.querySelector('[data-lb-next]')?.addEventListener('click', () => {
    const list = visibleGalCards();
    if (!list.length) return;
    openLightbox(list[(lbIndex + 1) % list.length]);
  });
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) lightbox.close();
  });

  // ── 9. 공식 소개 영상 시어터 & 히어로 모달 (YouTube 라이트 파사드 + 챕터 점프) ─
  function mountFilmPlayer(host, { ytId, startSec = 0, localSrc = '' }) {
    if (!host) return;
    if (localSrc) {
      host.innerHTML = '';
      const vid = document.createElement('video');
      vid.src = localSrc;
      vid.controls = true;
      vid.playsInline = true;
      vid.autoplay = true;
      vid.className = 'film-media';
      vid.addEventListener('loadedmetadata', () => {
        if (startSec > 0) vid.currentTime = startSec;
      }, { once: true });
      host.appendChild(vid);
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.className = 'film-media';
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?autoplay=1&rel=0&start=${Math.max(0, Math.floor(startSec))}`;
    iframe.title = 'Tidy Task 공식 소개 영상';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    host.innerHTML = '';
    host.appendChild(iframe);
  }

  const filmStage = document.querySelector('[data-film-stage]');
  const filmTabs = [...document.querySelectorAll('[data-film-tab]')];
  let activeFilm = { ytId: 'O_snQZp20_k', localSrc: filmStage?.getAttribute('data-film-local') || '' };

  filmTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      filmTabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', String(on));
      });
      const kind = tab.getAttribute('data-film-tab');
      if (kind === 'new') {
        activeFilm = { ytId: '', localSrc: tab.getAttribute('data-src') || '' };
      } else {
        activeFilm = { ytId: tab.getAttribute('data-yt') || 'O_snQZp20_k', localSrc: '' };
      }
      if (filmStage?.dataset.mounted === '1') {
        mountFilmPlayer(filmStage, activeFilm);
      }
    });
  });

  document.querySelector('[data-film-play]')?.addEventListener('click', () => {
    if (!filmStage) return;
    filmStage.dataset.mounted = '1';
    mountFilmPlayer(filmStage, activeFilm);
  });

  document.querySelectorAll('[data-film-seek]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!filmStage) return;
      const sec = Number(btn.getAttribute('data-film-seek')) || 0;
      const existingVid = filmStage.querySelector('video');
      if (existingVid) {
        existingVid.currentTime = sec;
        existingVid.play().catch(() => {});
        return;
      }
      filmStage.dataset.mounted = '1';
      mountFilmPlayer(filmStage, { ...activeFilm, startSec: sec });
    });
  });

  // ── 10. 개인정보 3단 투명성 탭 (Act 07) ───────────────────
  const trustTabs = [...document.querySelectorAll('[data-trust-tab]')];
  const trustPanels = [...document.querySelectorAll('[data-trust-panel]')];
  trustTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-trust-tab');
      trustTabs.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
      });
      trustPanels.forEach((p) => {
        p.hidden = p.getAttribute('data-trust-panel') !== id;
      });
    });
  });

  return () => {
    clearInterval(flapTimer);
    if (gsapCtx) gsapCtx.revert();
  };
}
