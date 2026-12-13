import { mkdir, readFile, writeFile } from 'node:fs/promises';
import {
  RELEASE_API, compareVersions, isValidExeUrl, normalizeRelease, parseReleasePayload,
} from '../src/boot/release-links.js';

const dir = new URL('../src/generated/', import.meta.url);
const file = new URL('release-snapshot.json', dir);
const releases = 'https://github.com/djqanrudgns12/Tidy-Task-Local/releases';
const fallback = normalizeRelease({
  version: '6.1.1', url: releases + '/download/v6.1.1/Tidy.Task_6.1.1_x64-setup.exe',
  size: 95439336, date: '2026-12-11T03:18:12Z',
});

async function request(url, options) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), ...options });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response;
}

async function fromApi() {
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  return parseReleasePayload(await (await request(RELEASE_API, { headers })).json());
}

async function fromUpdater() {
  const data = await (await request(releases + '/latest/download/latest.json')).json();
  const url = data.platforms?.['windows-x86_64']?.url ?? data.platforms?.['windows-x86_64-nsis']?.url;
  if (!isValidExeUrl(url)) return null;
  // 업데이트 명세에는 파일 크기가 없어 실제 첨부 파일의 응답 헤더로 확인한다.
  const head = await request(url, { method: 'HEAD' });
  return normalizeRelease({
    version: String(data.version).replace(/^v/, ''), url, date: data.pub_date,
    size: Number(head.headers.get('content-length')), notes: [data.notes],
  });
}

let cached;
try { cached = normalizeRelease(JSON.parse(await readFile(file, 'utf8'))); }
catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }

let release;
for (const source of [fromApi, fromUpdater]) {
  try {
    release = await source();
    if (release) break;
    console.warn(source.name, '유효한 설치 파일 없음');
  } catch (error) { console.warn(source.name, error.message); }
}
if (!release && !process.argv.includes('--allow-cached')) throw new Error('릴리스 조회 실패');
if (cached && (!release || compareVersions(cached.version, release.version) > 0)) {
  console.log('기존 스냅샷 유지', cached.tag);
} else {
  if (!release) console.warn('기본 스냅샷 사용');
  release ??= fallback;
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify(release, null, 2) + '\n');
  console.log('release-snapshot.json', release.tag, release.sizeLabel, release.dateLabel);
}
