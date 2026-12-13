import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const landingRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = path.resolve(landingRoot, '..');
const distDir = path.join(landingRoot, 'dist');
const shotsDir = path.join(landingRoot, 'public/img/shots');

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
    ...await walkFiles(landingRoot, new Set(['node_modules', 'dist', 'generated', 'public'])),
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

test('빌드 산출물과 스튜디오 샷 용량이 성능 예산을 지킨다', async () => {
  try {
    await fs.access(distDir);
  } catch {
    return; // 빌드 전 단계에서는 건너뜀
  }

  for (const req of [
    'index.html', '404.html', 'robots.txt', 'sitemap.xml',
    'privacy/index.html', 'guides/index.html',
    'guides/memo-dday/index.html', 'guides/classroom-toolkit/index.html', 'guides/install-update/index.html',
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
    } else if (/Island-/.test(base)) {
      assert.ok(gzKb <= 35, `아일랜드 청크 예산 초과: ${base} (${gzKb.toFixed(1)} KB gz)`);
    }
  }

  const shotFiles = (await walkFiles(shotsDir)).filter((f) => f.endsWith('.webp'));
  if (shotFiles.length) {
    let totalBytes = 0;
    for (const f of shotFiles) {
      totalBytes += (await fs.stat(f)).size;
    }
    const totalMb = totalBytes / (1024 * 1024);
    assert.ok(totalMb <= 8.0, `스튜디오 WebP 총합 8MB 초과: ${totalMb.toFixed(2)} MB`);
  }
});
