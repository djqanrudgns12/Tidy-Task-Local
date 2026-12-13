import './styles/tokens.css';
import './styles/typography.css';
import './styles/landing.css';

import { initMotionPreference } from './boot/motion-pref.js';
import { initHeaderNav } from './boot/header-nav.js';
import { initReleaseLinks } from './boot/release-links.js';

// 1) 초기 프레임 즉시 부트: 모션 3단 스위치 · 적응형 헤더 · 최신 GitHub 릴리스 링크
initMotionPreference();
initHeaderNav();
initReleaseLinks();

// 2) 첫 페인트 이후 모션 엔진(GSAP ScrollTrigger · 스플릿 플랩 · 갤러리 · 영상 시어터) 지연 로드
function bootMotion() {
  import('./motion/index.js')
    .then(({ initMotionEngine }) => initMotionEngine())
    .catch((err) => console.error('motion init error', err));
}

if (typeof window.requestIdleCallback === 'function') {
  window.requestIdleCallback(bootMotion, { timeout: 600 });
} else {
  requestAnimationFrame(() => setTimeout(bootMotion, 40));
}

// 3) 4개 Svelte 5 풀인터랙티브 아일랜드: 뷰포트 1화면 이내 진입 시 지연 마운트 (LCP 예산 보호)
const ISLAND_LOADERS = {
  memo: () => import('./islands/MemoIsland.svelte'),
  atelier: () => import('./islands/AtelierIsland.svelte'),
  bento: () => import('./islands/BentoIsland.svelte'),
  classroom: () => import('./islands/ClassroomTrioIsland.svelte'),
};

const mountedIslands = new WeakSet();

async function mountIslandHost(host) {
  if (mountedIslands.has(host)) return;
  const kind = host.getAttribute('data-island');
  const load = kind ? ISLAND_LOADERS[kind] : null;
  if (!load) return;
  mountedIslands.add(host);

  try {
    const [{ mount }, mod] = await Promise.all([import('svelte'), load()]);
    host.innerHTML = '';
    host.dataset.mounted = '1';
    mount(mod.default, { target: host });
  } catch (err) {
    console.error(`island mount failed (${kind}):`, err);
  }
}

const islandHosts = [...document.querySelectorAll('[data-island]')];
if (islandHosts.length) {
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            io.unobserve(entry.target);
            mountIslandHost(entry.target);
          }
        }
      },
      { rootMargin: '100% 0px' },
    );
    islandHosts.forEach((h) => io.observe(h));
  } else {
    islandHosts.forEach((h) => mountIslandHost(h));
  }

  // 폴백 버튼 클릭 시 즉시 마운트
  islandHosts.forEach((host) => {
    host.addEventListener('click', () => mountIslandHost(host), { once: true });
  });
}
