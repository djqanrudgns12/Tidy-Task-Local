// 3단 모션 스위치 (auto | reduced | full) — 학교 PC의 기본 모션 축소 환경에서도
// 사용자가 명시적으로 전환할 수 있고, 축소판에서도 완성 키노트 레이아웃을 유지합니다.

const STORAGE_KEY = 'tidy-landing-motion-pref';

function readStoredPref() {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === 'auto' || v === 'reduced' || v === 'full') return v;
  } catch {
    // Safari 쿠키 차단 등 저장소 접근 불가 환경 무시
  }
  return 'auto';
}

function resolveEffectiveMotion(pref) {
  if (pref === 'full') return 'full';
  if (pref === 'reduced') return 'reduced';
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
  } catch {
    return 'full';
  }
}

export function initMotionPreference() {
  const root = document.documentElement;
  let pref = readStoredPref();

  function apply(nextPref, persist = false) {
    pref = nextPref;
    if (persist) {
      try {
        window.localStorage.setItem(STORAGE_KEY, pref);
      } catch {
        // 무시
      }
    }
    const effective = resolveEffectiveMotion(pref);
    root.dataset.motionPref = pref;
    root.dataset.motion = effective;

    document.querySelectorAll('[data-motion-set]').forEach((btn) => {
      const on = btn.getAttribute('data-motion-set') === pref;
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('is-on', on);
    });

    window.dispatchEvent(new CustomEvent('tidy:motion-change', { detail: { pref, effective } }));
  }

  apply(pref, false);

  document.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-motion-set]') : null;
    if (!btn) return;
    const val = btn.getAttribute('data-motion-set');
    if (val === 'auto' || val === 'reduced' || val === 'full') {
      apply(val, true);
    }
  });

  try {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener('change', () => {
      if (pref === 'auto') apply('auto', false);
    });
  } catch {
    // 구형 브라우저 무시
  }

  return {
    getPref: () => pref,
    getEffective: () => root.dataset.motion || 'full',
    setPref: (next) => apply(next, true),
  };
}
