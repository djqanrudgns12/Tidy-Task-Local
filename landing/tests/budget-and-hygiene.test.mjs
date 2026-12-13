import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const landingRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = path.resolve(landingRoot, '..');
const distDir = path.join(landingRoot, 'dist');
// 실제 앱 화면 그림(체험 포스터 · 첫 화면 책상 · 설치 실촬영)
const realShotDirs = ['public/img/demo', 'public/img/desk', 'public/img/install'].map((d) => path.join(landingRoot, d));

async function walkFiles(dir, skip = new Set()) {
  const out = [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (skip.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await walkFiles(full, skip));
    else out.push(full);
  }
  return out;
}

test('공개 저장소 랜딩·워크플로 소스에 절대 경로 및 금지어가 없다', async () => {
  const files = [
    ...await walkFiles(landingRoot, new Set(['node_modules', 'dist', 'generated', 'public', '.web-demo'])),
    path.join(repoRoot, '.github/workflows/pages-deploy.yml'),
    path.join(repoRoot, '.github/workflows/release-trigger-pages.yml'),
  ];
  const forbidden = /(\/Users\/|file:\/\/\/|\.gemini|MIT\s+License|오픈\s*소스)/i;

  for (const file of files) {
    if (!/\.(html|js|mjs|svelte|css|yml|yaml|md|json)$/.test(file)) continue;
    // 자기 자신 테스트 파일은 패턴 문자열이 들어 있으므로 제외
    if (file.endsWith('budget-and-hygiene.test.mjs') || file.endsWith('facts-sync.test.mjs') || file.endsWith('FONT-LICENSES.md')) continue;
    const text = await fs.readFile(file, 'utf8');
    assert.doesNotMatch(text, forbidden, `금지 문자열 발견: ${path.relative(repoRoot, file)}`);
  }
});

test('빌드 산출물과 실제 화면 그림 용량이 성능 예산을 지킨다', async () => {
  try {
    await fs.access(distDir);
  } catch {
    return; // 빌드 전 단계에서는 건너뜀
  }

  for (const req of [
    'index.html', '404.html', 'robots.txt', 'sitemap.xml',
    'privacy/index.html', 'guides/index.html',
    'guides/memo-dday/index.html', 'guides/classroom-toolkit/index.html', 'guides/install-update/index.html',
    'guides/troubleshooting/index.html', 'features/index.html',
    'guides/class-timer/index.html', 'guides/random-picker/index.html', 'guides/seating-chart/index.html', 'guides/class-vote/index.html',
    'favicon.ico', 'apple-touch-icon.png', 'manifest.webmanifest',
    // 브라우저 체험판(앱 web-demo 빌드)
    'demo/index.html',
  ]) {
    await assert.doesNotReject(fs.access(path.join(distDir, req)), `필수 페이지 누락: ${req}`);
  }

  const assetsDir = path.join(distDir, 'assets');
  const assetFiles = await walkFiles(assetsDir);
  for (const f of assetFiles) {
    if (!f.endsWith('.js')) continue;
    const gzKb = zlib.gzipSync(await fs.readFile(f)).length / 1024;
    const base = path.basename(f);
    if (base.startsWith('main-')) {
      assert.ok(gzKb <= 15, `초기 JS 청크 예산 초과: ${base} (${gzKb.toFixed(1)} KB gz)`);
    } else if (base.startsWith('motion-gsap-')) {
      assert.ok(gzKb <= 55, `모션 청크 예산 초과: ${base} (${gzKb.toFixed(1)} KB gz)`);
    }
  }

  // 체험판은 검색에 잡히지 않아야 한다(홈페이지의 일부일 뿐 독립 페이지가 아님)
  const demoHtml = await fs.readFile(path.join(distDir, 'demo/index.html'), 'utf8');
  assert.match(demoHtml, /<meta name="robots" content="noindex"\s*\/?>/, '체험판에 noindex가 없음');

  let totalBytes = 0;
  for (const dir of realShotDirs) {
    for (const f of await walkFiles(dir)) if (f.endsWith('.webp')) totalBytes += (await fs.stat(f)).size;
  }
  const totalMb = totalBytes / (1024 * 1024);
  assert.ok(totalMb <= 8.0, `실제 화면 WebP 총합 8MB 초과: ${totalMb.toFixed(2)} MB`);
});
