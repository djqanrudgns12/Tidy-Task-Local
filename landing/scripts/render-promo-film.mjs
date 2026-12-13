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
const workDir = path.join(repoRoot, 'output/promo-film-v1');
const framesDir = path.join(workDir, 'frames');
const clipsDir = path.join(workDir, 'clips');
const shotsMasterDir = path.join(repoRoot, 'output/landing-shots-4k');
const bgDir = path.join(repoRoot, 'output/landing-bg');
const webVideoDir = path.join(landingRoot, 'public/video');
const sfxDir = path.join(landingRoot, 'public/sfx');

// 1순위 활동적 BGM (121 BPM, intro3s 0.96, OpenTracks 크레딧 표기)
const BGM_PATH = process.env.TIDY_BGM_PATH
  || path.resolve(repoRoot, '../bgm/1_배경음악/3_전시관_경쾌/[보사노바] South Wind - FLASH☆BEAT.mp3');

// 14개 씬 타임라인 (121 BPM 45마디 ≈ 90.0초, 다크↔라이트 2회 극적 반전 + 0:42 드롭 빌드업 + 유튜브 종료 안전 영역)
// xfade 0.45s * 13 = 5.85s 보정 → 씬 합계 95.85s → 최종 길이 정확히 90.0초
const XFADE = 0.45;
const SCENES = [
  { id: 's01', kind: 'title', tone: 'dark', dur: 6.2, bg: 'studio-dark-amber.png', kicker: 'FREE WINDOWS APP · v6.1.1', title: '선생님의 하루에,\n작은 여유를', sub: '초등교사 찰떡쌤이 만든 교실·업무 도우미 Tidy Task', trans: 'fade' },
  { id: 's02', kind: 'shot', tone: 'dark', dur: 8.0, shot: '01-hero-workspace.png', badge: 'ALL-IN-ONE WORKSPACE', title: '메모 · 달력 · D-Day · 교실 툴킷, 한 책상 위에', pan: 'zoomin', trans: 'smoothleft' },
  { id: 's03', kind: 'shot', tone: 'light', dur: 7.4, shot: '02-todo-badge-dock.png', badge: 'SMART MEMO', title: '날짜만 고르면 5단계 마감일 색 · 6초 되돌리기', pan: 'panright', trans: 'wipeleft' },
  { id: 's04', kind: 'shot', tone: 'light', dur: 7.4, shot: '03-dday-studio.png', badge: 'D-DAY WIDGETS', title: '플립 캘린더 & 폴라로이드 바탕화면 D-Day 위젯', pan: 'zoomout', trans: 'smoothleft' },
  { id: 's05', kind: 'shot', tone: 'dark', dur: 8.0, shot: '04-themes-fonts-atelier.png', badge: '15 THEMES · 72 FONTS', title: '테마 15종(30조합) · 설치 없는 내장 글꼴 72종', pan: 'panleft', trans: 'circleopen' },
  { id: 's06', kind: 'shot', tone: 'dark', dur: 7.0, shot: '05-toolkit-dock-timers.png', badge: 'TIDY TOOLKIT 13', title: '클릭 한 번이면 전자칠판 꽉! 4종 타이머 & 툴킷 독', pan: 'zoomin', trans: 'smoothleft' },
  { id: 's07', kind: 'title', tone: 'drop', dur: 3.45, bg: 'studio-deep-classroom.png', kicker: 'CLASSROOM CENTERSTAGE', title: '그리고, 아이들이\n가장 환호하는 순간', sub: '모둠 나누기 · 발표자 뽑기 · 비밀 투표 · 새 자리 공개', trans: 'fadewhite' },
  { id: 's08', kind: 'shot', tone: 'light', dur: 8.2, shot: '07-group-picker-3.png', badge: '3 GROUP STAGES', title: '모둠 열차 · 빙하 갈라지기 · 엘리베이터 3무대', pan: 'zoomin', trans: 'slideright' },
  { id: 's09', kind: 'shot', tone: 'dark', dur: 7.2, shot: '06-picker-claw.png', badge: 'PICKER & ROSTER', title: '학급 명단 연동 한 명 뽑기 · 인형 뽑기 무대', pan: 'panright', trans: 'smoothleft' },
  { id: 's10', kind: 'shot', tone: 'dark', dur: 7.6, shot: '09-class-vote-broadcast.png', badge: 'SECRET CLASS VOTE', title: '키보드 숫자키 비밀 투표 · 실시간 개표 방송', pan: 'zoomin', trans: 'wipeleft' },
  { id: 's11', kind: 'shot', tone: 'dark', dur: 6.8, shot: '08-smart-seating.png', badge: 'SMART SEATING', title: '조건 지키는 스마트 자리 배치 · 가림막 카운트다운', pan: 'zoomout', trans: 'smoothleft' },
  { id: 's12', kind: 'shot', tone: 'light', dur: 6.6, shot: '10-thermometer-scoreboard.png', badge: 'CLASS ENERGY', title: '100° 학급 협동 온도계 & 6모둠 파스텔 점수판', pan: 'panleft', trans: 'smoothleft' },
  { id: 's13', kind: 'shot', tone: 'light', dur: 5.8, shot: '12-notice-meal-roster.png', badge: 'NOTICE · NEIS MEAL', title: '알림장 300% 확대 · NEIS 오늘의 급식 · 명렬표 4형식', pan: 'zoomin', trans: 'fade' },
  { id: 's14', kind: 'ending', tone: 'dark', dur: 6.2, bg: 'studio-dark-amber.png', kicker: '회원가입 · 광고 없는 무료 Windows 앱', title: 'Tidy Task', sub: '지금 바로 최신판 다운로드 · 제작 초등교사 찰떡쌤\nBGM: 「South Wind」 FLASH☆BEAT (OpenTracks)', trans: 'fade' },
];

async function makeTtf(woffName, chars, outPath) {
  const buf = await fs.readFile(path.join(repoRoot, 'src/assets/fonts', woffName));
  const ttf = await subsetFont(buf, chars, { targetFormat: 'truetype' });
  await fs.writeFile(outPath, ttf);
  return outPath;
}

async function magickTextPng(outPath, { text, font, size, color, width, height, gravity = 'Center', spacing = 14, shadow = true }) {
  const args = [
    '-size', `${width}x${height}`, 'xc:none',
    '-font', font, '-pointsize', String(size),
    '-interline-spacing', String(spacing), '-gravity', gravity,
  ];
  if (shadow) args.push('-fill', 'rgba(0,0,0,0.52)', '-annotate', '+0+5', text);
  args.push('-fill', color, '-annotate', '+0+0', text, outPath);
  await execFileAsync('magick', args);
  return fs.readFile(outPath);
}

// 2560x1440 고해상도 씬 카드/키프레임 PNG 생성
async function buildSceneFrame(scene, fonts) {
  const W = 2560;
  const H = 1440;
  const outPng = path.join(framesDir, `${scene.id}.png`);
  const appIcon = await sharp(path.join(landingRoot, 'public/img/app-icon.png')).resize(136, 136).png().toBuffer();

  if (scene.kind === 'title' || scene.kind === 'ending') {
    const scrim = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <defs>
        <radialGradient id="rg" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stop-color="${scene.tone === 'drop' ? '#1e3a5f' : '#2c2010'}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#070a10" stop-opacity="0.9"/>
        </radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#rg)"/>
      <rect x="${W / 2 - 340}" y="${scene.kind === 'ending' ? 250 : 340}" width="680" height="64" rx="32" fill="rgba(251,191,36,0.18)" stroke="#fbbf24" stroke-width="2.5"/>
    </svg>`);

    const kBuf = await magickTextPng(path.join(framesDir, `${scene.id}-k.png`), {
      text: scene.kicker, font: fonts.play, size: 32, color: '#fde68a', width: 680, height: 64, shadow: false,
    });
    const tBuf = await magickTextPng(path.join(framesDir, `${scene.id}-t.png`), {
      text: scene.title, font: fonts.display, size: scene.kind === 'ending' ? 128 : 112, color: '#ffffff', width: 2100, height: 320, spacing: 26,
    });
    const sBuf = await magickTextPng(path.join(framesDir, `${scene.id}-s.png`), {
      text: scene.sub, font: fonts.body, size: 38, color: '#cbd5e1', width: 1900, height: 150, spacing: 14,
    });

    // 엔딩은 유튜브 종료 화면(하단 좌/우 카드) 안전 영역을 고려해 상단 65%에 집중 배치
    const topShift = scene.kind === 'ending' ? -90 : 0;
    const comps = [
      { input: scrim, left: 0, top: 0 },
      { input: kBuf, left: Math.round(W / 2 - 340), top: (scene.kind === 'ending' ? 250 : 340) },
      { input: tBuf, left: Math.round(W / 2 - 1050), top: 445 + topShift },
      { input: sBuf, left: Math.round(W / 2 - 950), top: 790 + topShift },
    ];
    if (scene.kind === 'title' || scene.kind === 'ending') {
      comps.push({ input: appIcon, left: Math.round(W / 2 - 68), top: (scene.kind === 'ending' ? 88 : 172) });
    }

    await sharp(path.join(bgDir, scene.bg))
      .resize(W, H, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
      .composite(comps)
      .png({ compressionLevel: 5 })
      .toFile(outPng);
    return outPng;
  }

  // 실제 앱 4K 스튜디오 샷 + 하단 Apple 키노트 시네마틱 캡션 리본
  const isLight = scene.tone === 'light';
  const barBg = isLight ? 'rgba(251,248,241,0.92)' : 'rgba(10,14,22,0.86)';
  const barStroke = isLight ? 'rgba(217,119,6,0.34)' : 'rgba(255,255,255,0.18)';
  const badgeBg = isLight ? '#d97706' : '#fbbf24';
  const badgeInk = isLight ? '#ffffff' : '#111827';
  const titleInk = isLight ? '#18181b' : '#f8fafc';

  const barSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect x="180" y="1246" width="2200" height="122" rx="61" fill="${barBg}" stroke="${barStroke}" stroke-width="2.5"/>
    <rect x="212" y="1276" width="380" height="62" rx="31" fill="${badgeBg}"/>
  </svg>`);

  const bBuf = await magickTextPng(path.join(framesDir, `${scene.id}-b.png`), {
    text: scene.badge, font: fonts.play, size: 28, color: badgeInk, width: 380, height: 62, shadow: false,
  });
  const tBuf = await magickTextPng(path.join(framesDir, `${scene.id}-t.png`), {
    text: scene.title, font: fonts.display, size: 46, color: titleInk, width: 1700, height: 80, gravity: 'West', shadow: false,
  });

  await sharp(path.join(shotsMasterDir, scene.shot))
    .resize(W, H, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
    .composite([
      { input: barSvg, left: 0, top: 0 },
      { input: bBuf, left: 212, top: 1276 },
      { input: tBuf, left: 624, top: 1267 },
    ])
    .png({ compressionLevel: 5 })
    .toFile(outPng);
  return outPng;
}

// 씬별 부드러운 Ken Burns 모션 클립 생성 (고속 고화질: 1920x1080 30fps 중간클립 → 웹 720p + YouTube 1440p 마스터)
async function encodeSceneClip(scene, pngPath, outMp4, width, height, fps) {
  const frames = Math.round(scene.dur * fps);
  // 부드러운 줌/팬 표현식 (overscan 1.07x 내에서 미세 이동 → 떨림 없는 키노트 움직임)
  let zp;
  if (scene.pan === 'zoomin') {
    zp = `zoompan=z='1.0+0.055*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
  } else if (scene.pan === 'zoomout') {
    zp = `zoompan=z='1.055-0.055*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
  } else if (scene.pan === 'panright') {
    zp = `zoompan=z='1.05':x='(iw-iw/zoom)*on/${frames}':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
  } else if (scene.pan === 'panleft') {
    zp = `zoompan=z='1.05':x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
  } else {
    zp = `zoompan=z='1.0+0.03*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
  }

  await execFileAsync('ffmpeg', [
    '-y', '-loop', '1', '-i', pngPath,
    '-vf', `${zp},format=yuv420p`,
    '-t', String(scene.dur),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    '-pix_fmt', 'yuv420p', '-r', String(fps),
    outMp4,
  ]);
}

// 4종 Act 01 스토리 트랙 초경량 무음 루프 클립 (각 4.5s, 960x540, <= 600KB)
async function buildStoryLoops() {
  const loops = [
    { name: 'loop-memo.mp4', shot: '02-todo-badge-dock.png', pan: 'zoomin' },
    { name: 'loop-timer.mp4', shot: '05-toolkit-dock-timers.png', pan: 'panright' },
    { name: 'loop-group.mp4', shot: '07-group-picker-3.png', pan: 'zoomin' },
    { name: 'loop-vote.mp4', shot: '09-class-vote-broadcast.png', pan: 'zoomout' },
  ];

  for (const l of loops) {
    const out = path.join(webVideoDir, l.name);
    const src = path.join(shotsMasterDir, l.shot);
    const fps = 30;
    const dur = 4.5;
    const frames = Math.round(dur * fps);
    // 앞뒤 대칭 사인 줌(seamless loop!)
    const zp = `zoompan=z='1.02+0.03*sin(PI*on/${frames})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=960x540:fps=${fps}`;
    await execFileAsync('ffmpeg', [
      '-y', '-loop', '1', '-i', src,
      '-vf', `${zp},format=yuv420p`,
      '-t', String(dur),
      '-an',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '26',
      '-movflags', '+faststart', '-pix_fmt', 'yuv420p',
      out,
    ]);
    const st = await fs.stat(out);
    console.log(`  ✓ ${l.name} (${Math.round(st.size / 1024)} KB)`);
  }
}

async function main() {
  await fs.mkdir(framesDir, { recursive: true });
  await fs.mkdir(clipsDir, { recursive: true });
  await fs.mkdir(webVideoDir, { recursive: true });

  const corpus = SCENES.map((s) => `${s.kicker || ''} ${s.badge || ''} ${s.title || ''} ${s.sub || ''}`).join(' ');
  const fonts = {
    display: await makeTtf('Paperlogy-8ExtraBold.woff2', corpus, path.join(workDir, 'display.ttf')),
    body: await makeTtf('Freesentation-6SemiBold.woff2', corpus, path.join(workDir, 'body.ttf')),
    play: await makeTtf('BMJUA.woff2', corpus, path.join(workDir, 'play.ttf')),
  };

  console.log('1) 14개 시네마틱 키프레임(2560x1440) 생성…');
  const framePaths = [];
  for (const sc of SCENES) {
    framePaths.push(await buildSceneFrame(sc, fonts));
  }

  console.log('2) 14개 씬 Ken Burns 클립(1920x1080 30fps) 인코딩…');
  const clipPaths = [];
  for (let i = 0; i < SCENES.length; i++) {
    const outClip = path.join(clipsDir, `${SCENES[i].id}.mp4`);
    await encodeSceneClip(SCENES[i], framePaths[i], outClip, 1920, 1080, 30);
    clipPaths.push(outClip);
  }

  console.log('3) 121 BPM XFade 비디오 마스터 + South Wind BGM & 자체 SFX(-14 LUFS) 믹싱…');
  const inputs = [];
  clipPaths.forEach((p) => inputs.push('-i', p));
  // 오디오 입력: idx = SCENES.length (BGM), +1..+5 (SFX)
  const bgmIdx = SCENES.length;
  inputs.push('-i', BGM_PATH);
  const sfxCues = [
    { file: 'enter-chime.mp3', delayMs: 400, vol: 0.42 },
    { file: 'zoom-in.mp3', delayMs: 13600, vol: 0.35 },
    { file: 'bubble-pop-1.mp3', delayMs: 28000, vol: 0.36 },
    { file: 'enter-chime.mp3', delayMs: 41600, vol: 0.50 }, // 0:42 드롭 빌드업
    { file: 'emote-cheer.mp3', delayMs: 45200, vol: 0.38 },
    { file: 'place-card.mp3', delayMs: 60000, vol: 0.36 },
    { file: 'emote-cheer.mp3', delayMs: 84000, vol: 0.42 }, // 엔딩
  ];
  sfxCues.forEach((c) => inputs.push('-i', path.join(sfxDir, c.file)));

  // 비디오 xfade 체인
  const vFilters = [];
  let offset = 0;
  let prev = '[0:v]';
  for (let i = 1; i < SCENES.length; i++) {
    offset += SCENES[i - 1].dur - XFADE;
    const outLabel = i === SCENES.length - 1 ? '[vout]' : `[v${i}]`;
    const tr = SCENES[i].trans || 'fade';
    vFilters.push(`${prev}[${i}:v]xfade=transition=${tr}:duration=${XFADE}:offset=${offset.toFixed(3)}${outLabel}`);
    prev = outLabel;
  }

  const totalDur = offset + SCENES[SCENES.length - 1].dur;
  // 오디오 믹스 + -14 LUFS / -1 dBTP 정규화 + 부드러운 인트로/아웃트로 페이드
  const aFilters = [];
  aFilters.push(`[${bgmIdx}:a]atrim=0:${totalDur.toFixed(2)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.6,afade=t=out:st=${(totalDur - 2.2).toFixed(2)}:d=2.2,volume=0.86[bgm]`);
  const mixInputs = ['[bgm]'];
  sfxCues.forEach((c, idx) => {
    const inIdx = bgmIdx + 1 + idx;
    const lbl = `[sfx${idx}]`;
    aFilters.push(`[${inIdx}:a]adelay=${c.delayMs}|${c.delayMs},volume=${c.vol}${lbl}`);
    mixInputs.push(lbl);
  });
  aFilters.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]`);

  const master1080 = path.join(workDir, 'tidy-task-showcase-1080p.mp4');
  await execFileAsync('ffmpeg', [
    '-y', ...inputs,
    '-filter_complex', [...vFilters, ...aFilters].join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-movflags', '+faststart',
    master1080,
  ]);

  // YouTube 업로드용 2560x1440 60fps 마스터 파생 (Git 제외)
  const master1440 = path.join(workDir, 'tidy-task-showcase-1440p60.mp4');
  await execFileAsync('ffmpeg', [
    '-y', '-i', master1080,
    '-vf', 'scale=2560:1440:flags=lanczos,fps=60,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'copy', '-movflags', '+faststart',
    master1440,
  ]);

  // 웹 극장 시어터 스트리밍본 (1280x720 30fps, <= 12MB)
  const webMp4 = path.join(webVideoDir, 'tidy-task-showcase-web.mp4');
  await execFileAsync('ffmpeg', [
    '-y', '-i', master1080,
    '-vf', 'scale=1280:720:flags=lanczos,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '26',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000',
    '-movflags', '+faststart',
    webMp4,
  ]);

  // 육안 검수용 4x4 컨택트 시트 생성
  await execFileAsync('ffmpeg', [
    '-y', '-i', webMp4,
    '-vf', 'fps=1/6,scale=480:270,tile=4x4',
    '-frames:v', '1',
    path.join(workDir, 'contact-sheet.jpg'),
  ]);

  console.log('4) Act 01 스토리 트랙 4종 초경량 무음 루프 생성…');
  await buildStoryLoops();

  const wStat = await fs.stat(webMp4);
  const mStat = await fs.stat(master1440);
  console.log(`\n✓ 신규 1:30 플래그십 홍보 영상 완성! (길이 약 ${totalDur.toFixed(1)}s)`);
  console.log(`  - 웹 시어터본: ${(wStat.size / 1024 / 1024).toFixed(2)} MB → landing/public/video/tidy-task-showcase-web.mp4`);
  console.log(`  - YouTube 1440p60 마스터: ${(mStat.size / 1024 / 1024).toFixed(2)} MB → output/promo-film-v1/tidy-task-showcase-1440p60.mp4`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
