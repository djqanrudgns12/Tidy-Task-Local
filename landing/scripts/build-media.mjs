import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runStep(scriptName) {
  const target = path.join(__dirname, scriptName);
  console.log(`\n══ [build-media] ${scriptName} 시작 ══`);
  const { stdout, stderr } = await execFileAsync(process.execPath, [target], {
    maxBuffer: 20 * 1024 * 1024,
  });
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
}

async function main() {
  await runStep('render-studio-shots.mjs');
  await runStep('render-og-poster.mjs');
  await runStep('render-promo-film.mjs');
  console.log('\n✓ 전체 미디어 파이프라인(4K 12컷 + OG/포스터 + 1:30 홍보 영상 + 4종 루프) 완료!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
