import './styles/tokens.css';
import './styles/typography.css';
import './styles/base.css';
import './styles/subpage.css';
import { initHeaderNav } from './boot/header-nav.js';
import { initReleaseLinks } from './boot/release-links.js';

initHeaderNav();
initReleaseLinks();

// 머리 막대에서 지금 보고 있는 페이지를 표시한다
const here = location.pathname.replace(/\/+$/, '/');
document.querySelectorAll('.chapters a[href]').forEach((a) => {
  const path = new URL(a.getAttribute('href') || '', location.href).pathname;
  if (path === here) {
    a.classList.add('is-active');
    a.setAttribute('aria-current', 'page');
  }
});

// 주소에 #갈래가 있으면 그 문제 해결 갈래를 펼쳐 둔다
const target = location.hash ? document.getElementById(location.hash.slice(1)) : null;
if (target instanceof HTMLDetailsElement) target.open = true;
