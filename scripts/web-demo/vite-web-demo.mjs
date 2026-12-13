// 랜딩페이지 체험판(웹 데모) 빌드 설정 — `vite build --mode web-demo`일 때만 쓰입니다.
// 왜 따로 두는가: 체험판은 앱의 실제 Svelte 컴포넌트를 브라우저에서 그대로 띄워야 "앱과 똑같이" 보입니다.
// 하지만 앱 배포 빌드(production)에는 체험판 코드가 한 줄도 들어가면 안 되므로, 이 파일의 설정과
// src/main.js의 `import.meta.env.MODE === 'web-demo'` 분기는 web-demo 모드에서만 살아납니다.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB_DEMO_MODE = 'web-demo';
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// GitHub Pages 프로젝트 사이트는 /Tidy-Task-Local/ 아래에 있으므로 체험판은 /Tidy-Task-Local/demo/에 놓입니다.
const DEFAULT_BASE = '/Tidy-Task-Local/demo/';

/** 체험판에 필요한 공개 자산만 복사합니다(투표 배경 음악·새 소식 그림 등 수십 MB는 뺍니다). */
const PUBLIC_COPIES = ['fonts', 'audio/toolkit', 'images/toolkit', 'chaltteok.webp', 'licenses'];

function normalizeBase(value) {
  const base = String(value || DEFAULT_BASE);
  return base.endsWith('/') ? base : `${base}/`;
}

/**
 * 앱 코드는 '/images/…', '/audio/…'처럼 사이트 맨 앞 기준 절대 경로를 씁니다(데스크톱 앱에서는 늘 맞음).
 * 체험판은 하위 경로에 놓이므로 이 접두어만 체험판 기준 경로로 바꿉니다.
 * 또 Windows에서 "애니메이션 효과"를 끄면 브라우저가 prefers-reduced-motion: reduce를 알리는데,
 * 랜딩 체험판은 사용자 결정(2026-12-14)으로 OS 설정과 상관없이 늘 전체 움직임을 보여 줘야 하므로
 * CSS·JS의 해당 미디어 쿼리를 "절대 맞지 않는 조건"으로 바꿉니다(no-preference는 "늘 맞음").
 */
function webDemoTransform(base) {
  const assetPrefix = /(["'`(])\/(images|fonts|music|audio|licenses)\//g;
  const reduce = /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/g;
  const noPref = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/g;
  return {
    name: 'tidy-web-demo-transform',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!file.startsWith(path.join(repoRoot, 'src'))) return null;
      if (!/\.(js|ts|svelte|css|json)$/.test(file)) return null;
      const next = code
        .replace(assetPrefix, (_, q, dir) => `${q}${base}${dir}/`)
        .replace(reduce, '(min-width: 99999px)')
        .replace(noPref, '(min-width: 0px)');
      return next === code ? null : { code: next, map: null };
    },
    transformIndexHtml(html) {
      // 체험판 페이지는 검색에 노출하지 않습니다(랜딩 본문이 대표 페이지).
      return html
        .replace('<html lang="en">', '<html lang="ko">')
        .replace('<title>tauri-app</title>', '<title>Tidy Task 체험판</title>\n    <meta name="robots" content="noindex" />')
        .replace(/\s*<link rel="icon"[^>]*>/, '');
    },
  };
}

function copyPublicSubset() {
  let outDir = '';
  return {
    name: 'tidy-web-demo-public-subset',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      for (const rel of PUBLIC_COPIES) {
        const from = path.join(repoRoot, 'public', rel);
        const to = path.join(outDir, rel);
        try {
          await fs.cp(from, to, { recursive: true });
        } catch (error) {
          if (error?.code !== 'ENOENT') throw error;
        }
      }
    },
  };
}

/** vite.config.js가 web-demo 모드에서 덧붙이는 설정. */
export function webDemoConfig(command = 'build') {
  const base = normalizeBase(process.env.WEB_DEMO_BASE);
  return {
    base,
    // 개발 서버에서는 공개 자산 전체를 그대로 보여 주고, 빌드에서는 필요한 것만 복사합니다(copyPublicSubset).
    publicDir: command === 'serve' ? path.join(repoRoot, 'public') : false,
    plugins: [webDemoTransform(base), copyPublicSubset()],
    build: {
      outDir: path.join(repoRoot, 'landing/.web-demo'),
      emptyOutDir: true,
      sourcemap: false,
      reportCompressedSize: false,
    },
  };
}
