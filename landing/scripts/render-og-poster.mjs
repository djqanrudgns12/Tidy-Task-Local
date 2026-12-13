import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(landingRoot, '..');
const tmpDir = path.join(repoRoot, 'output/tmp-og');
const shotsMasterDir = path.join(repoRoot, 'output/landing-shots-4k');
const bgDark = path.join(repoRoot, 'output/landing-bg/studio-dark-amber.png');
const appIcon = path.join(landingRoot, 'public/img/app-icon.png');

async function makeTtf(woffName, chars, outName) {
  const buf = await fs.readFile(path.join(repoRoot, 'src/assets/fonts', woffName));
  const ttf = await subsetFont(buf, chars, { targetFormat: 'truetype' });
  const out = path.join(tmpDir, outName);
  await fs.writeFile(out, ttf);
  return out;
}

async function renderTextPng({ text, fontPath, size, color, width, height, gravity = 'West', shadow = true, lineSpacing = 12 }) {
  const out = path.join(tmpDir, `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.png`);
  const args = [
    '-size', `${width}x${height}`,
    'xc:none',
    '-font', fontPath,
    '-pointsize', String(size),
    '-interline-spacing', String(lineSpacing),
    '-gravity', gravity,
  ];
  if (shadow) {
    args.push('-fill', 'rgba(0,0,0,0.52)', '-annotate', '+2+5', text);
  }
  args.push('-fill', color, '-annotate', '+0+0', text, out);
  await execFileAsync('magick', args);
  return fs.readFile(out);
}

async function main() {
  await fs.mkdir(tmpDir, { recursive: true });

  const ogCopy = {
    brand: 'Tidy Task',
    headline: '선생님의 하루에,\n작은 여유를',
    sub: '할 일 메모 · D-Day 위젯 · 글꼴 72종\n교실 수업 툴킷 13종 · 무료 Windows 앱',
    badge: '무료 다운로드 · v6.1.1',
    pTag: '2026 공식 쇼케이스 · 1분 30초',
    pTitle: '선생님의 하루를 바꾸는 13가지 교실 도구',
    pSub: '할 일 메모 · D-Day · 72종 글꼴 · 모둠 열차 · 비밀 투표 · 스마트 자리 배치',
  };
  const allText = [...new Set(Object.values(ogCopy).join('') + ' ')].join('');

  const fDisplay = await makeTtf('Paperlogy-8ExtraBold.woff2', allText, 'display.ttf');
  const fBody = await makeTtf('Freesentation-6SemiBold.woff2', allText, 'body.ttf');
  const fPlay = await makeTtf('BMJUA.woff2', allText, 'play.ttf');

  const heroShot = await sharp(path.join(shotsMasterDir, '01-hero-workspace.png'))
    .resize(740, 416, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();

  // 1) OG 이미지 (1200x630 JPEG)
  const ogMask = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="740" height="416"><rect width="740" height="416" rx="22" fill="#fff"/></svg>');
  const ogRim = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="740" height="416"><rect x="1" y="1" width="738" height="414" rx="21" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/></svg>');
  const ogShot = await sharp(heroShot)
    .composite([{ input: ogMask, blend: 'dest-in' }, { input: ogRim, blend: 'over' }])
    .png()
    .toBuffer();

  const ogGrad = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0%" stop-color="#090c12" stop-opacity="0.92"/>
        <stop offset="56%" stop-color="#0e1422" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#090c12" stop-opacity="0.24"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#g)"/>
    <rect x="64" y="476" width="232" height="44" rx="22" fill="#fbbf24"/>
  </svg>`);

  const iconBuf = await sharp(appIcon).resize(64, 64).png().toBuffer();
  const tBrand = await renderTextPng({ text: 'Tidy Task', fontPath: fDisplay, size: 34, color: '#fbbf24', width: 340, height: 64 });
  const tHeadline = await renderTextPng({ text: '선생님의 하루에,\n작은 여유를', fontPath: fDisplay, size: 58, color: '#f8fafc', width: 580, height: 180, lineSpacing: 16 });
  const tSub = await renderTextPng({ text: '할 일 메모 · D-Day 위젯 · 글꼴 72종\n교실 수업 툴킷 13종 · 무료 Windows 앱', fontPath: fBody, size: 23, color: '#cbd5e1', width: 540, height: 96, lineSpacing: 10 });
  const tBadge = await renderTextPng({ text: '무료 다운로드 · v6.1.1', fontPath: fPlay, size: 22, color: '#111827', width: 232, height: 44, gravity: 'Center', shadow: false });

  await sharp(bgDark)
    .resize(1200, 630, { fit: 'cover' })
    .composite([
      { input: ogGrad, left: 0, top: 0 },
      { input: ogShot, left: 530, top: 108 },
      { input: iconBuf, left: 64, top: 72 },
      { input: tBrand, left: 144, top: 72 },
      { input: tHeadline, left: 64, top: 168 },
      { input: tSub, left: 64, top: 356 },
      { input: tBadge, left: 64, top: 476 },
    ])
    .jpeg({ quality: 91, mozjpeg: true })
    .toFile(path.join(landingRoot, 'public/og.jpg'));

  // 2) 1:30 영상 시어터 포스터 (1600x900 WebP)
  const posterScrim = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">
    <defs>
      <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#090c12" stop-opacity="0.72"/>
        <stop offset="45%" stop-color="#090c12" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#090c12" stop-opacity="0.88"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#pg)"/>
    <rect x="615" y="96" width="370" height="50" rx="25" fill="rgba(251,191,36,0.22)" stroke="#fbbf24" stroke-width="2"/>
  </svg>`);

  const pTag = await renderTextPng({ text: '2026 공식 쇼케이스 · 1분 30초', fontPath: fPlay, size: 24, color: '#fde68a', width: 370, height: 50, gravity: 'Center', shadow: false });
  const pTitle = await renderTextPng({ text: '선생님의 하루를 바꾸는 13가지 교실 도구', fontPath: fDisplay, size: 54, color: '#ffffff', width: 1320, height: 90, gravity: 'Center' });
  const pSub = await renderTextPng({ text: '할 일 메모 · D-Day · 72종 글꼴 · 모둠 열차 · 비밀 투표 · 스마트 자리 배치', fontPath: fBody, size: 25, color: '#e2e8f0', width: 1200, height: 56, gravity: 'Center' });

  await sharp(path.join(shotsMasterDir, '01-hero-workspace.png'))
    .resize(1600, 900, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
    .composite([
      { input: posterScrim, left: 0, top: 0 },
      { input: pTag, left: 615, top: 96 },
      { input: pTitle, left: 140, top: 702 },
      { input: pSub, left: 200, top: 794 },
    ])
    .webp({ quality: 86, effort: 5 })
    .toFile(path.join(landingRoot, 'public/img/film-poster.webp'));

  await fs.rm(tmpDir, { recursive: true, force: true });
  console.log('✓ og.jpg (1200x630) & film-poster.webp (1600x900) 생성 완료');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
