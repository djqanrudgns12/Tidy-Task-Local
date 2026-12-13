// 랜딩페이지 체험판을 만든다: 앱 저장소를 web-demo 모드로 빌드해 landing/.web-demo/에 둔다.
// 체험판은 앱의 실제 Svelte 컴포넌트를 그대로 쓰므로, 앱 저장소의 의존성(루트 node_modules)이 필요하다.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const landingRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(landingRoot, '..');
const viteBin = path.join(repoRoot, 'node_modules/vite/bin/vite.js');

if (!fs.existsSync(viteBin)) {
  console.error('[web-demo] 앱 저장소 의존성이 없습니다. 저장소 맨 위에서 `npm ci`를 먼저 실행하세요.');
  process.exit(1);
}

let base = (process.env.BASE_PATH || '/Tidy-Task-Local/').trim();
if (!base.startsWith('/')) base = `/${base}`;
if (!base.endsWith('/')) base = `${base}/`;

const result = spawnSync(process.execPath, [viteBin, 'build', '--mode', 'web-demo'], {
  cwd: repoRoot,
  stdio: 'inherit',
  env: { ...process.env, WEB_DEMO_BASE: `${base}demo/` },
});
process.exit(result.status ?? 1);
