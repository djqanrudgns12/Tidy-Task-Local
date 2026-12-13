import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(landingRoot, '..');
const bgDir = path.join(repoRoot, 'output/landing-bg');
const masterDir = path.join(repoRoot, 'output/landing-shots-4k');
const webOutDir = path.join(landingRoot, 'public/img/shots');

const W = 3840;
const H = 2160;
const EXPORT_WIDTHS = [1600, 960, 720];

const BG_FILES = {
  'dark-amber': path.join(bgDir, 'studio-dark-amber.png'),
  'warm-paper': path.join(bgDir, 'studio-warm-paper.png'),
  'deep-classroom': path.join(bgDir, 'studio-deep-classroom.png'),
};

function imgPath(rel) {
  return path.join(repoRoot, 'public/images', rel);
}

// 1.5 LSB 미세 필름/블루노이즈 디더 버퍼 (WebP 그라데이션 밴딩 방지)
function makeDitherOverlay(w, h) {
  const buf = Buffer.alloc(w * h * 4);
  let seed = 0x9e3779b9;
  for (let i = 0; i < w * h; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 24) & 0xff;
    const o = i * 4;
    buf[o] = v;
    buf[o + 1] = v;
    buf[o + 2] = v;
    buf[o + 3] = 5; // ~2% 초미세 디더
  }
  return sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

// 스튜디오 비네팅 + 미세 키 라이트 오버레이 SVG
function studioLightSvg(tone) {
  const isLight = tone === 'warm-paper';
  const topGlow = isLight
    ? '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/><stop offset="65%" stop-color="#ffffff" stop-opacity="0"/>'
    : '<stop offset="0%" stop-color="#fbbf24" stop-opacity="0.14"/><stop offset="60%" stop-color="#fbbf24" stop-opacity="0"/>';
  const vigOpacity = isLight ? '0.16' : '0.46';
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <radialGradient id="keyLight" cx="50%" cy="18%" r="68%">
        ${topGlow}
      </radialGradient>
      <radialGradient id="vig" cx="50%" cy="50%" r="72%">
        <stop offset="52%" stop-color="#000000" stop-opacity="0"/>
        <stop offset="100%" stop-color="#05070c" stop-opacity="${vigOpacity}"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#keyLight)"/>
    <rect width="${W}" height="${H}" fill="url(#vig)"/>
  </svg>`);
}

// Apple macOS 스튜디오급 다층 접촉 그림자 + 라운드 클리핑 + 1.5px 광학 유리 림 하이라이트 창 생성
async function makeWindowLayer(spec, backdropTone) {
  const {
    src,
    crop,
    width,
    height,
    radius = 34,
    trim = 2,
    depth = 1, // 0: background, 1: hero, 2: foreground floating
    dim = 0, // 배경 창 약간 차분하게 (0~0.22)
    borderTone = backdropTone === 'warm-paper' ? 'light' : 'dark',
  } = spec;

  let pipeline = sharp(imgPath(src));
  const meta = await pipeline.metadata();

  if (crop) {
    pipeline = pipeline.extract(crop);
  } else if (trim > 0 && meta.width > trim * 4 && meta.height > trim * 4) {
    // 외곽 흰 픽셀 할로 제거
    pipeline = pipeline.extract({
      left: trim,
      top: trim,
      width: meta.width - trim * 2,
      height: meta.height - trim * 2,
    });
  }

  // 대상 크기 계산 (비율 보존)
  const resizedBuf = await pipeline
    .resize({
      width: width || undefined,
      height: height || undefined,
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .ensureAlpha()
    .png()
    .toBuffer();

  const rMeta = await sharp(resizedBuf).metadata();
  const rw = rMeta.width;
  const rh = rMeta.height;
  const rad = Math.min(radius, Math.floor(Math.min(rw, rh) * 0.14));

  // 라운드 마스크
  const maskSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${rh}"><rect x="0" y="0" width="${rw}" height="${rh}" rx="${rad}" ry="${rad}" fill="#ffffff"/></svg>`,
  );

  // 유리 림 하이라이트 + 미세 어둠(depth 0 전용)
  const rimStroke = borderTone === 'light' ? 'rgba(24,24,27,0.12)' : 'rgba(255,255,255,0.22)';
  const topHighlight = borderTone === 'light' ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.38)';
  const rimSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${rh}">
    <defs>
      <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${topHighlight}"/>
        <stop offset="28%" stop-color="${rimStroke}"/>
        <stop offset="100%" stop-color="${rimStroke}"/>
      </linearGradient>
    </defs>
    ${dim > 0 ? `<rect x="0" y="0" width="${rw}" height="${rh}" rx="${rad}" ry="${rad}" fill="#0a0e17" fill-opacity="${dim}"/>` : ''}
    <rect x="1" y="1" width="${rw - 2}" height="${rh - 2}" rx="${Math.max(2, rad - 1)}" ry="${Math.max(2, rad - 1)}" fill="none" stroke="url(#rim)" stroke-width="2.5"/>
  </svg>`);

  const maskedWindow = await sharp(resizedBuf)
    .composite([
      { input: maskSvg, blend: 'dest-in' },
      { input: rimSvg, blend: 'over' },
    ])
    .png()
    .toBuffer();

  // 다층 접촉 그림자 (Zero-Halo: 창보다 넓은 패딩 캔버스에 순수 검정/딥네이비 그림자 렌더)
  const pad = depth === 2 ? 170 : depth === 1 ? 150 : 110;
  const cw = rw + pad * 2;
  const ch = rh + pad * 2;

  const shadowColor = backdropTone === 'warm-paper' ? '#2c2214' : '#02040a';
  const a1 = backdropTone === 'warm-paper' ? (depth === 2 ? 0.16 : 0.12) : (depth === 2 ? 0.42 : 0.34);
  const a2 = backdropTone === 'warm-paper' ? (depth === 2 ? 0.14 : 0.10) : (depth === 2 ? 0.36 : 0.28);
  const a3 = backdropTone === 'warm-paper' ? (depth === 2 ? 0.09 : 0.07) : (depth === 2 ? 0.24 : 0.18);
  const dy2 = depth === 2 ? 48 : depth === 1 ? 36 : 22;
  const dy3 = depth === 2 ? 96 : depth === 1 ? 74 : 46;
  const s2 = depth === 2 ? 32 : depth === 1 ? 26 : 18;
  const s3 = depth === 2 ? 64 : depth === 1 ? 52 : 34;

  const shadowSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}">
    <defs>
      <filter id="f1" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="8"/></filter>
      <filter id="f2" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${s2}"/></filter>
      <filter id="f3" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${s3}"/></filter>
    </defs>
    <rect x="${pad + 4}" y="${pad + dy3}" width="${rw - 8}" height="${rh - 8}" rx="${rad}" ry="${rad}" fill="${shadowColor}" fill-opacity="${a3}" filter="url(#f3)"/>
    <rect x="${pad + 2}" y="${pad + dy2}" width="${rw - 4}" height="${rh - 4}" rx="${rad}" ry="${rad}" fill="${shadowColor}" fill-opacity="${a2}" filter="url(#f2)"/>
    <rect x="${pad}" y="${pad + 10}" width="${rw}" height="${rh}" rx="${rad}" ry="${rad}" fill="${shadowColor}" fill-opacity="${a1}" filter="url(#f1)"/>
  </svg>`);

  const finalLayer = await sharp(shadowSvg)
    .composite([{ input: maskedWindow, left: pad, top: pad }])
    .png()
    .toBuffer();

  return {
    buffer: finalLayer,
    pad,
    width: rw,
    height: rh,
    left: Math.round(spec.x - pad),
    top: Math.round(spec.y - pad),
  };
}

// 200% 원본 픽셀 원형/캡슐 루페 확대경 생성
async function makeLoupeLayer(spec, backdropTone) {
  const { src, crop, size = 440, x, y, shape = 'circle', anchorX, anchorY } = spec;
  const cropped = await sharp(imgPath(src))
    .extract(crop)
    .resize(size, size, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .png()
    .toBuffer();

  const r = Math.floor(size / 2);
  const rad = shape === 'circle' ? r : 44;
  const pad = 90;
  const cw = size + pad * 2;
  const ch = size + pad * 2;

  const maskSvg = Buffer.from(
    shape === 'circle'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${r}" cy="${r}" r="${r - 2}" fill="#fff"/></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect x="2" y="2" width="${size - 4}" height="${size - 4}" rx="${rad}" fill="#fff"/></svg>`,
  );

  const ringColor = backdropTone === 'warm-paper' ? '#d97706' : '#fbbf24';
  const rimSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs>
      <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.32"/>
        <stop offset="35%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${shape === 'circle'
      ? `<circle cx="${r}" cy="${r}" r="${r - 4}" fill="url(#glass)" stroke="${ringColor}" stroke-width="6"/>
         <circle cx="${r}" cy="${r}" r="${r - 9}" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="2"/>`
      : `<rect x="4" y="4" width="${size - 8}" height="${size - 8}" rx="${rad}" fill="url(#glass)" stroke="${ringColor}" stroke-width="6"/>
         <rect x="9" y="9" width="${size - 18}" height="${size - 18}" rx="${rad - 5}" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="2"/>`
    }
  </svg>`);

  const masked = await sharp(cropped)
    .composite([
      { input: maskSvg, blend: 'dest-in' },
      { input: rimSvg, blend: 'over' },
    ])
    .png()
    .toBuffer();

  const shadowSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}">
    <defs><filter id="ls" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="28"/></filter></defs>
    ${shape === 'circle'
      ? `<circle cx="${pad + r}" cy="${pad + r + 28}" r="${r}" fill="#050810" fill-opacity="${backdropTone === 'warm-paper' ? 0.28 : 0.56}" filter="url(#ls)"/>`
      : `<rect x="${pad}" y="${pad + 28}" width="${size}" height="${size}" rx="${rad}" fill="#050810" fill-opacity="${backdropTone === 'warm-paper' ? 0.28 : 0.56}" filter="url(#ls)"/>`
    }
  </svg>`);

  const layerBuf = await sharp(shadowSvg)
    .composite([{ input: masked, left: pad, top: pad }])
    .png()
    .toBuffer();

  // 선택적 은은한 점선 연결기
  let connector = null;
  if (typeof anchorX === 'number' && typeof anchorY === 'number') {
    const cx = x + r;
    const cy = y + r;
    connector = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <line x1="${anchorX}" y1="${anchorY}" x2="${cx}" y2="${cy}" stroke="${ringColor}" stroke-width="4" stroke-dasharray="10 10" stroke-opacity="0.72"/>
      <circle cx="${anchorX}" cy="${anchorY}" r="12" fill="${ringColor}" stroke="#ffffff" stroke-width="4"/>
    </svg>`);
  }

  return {
    connector,
    layer: { input: layerBuf, left: Math.round(x - pad), top: Math.round(y - pad) },
  };
}

// 13개 4K 스튜디오 구도 정의 (3840×2160 황금비 + 2/3 안전 영역 준수)
const HERO_WINDOWS = [
  // Depth 0: 좌측 뒤 달력
  { src: 'update-5.6/calendar.webp', x: 185, y: 290, width: 920, radius: 34, depth: 0, dim: 0.14 },
  // Depth 1: 우측 전광판 타이머
  { src: 'update-6.0/timer.webp', x: 1620, y: 315, width: 1960, radius: 38, depth: 1 },
  // Depth 2: 상단 중앙 13도구 툴킷 독
  { src: 'update-5.6/toolbar.webp', x: 1120, y: 110, width: 1600, radius: 28, depth: 2, trim: 1 },
  // Depth 2: 좌측 전면 5색 마감일 + 인셋 도크 메모 메인
  { src: 'update-6.1/todo-badge-dock.webp', x: 650, y: 275, height: 1680, radius: 40, depth: 2 },
  // Depth 2: 우측 하단 폴라로이드 D-5 위젯
  { src: 'update-6.0/dday-widget-w4.webp', x: 3050, y: 1360, width: 570, radius: 44, depth: 2, trim: 3 },
];

const SHOT_DEFS = [
  {
    id: '01-hero-workspace',
    backdrop: 'dark-amber',
    windows: HERO_WINDOWS,
  },
  {
    id: '01-hero-workspace-light',
    backdrop: 'warm-paper',
    windows: HERO_WINDOWS.map((w) => ({ ...w, dim: w.depth === 0 ? 0.04 : 0 })),
  },
  {
    id: '02-todo-badge-dock',
    backdrop: 'warm-paper',
    windows: [
      { src: 'update-6.1/todo-badge-dock.webp', x: 240, y: 155, height: 1850, radius: 40, depth: 1 },
      { src: 'update-6.0/todo-undo.webp', x: 2140, y: 205, width: 1460, radius: 40, depth: 1 },
      // 아카이브 말풍선 팝업만 안쪽 경계로 정밀 크롭하여 두 창 사이 중앙에 배치 (되돌리기 버튼 비가림)
      {
        src: 'update-6.1/bulk-archive-dock.webp',
        crop: { left: 252, top: 230, width: 366, height: 208 },
        x: 1215,
        y: 860,
        width: 990,
        radius: 36,
        depth: 2,
        trim: 0,
      },
    ],
  },
  {
    id: '03-dday-studio',
    backdrop: 'warm-paper',
    windows: [
      { src: 'update-6.0/dday-control.webp', x: 430, y: 150, height: 1860, radius: 40, depth: 1 },
      { src: 'update-6.0/dday-widget-w1.webp', x: 1940, y: 245, width: 820, radius: 44, depth: 2, trim: 3 },
      { src: 'update-6.0/dday-widget-w4.webp', x: 2680, y: 1000, width: 840, radius: 44, depth: 2, trim: 3 },
    ],
  },
  {
    id: '04-themes-fonts-atelier',
    backdrop: 'dark-amber',
    windows: [
      { src: 'update-6.0/todo-undo.webp', x: 2630, y: 380, width: 970, radius: 34, depth: 0, dim: 0.1 },
      { src: 'update-5.6/settings.webp', x: 410, y: 165, height: 1830, radius: 38, depth: 1 },
      { src: 'update-6.0/font-picker.webp', x: 1635, y: 220, height: 1690, radius: 42, depth: 2 },
    ],
  },
  {
    id: '05-toolkit-dock-timers',
    backdrop: 'deep-classroom',
    windows: [
      { src: 'update-5.6/toolbar.webp', x: 860, y: 110, width: 2120, radius: 30, depth: 2, trim: 1 },
      { src: 'update-6.0/timer.webp', x: 210, y: 390, width: 2140, radius: 38, depth: 1 },
      { src: 'update-5.5/analog.png', x: 2490, y: 375, width: 1090, radius: 34, depth: 1 },
      { src: 'update-5.5/hourglass.png', x: 2210, y: 1125, width: 780, radius: 32, depth: 2 },
      { src: 'update-5.5/stopwatch.png', x: 2910, y: 1165, width: 740, radius: 32, depth: 2 },
    ],
  },
  {
    id: '06-picker-claw',
    backdrop: 'deep-classroom',
    windows: [
      { src: 'update-5.6/picker.webp', x: 260, y: 195, width: 2480, radius: 40, depth: 1 },
      { src: 'update-5.5/picker-stage.png', x: 2340, y: 1095, width: 1270, radius: 36, depth: 2 },
    ],
  },
  {
    id: '07-group-picker-3',
    backdrop: 'warm-paper',
    windows: [
      { src: 'update-6.0/group-train.webp', x: 640, y: 125, width: 2560, radius: 38, depth: 1 },
      { src: 'update-6.0/group-glacier.webp', x: 185, y: 1055, width: 1060, radius: 36, depth: 2 },
      { src: 'update-6.0/group-elevator.webp', x: 2595, y: 1055, width: 1060, radius: 36, depth: 2 },
    ],
  },
  {
    id: '08-smart-seating',
    backdrop: 'deep-classroom',
    windows: [
      { src: 'update-5.6/seating.webp', x: 590, y: 175, width: 2660, radius: 40, depth: 1 },
    ],
    loupes: [
      {
        src: 'update-5.6/seating.webp',
        crop: { left: 100, top: 80, width: 660, height: 660 },
        size: 440,
        x: 180,
        y: 1510,
        shape: 'circle',
        anchorX: 740,
        anchorY: 420,
      },
    ],
  },
  {
    id: '09-class-vote-broadcast',
    backdrop: 'dark-amber',
    windows: [
      { src: 'update-5.6/vote.webp', x: 590, y: 175, width: 2660, radius: 40, depth: 1 },
    ],
    loupes: [
      {
        src: 'update-5.6/vote.webp',
        crop: { left: 1520, top: 280, width: 760, height: 760 },
        size: 440,
        x: 3210,
        y: 1510,
        shape: 'circle',
        anchorX: 2500,
        anchorY: 790,
      },
    ],
  },
  {
    id: '10-thermometer-scoreboard',
    backdrop: 'warm-paper',
    windows: [
      { src: 'update-5.6/thermometer.webp', x: 195, y: 245, width: 1920, radius: 38, depth: 1 },
      { src: 'update-5.6/scoreboard.webp', x: 1795, y: 515, width: 1870, radius: 38, depth: 2 },
    ],
  },
  {
    id: '11-dice-bell-tournament',
    backdrop: 'deep-classroom',
    windows: [
      { src: 'update-5.6/dice.webp', x: 215, y: 150, width: 1720, radius: 36, depth: 1 },
      { src: 'update-5.5/focus-bell.png', x: 2060, y: 150, width: 1570, radius: 36, depth: 1 },
      { src: 'update-5.5/tournament.png', x: 960, y: 925, width: 1920, radius: 38, depth: 2 },
    ],
  },
  {
    id: '12-notice-meal-roster',
    backdrop: 'warm-paper',
    windows: [
      { src: 'update-5.5/roster.png', x: 2080, y: 155, width: 1560, radius: 34, depth: 0, dim: 0.04 },
      { src: 'update-5.6/noticeboard.webp', x: 195, y: 225, width: 2280, radius: 38, depth: 1 },
      { src: 'update-5.6/meal.webp', x: 2555, y: 895, width: 1080, radius: 38, depth: 2 },
    ],
  },
];

async function clipToCanvas(inputBuf, left, top) {
  const meta = await sharp(inputBuf).metadata();
  const srcX = Math.max(0, -left);
  const srcY = Math.max(0, -top);
  const dstX = Math.max(0, left);
  const dstY = Math.max(0, top);
  const availW = Math.min(meta.width - srcX, W - dstX);
  const availH = Math.min(meta.height - srcY, H - dstY);
  if (availW <= 0 || availH <= 0) return null;
  if (srcX === 0 && srcY === 0 && availW === meta.width && availH === meta.height) {
    return { input: inputBuf, left: dstX, top: dstY };
  }
  const clipped = await sharp(inputBuf)
    .extract({ left: srcX, top: srcY, width: availW, height: availH })
    .png()
    .toBuffer();
  return { input: clipped, left: dstX, top: dstY };
}

async function renderShot(shot, ditherBuf, bgCache) {
  const masterPath = path.join(masterDir, `${shot.id}.png`);
  const web1600Path = path.join(webOutDir, `${shot.id}-1600.webp`);
  const forceIds = new Set(['02-todo-badge-dock']);
  if (!forceIds.has(shot.id)) {
    try {
      await fs.access(masterPath);
      const s16 = await fs.stat(web1600Path);
      const s96 = await fs.stat(path.join(webOutDir, `${shot.id}-960.webp`));
      const s72 = await fs.stat(path.join(webOutDir, `${shot.id}-720.webp`));
      return { id: shot.id, kb1600: Math.round(s16.size / 1024), totalKb: Math.round((s16.size + s96.size + s72.size) / 1024), cached: true };
    } catch {
      // 미생성 컷은 정상 렌더
    }
  }

  const bgPath = BG_FILES[shot.backdrop];
  if (!bgCache.has(shot.backdrop)) {
    const base = await sharp(bgPath)
      .resize(W, H, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
      .composite([
        { input: studioLightSvg(shot.backdrop), blend: 'over' },
        { input: ditherBuf, blend: 'over' },
      ])
      .png()
      .toBuffer();
    bgCache.set(shot.backdrop, base);
  }

  const composites = [];
  for (const w of shot.windows) {
    const layer = await makeWindowLayer(w, shot.backdrop);
    const placed = await clipToCanvas(layer.buffer, layer.left, layer.top);
    if (placed) composites.push(placed);
  }

  if (shot.loupes) {
    for (const l of shot.loupes) {
      const built = await makeLoupeLayer(l, shot.backdrop);
      if (built.connector) composites.push({ input: built.connector, left: 0, top: 0 });
      const placed = await clipToCanvas(built.layer.input, built.layer.left, built.layer.top);
      if (placed) composites.push(placed);
    }
  }

  const masterPng = await sharp(bgCache.get(shot.backdrop))
    .composite(composites)
    .png({ compressionLevel: 6 })
    .toBuffer();

  await fs.writeFile(masterPath, masterPng);

  let shotWebBytes = 0;
  for (const w of EXPORT_WIDTHS) {
    const outPath = path.join(webOutDir, `${shot.id}-${w}.webp`);
    const webpBuf = await sharp(masterPng)
      .resize(w, Math.round((w * H) / W), { kernel: sharp.kernel.lanczos3 })
      .webp({ quality: w === 1600 ? 85 : 83, effort: 5, smartSubsample: true })
      .toBuffer();
    await fs.writeFile(outPath, webpBuf);
    shotWebBytes += webpBuf.length;
  }

  return { id: shot.id, kb1600: Math.round((await fs.stat(path.join(webOutDir, `${shot.id}-1600.webp`))).size / 1024), totalKb: Math.round(shotWebBytes / 1024) };
}

async function main() {
  await fs.mkdir(masterDir, { recursive: true });
  await fs.mkdir(webOutDir, { recursive: true });

  const ditherBuf = await makeDitherOverlay(W, H);
  const bgCache = new Map();

  let grandTotalKb = 0;
  for (const shot of SHOT_DEFS) {
    const r = await renderShot(shot, ditherBuf, bgCache);
    grandTotalKb += r.totalKb;
    console.log(`✓ ${r.id} (1600w: ${r.kb1600} KB, all 3 sizes: ${r.totalKb} KB)`);
  }
  console.log(`\n총 13종 스튜디오 샷 생성 완료 — 웹 WebP 총합: ${(grandTotalKb / 1024).toFixed(2)} MB (예산 8.00 MB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
