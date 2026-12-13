import './styles/tokens.css';
import './styles/typography.css';
import './styles/base.css';
import './styles/home.css';

import { initHeaderNav } from './boot/header-nav.js';
import { initReleaseLinks } from './boot/release-links.js';
import { initSiteStats } from './boot/site-stats.js';
import { initDemoStages } from './home/demo-stage.js';
import { initStory } from './home/story.js';
import { initThemeShow } from './home/theme-show.js';
import { initPanels } from './home/panels.js';
import { initFilm } from './home/film.js';

// 1) 바로 필요한 것: 머리 막대, 최신 릴리스 연결, 맨 위 소개 영상, 실제 앱 체험 무대와 장면 조종
initHeaderNav();
initReleaseLinks();
initFilm();
// 방문 통계(익명): 실패해도 페이지 동작에 영향을 주지 않는다
try { initSiteStats(); } catch { /* 무시 */ }
initDemoStages();
initStory();
initThemeShow();
initPanels();

// 2) 첫 화면 바탕화면의 작업 표시줄 시계는 지금 시각을 보여 준다
const clock = document.querySelector('[data-desk-clock]');
if (clock) {
  const tick = () => {
    const now = new Date();
    clock.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };
  tick();
  window.setInterval(tick, 20_000);
}

// 3) 스크롤 연출(GSAP)은 따로 불러온다. 첫 화면 등장 연출도 여기 있어서 기다리지 않고 바로 부른다.
import('./motion/index.js')
  .then(({ initMotionEngine }) => initMotionEngine())
  .catch((err) => {
    // 연출이 실패해도 내용은 모두 보이게 첫 화면 숨김을 풀어 둔다
    document.documentElement.classList.remove('js-intro');
    console.error('motion init error', err);
  });
