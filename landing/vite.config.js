import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { computeSiteFacts } from './scripts/site-facts.mjs';
import { renderHomeMarkup } from './scripts/home-markup.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
// 체험판(앱을 web-demo 모드로 빌드한 결과)이 놓이는 곳. 배포 때 dist/demo/로 복사한다.
const WEB_DEMO_OUT = path.join(__dirname, '.web-demo');
// 개발 중에는 앱 저장소에서 `npx vite --mode web-demo --port 5192`로 띄운 체험판에 넘긴다.
const WEB_DEMO_DEV_PORT = Number(process.env.WEB_DEMO_DEV_PORT || 5192);

function normalizeBase(raw) {
  let b = (raw || '/Tidy-Task-Local/').trim();
  if (!b.startsWith('/')) b = '/' + b;
  if (!b.endsWith('/')) b = b + '/';
  return b;
}

const BASE_PATH = normalizeBase(process.env.BASE_PATH || '/Tidy-Task-Local/');
const SITE_URL = (process.env.SITE_URL || `https://djqanrudgns12.github.io${BASE_PATH}`).replace(/\/+$/, '') + '/';

function readReleaseSnapshot() {
  const snapPath = path.join(__dirname, 'src/generated/release-snapshot.json');
  try {
    return JSON.parse(fs.readFileSync(snapPath, 'utf8'));
  } catch {
    return {
      version: '6.1.1',
      tag: 'v6.1.1',
      url: 'https://github.com/djqanrudgns12/Tidy-Task-Local/releases/latest',
      size: 95439336,
      sizeLabel: '95.4 MB',
      date: '2026-12-11T03:18:12Z',
      dateLabel: '2026. 12. 11.',
      sha256: '',
      notes: [],
    };
  }
}

function tidyFactsHtmlPlugin() {
  return {
    name: 'tidy-facts-html-inject',
    async transformIndexHtml(html) {
      const facts = await computeSiteFacts();
      const snap = readReleaseSnapshot();
      const map = {
        '__SITE_URL__': SITE_URL,
        '__BASE_PATH__': BASE_PATH,
        '__SUPPORT_EMAIL__': 'dhrcjswh29@gmail.com',
        '__TOOL_COUNT__': String(facts.toolCount),
        '__TIMER_COUNT__': String(facts.timerCount),
        '__PICKER_COUNT__': String(facts.pickerCount),
        '__SCOREBOARD_COUNT__': String(facts.scoreboardCount),
        '__THEME_COUNT__': String(facts.themeCount),
        '__THEME_COMBO_COUNT__': String(facts.themeComboCount),
        '__TOOLKIT_THEME_COUNT__': String(facts.toolkitThemeCount),
        '__FONT_COUNT__': String(facts.fontCount),
        '__FONT_FAMILY_COUNT__': String(facts.fontFamilyCount),
        '__DDAY_STICKER_COUNT__': String(facts.ddayStickerCount),
        '__REL_VERSION__': snap.version,
        '__REL_TAG__': snap.tag,
        '__REL_URL__': snap.url,
        '__REL_SIZE__': snap.sizeLabel,
        '__REL_DATE__': snap.dateLabel,
        '__REL_FILE__': snap.url.split('/').pop().endsWith('.exe') ? snap.url.split('/').pop() : `Tidy.Task_${snap.version}_x64-setup.exe`,
      };
      let out = html;
      // 본 페이지의 앱 자료 마크업(테마·글꼴·교실 도구·설치 화면)을 먼저 채운다 — 그 안에도 __BASE_PATH__가 있어서
      if (out.includes('<!--')) {
        for (const [marker, markup] of Object.entries(renderHomeMarkup())) {
          out = out.split(marker).join(markup);
        }
      }
      for (const [k, v] of Object.entries(map)) {
        out = out.split(k).join(v);
      }
      return out;
    },
  };
}

/** 배포 빌드 끝에 체험판을 dist/demo/로 복사한다. 체험판이 없으면 빌드를 멈춘다(빈 iframe 배포 방지). */
function copyWebDemoPlugin() {
  return {
    name: 'tidy-copy-web-demo',
    apply: 'build',
    closeBundle() {
      if (!fs.existsSync(path.join(WEB_DEMO_OUT, 'index.html'))) {
        throw new Error('체험판 빌드가 없습니다. 먼저 `node scripts/build-web-demo.mjs`를 실행하세요.');
      }
      fs.cpSync(WEB_DEMO_OUT, path.join(__dirname, 'dist/demo'), { recursive: true });
    },
  };
}

export default defineConfig({
  root: __dirname,
  base: BASE_PATH,
  plugins: [svelte(), tidyFactsHtmlPlugin(), copyWebDemoPlugin()],
  server: {
    port: 5179,
    fs: {
      allow: [__dirname, path.join(repoRoot, 'src/lib')],
    },
    proxy: {
      [`${BASE_PATH}demo/`]: { target: `http://localhost:${WEB_DEMO_DEV_PORT}`, ws: true },
    },
  },
  build: {
    outDir: path.join(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        privacy: path.resolve(__dirname, 'privacy/index.html'),
        guides: path.resolve(__dirname, 'guides/index.html'),
        guideMemo: path.resolve(__dirname, 'guides/memo-dday/index.html'),
        guideToolkit: path.resolve(__dirname, 'guides/classroom-toolkit/index.html'),
        guideInstall: path.resolve(__dirname, 'guides/install-update/index.html'),
        guideTrouble: path.resolve(__dirname, 'guides/troubleshooting/index.html'),
        guideTimer: path.resolve(__dirname, 'guides/class-timer/index.html'),
        guidePicker: path.resolve(__dirname, 'guides/random-picker/index.html'),
        guideSeating: path.resolve(__dirname, 'guides/seating-chart/index.html'),
        guideVote: path.resolve(__dirname, 'guides/class-vote/index.html'),
        features: path.resolve(__dirname, 'features/index.html'),
        notFound: path.resolve(__dirname, '404.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/gsap')) return 'motion-gsap';
          if (id.includes('node_modules/svelte')) return 'svelte-runtime';
          return undefined;
        },
      },
    },
  },
});
