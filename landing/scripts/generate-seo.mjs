import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const site = new URL((process.env.SITE_URL || 'https://djqanrudgns12.github.io/Tidy-Task-Local/').replace(/\/+$/, '') + '/');
if (!/^https?:$/.test(site.protocol) || site.search || site.hash) throw new Error('SITE_URL 오류');

function lastmod(path) {
  try {
    const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', path], {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (date) return date;
  } catch { /* Git 이력이 없는 빌드에서도 결과를 동일하게 유지한다. */ }
  return '2026-12-13';
}

function attribute(tag, name) {
  const match = tag.match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim().toLowerCase();
}

const files = (await readdir(dist, { recursive: true })).map(path => path.replaceAll('\\', '/')).sort();
if (!files.includes('404.html') || !files.includes('index.html')) throw new Error('404.html 또는 index.html 누락');
const entries = [];
for (const path of files.filter(path => path.endsWith('.html'))) {
  const html = (await readFile(join(dist, path), 'utf8')).replace(/<!--[\s\S]*?-->/g, '');
  const markup = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_, attrs, body) => {
    if (attribute(attrs, 'type') === 'application/ld+json') {
      try { JSON.parse(body); }
      catch (error) { throw new Error(path + ' JSON-LD 오류', { cause: error }); }
    }
    return '';
  });
  const noindex = (markup.match(/<meta\b[^>]*>/gi) ?? []).some(tag =>
    attribute(tag, 'name') === 'robots' && /\bnoindex\b/.test(attribute(tag, 'content')));
  if (path === '404.html' && !noindex) throw new Error('404.html robots noindex 누락');
  if (noindex || !/(^|\/)index\.html$/.test(path)) continue;
  const loc = new URL(path.slice(0, -10).split('/').map(encodeURIComponent).join('/'), site);
  entries.push('  <url><loc>' + loc.href.replaceAll('&', '&amp;') + '</loc><lastmod>' + lastmod(path) + '</lastmod></url>');
}
await writeFile(join(dist, 'sitemap.xml'), [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...entries, '</urlset>', '',
].join('\n'));
await writeFile(join(dist, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + new URL('sitemap.xml', site) + '\n');
console.log('사이트맵 생성', entries.length, '쪽');
