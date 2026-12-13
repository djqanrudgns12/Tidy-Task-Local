import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { computeSiteFacts } from './scripts/site-facts.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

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
      };
      let out = html;
      for (const [k, v] of Object.entries(map)) {
        out = out.split(k).join(v);
      }
      return out;
    },
  };
}

export default defineConfig({
  root: __dirname,
  base: BASE_PATH,
  plugins: [svelte(), tidyFactsHtmlPlugin()],
  server: {
    port: 5179,
    fs: {
      allow: [__dirname, path.join(repoRoot, 'src/lib')],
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
