import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const readmes = ['README.md', 'README.zh-CN.md', 'README.zh-TW.md'];
const checkExternal = process.argv.includes('--external');
const cases = new Map();
const external = new Set();
const errors = [];

for (const readme of readmes) {
  const markdown = readFileSync(new URL(readme, root), 'utf8');
  const paths = new Set();
  for (const [, path] of markdown.matchAll(/\]\(\s*(?:\.\/)?(cases\/[\w.-]+\.md)(?:#[^\s)]*)?\s*\)/g)) {
    if (!existsSync(new URL(path, root))) errors.push(`${readme}: missing file ${path}`);
    if (path !== 'cases/_template.md') paths.add(path);
  }
  if (paths.size === 0) errors.push(`${readme}: no case links found`);
  cases.set(readme, paths);

  for (const [, url] of markdown.matchAll(/\]\(\s*(https?:\/\/[^\s)]+)/g)) external.add(url);
}

const original = cases.get(readmes[0]);
for (const readme of readmes.slice(1)) {
  const paths = cases.get(readme);
  for (const path of original) if (!paths.has(path)) errors.push(`${readme}: missing link to ${path}`);
  for (const path of paths) if (!original.has(path)) errors.push(`${readme}: extra link to ${path}`);
}

if (checkExternal) {
  const results = await Promise.all([...external].map(async (url) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      await response.body?.cancel();
      return response.ok ? '' : `${url}: HTTP ${response.status}`;
    } catch (error) {
      const message = String(error.message).replace(/[\r\n]/g, ' ');
      return `${url}: ${message}`;
    }
  }));
  errors.push(...results.filter(Boolean));
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Checked ${original.size} case links across ${readmes.length} READMEs.`);
  if (checkExternal) console.log(`Checked ${external.size} external links.`);
}
