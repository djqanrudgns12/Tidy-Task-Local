// 랜딩에 쓰는 "실제 앱 화면" 그림을 체험판 빌드에서 직접 촬영합니다(다시 그린 흉내가 아니라 앱 컴포넌트 렌더).
// 쓰는 법: 체험판 개발 서버를 띄운 뒤(npx vite --mode web-demo --port 5192)
//   NODE_PATH=<playwright가 있는 node_modules> node scripts/web-demo/capture-landing-media.cjs [기준 주소]
// 결과: landing/public/img/desk/*.webp(첫 화면 조각), landing/public/img/demo/*.webp(체험 무대 포스터)
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const repoRoot = path.resolve(__dirname, '../..');
const sharp = require(path.join(repoRoot, 'landing/node_modules/sharp'));
const BASE = process.argv[2] || 'http://localhost:5192/Tidy-Task-Local/demo/';
const deskDir = path.join(repoRoot, 'landing/public/img/desk');
const demoDir = path.join(repoRoot, 'landing/public/img/demo');
fs.mkdirSync(deskDir, { recursive: true });
fs.mkdirSync(demoDir, { recursive: true });

async function main() {
  const { ALL_DEMOS, DESK_DEMOS } = await import(path.join(repoRoot, 'scripts/web-demo/demo-catalog.mjs'));
  const browser = await chromium.launch();
  const failures = [];

  async function open(query, width, height, scale = 2) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => failures.push(`${query}: ${e.message.slice(0, 160)}`));
    await page.goto(`${BASE}?${query}&session=capture`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(2600);
    return { ctx, page };
  }
  const clear = (page) => page.addStyleTag({ content: 'html,body,#app{background:transparent !important}' });
  async function save(buffer, file, width) {
    await sharp(buffer).resize({ width, withoutEnlargement: true }).webp({ quality: 84, alphaQuality: 90 }).toFile(file);
  }

  // 1) 첫 화면 책상 조각(2배 해상도)
  {
    const { ctx, page } = await open('demo=memo&theme=amber&notes=96', 340, 560);
    await save(await page.screenshot(), path.join(deskDir, 'memo.webp'), 680);
    await ctx.close();
  }
  for (const skin of ['w1', 'w4']) {
    const { ctx, page } = await open(`demo=dday&skin=${skin}`, 420, 420);
    await clear(page);
    await save(await page.locator('.dw-stage').first().screenshot({ omitBackground: true }), path.join(deskDir, `dday-${skin}.webp`), 472);
    await ctx.close();
  }
  {
    const { ctx, page } = await open('demo=digital', 760, 520);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    await save(await page.screenshot(), path.join(deskDir, 'timer.webp'), 1520);
    await ctx.close();
  }
  {
    const { ctx, page } = await open('demo=toolkit', 820, 76);
    await clear(page);
    await page.waitForTimeout(400);
    await save(await page.screenshot({ omitBackground: true }), path.join(deskDir, 'toolbar.webp'), 1640);
    await ctx.close();
  }

  // 2) 체험 무대 포스터: iframe을 불러오기 전에 보이는 같은 화면.
  //    교실 도구는 1배(가볍게). 메모 창은 무대에서 1.5배 넘게 키워 보이고 터치 기기에서는
  //    "눌러서 직접 써 보기" 전까지 포스터가 그대로 보이므로 2배로 찍는다(1배는 태블릿에서 흐렸음).
  for (const demo of ALL_DEMOS) {
    const scale = DESK_DEMOS.some((d) => d.id === demo.id) ? 2 : 1;
    const { ctx, page } = await open(`demo=${demo.id}`, demo.w, demo.h, scale);
    if (['digital', 'analog', 'hourglass', 'stopwatch'].includes(demo.id)) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(700);
    }
    await save(await page.screenshot(), path.join(demoDir, `${demo.id}.webp`), Math.min(1280, demo.w * scale));
    await ctx.close();
  }

  await browser.close();
  if (failures.length) {
    console.error('페이지 오류:', failures.join('\n'));
    process.exitCode = 1;
  }
  console.log('촬영 완료');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
