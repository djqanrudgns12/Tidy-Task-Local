// 공식 앱 아이콘(src-tauri/icons)으로 홈페이지 아이콘 세트를 만든다. 아이콘을 바꿨을 때만 다시 실행한다.
//   node scripts/build-icons.mjs
// 왜: 예전 홈페이지는 Vite 기본 아이콘(favicon.svg)을 쓰고 있어 브라우저 탭에 Tidy Task 아이콘이 보이지 않았다.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const landingRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = path.resolve(landingRoot, '../src-tauri/icons');
const pub = path.join(landingRoot, 'public');
const src = path.join(iconsDir, 'icon.png');
// 아이콘 금빛 메모지의 가장자리 색(투명 모서리를 채울 때 씀)
const PAPER_GOLD = '#dcbd88';

// 원본은 둘레에 투명 여백이 있어 작은 크기에서 아이콘이 작아 보인다 → 여백을 잘라 낸 판을 기준으로 쓴다
const trimmed = await sharp(src).trim({ threshold: 1 }).toBuffer();

async function png(size, dest, { flatten = false, pad = 0 } = {}) {
  const inner = Math.round(size * (1 - pad * 2));
  let img = sharp(trimmed).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } });
  if (pad > 0 || flatten) {
    const body = await img.png().toBuffer();
    img = sharp({ create: { width: size, height: size, channels: 4, background: flatten ? PAPER_GOLD : { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: body, gravity: 'centre' }]);
    if (flatten) img = img.flatten({ background: PAPER_GOLD });
  }
  await img.png({ compressionLevel: 9 }).toFile(path.join(pub, dest));
}

await fs.mkdir(path.join(pub, 'img'), { recursive: true });
// favicon.ico는 앱 설치 파일에 들어가는 공식 ICO를 그대로 쓴다(16·32·48 등 여러 크기가 들어 있음)
await fs.copyFile(path.join(iconsDir, 'icon.ico'), path.join(pub, 'favicon.ico'));
await png(32, 'favicon-32.png');
await png(180, 'apple-touch-icon.png', { flatten: true, pad: 0.06 });
await png(192, 'icon-192.png');
await png(512, 'icon-512.png');
// 안드로이드 마스크(원·둥근 사각)에 잘리지 않게 안쪽 80%에 놓는다
await png(512, 'icon-maskable-512.png', { flatten: true, pad: 0.1 });
await png(64, 'img/icon-64.png');
await png(128, 'img/icon-128.png');

const manifest = {
  name: 'Tidy Task',
  short_name: 'Tidy Task',
  description: '할 일부터 수업 도구까지, 바탕화면 하나로. 선생님을 위한 무료 Windows 앱.',
  lang: 'ko',
  start_url: './',
  scope: './',
  display: 'browser',
  background_color: '#fbf8f1',
  theme_color: '#fbf8f1',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
await fs.writeFile(path.join(pub, 'manifest.webmanifest'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log('아이콘 세트를 만들었습니다: favicon.ico · 32 · 180 · 192 · 512 · 마스커블 · 64 · 128 · manifest');
