import { readFile, access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const pages = JSON.parse(await readFile(new URL('./pages.json', import.meta.url)));
const files = ['index.html', ...pages.map(p => `docs/${p.slug}.html`), '404.html'];
const { revision } = JSON.parse(await readFile(path.join(root, 'provenance.json')));
const source = `https://github.com/OpenCoven/coven-threads/blob/${revision}/`;
const rendered = new Set();
let links = 0, fragments = 0;

for (const file of files) {
  const html = await readFile(path.join(root, file), 'utf8');
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (!url.startsWith('/') && !url.startsWith('#')) continue;
    const [route, fragment] = url.split('#');
    let target = route ? route.slice(1) : file;
    if (!target) target = 'index.html';
    else if (!path.extname(target)) target += '.html';
    await access(path.join(root, target));
    links++;
    if (fragment) {
      const body = target === file ? html : await readFile(path.join(root, target), 'utf8');
      assert.ok(body.includes(`id="${fragment}"`), `${file}: missing ${url}`);
      fragments++;
    }
  }
  assert.equal(html.match(/<h1[ >]/g)?.length, 1, file);
  assert.ok(html.includes('Skip to content') && html.includes('Source snapshot'), file);
  assert.doesNotMatch(html, /(?:href|src)="(?:javascript:|file:|\/Users\/)/i, file);
  assert.doesNotMatch(html, /<img [^>]*src="https?:/i, file);
  for (const [block, name] of html.matchAll(/<figure data-diagram="([^"]+)">[\s\S]*?<\/figure>/g)) {
    rendered.add(name);
    const png = `/diagrams/${name}.png`;
    assert.ok(block.includes(`href="${png}" class="art"><img src="${png}"`), name);
    assert.match(block, /<img [^>]*alt="[^"]+"/, name);
    assert.ok(block.includes(`href="${source}docs/diagrams/src/${name}.mmd"`), name);
    assert.ok(block.includes(`data-file="mmd" href="/diagrams/src/${name}.mmd"`), name);
    assert.ok(block.includes(`data-file="svg" href="/diagrams/${name}.svg"`), name);
    assert.ok(block.split('<figcaption>')[1]?.includes(`href="${png}"`), name);
  }
}

const diagrams = new URL('../docs/diagrams/', import.meta.url);
const names = (await readdir(new URL('src/', diagrams))).filter(f => f.endsWith('.mmd')).map(f => f.slice(0, -4));
assert.deepEqual(rendered, new Set(names), 'Each diagram needs an article and a source');
for (const name of names) {
  for (const asset of [`src/${name}.mmd`, `${name}.png`, `${name}.svg`]) {
    const original = await readFile(new URL(asset, diagrams));
    const served = await readFile(path.join(root, 'diagrams', asset));
    assert.ok(original.equals(served), `Stale diagram asset ${asset}`);
  }
}
console.log(`PASS: ${files.length} documents, ${links} local links/assets, ${fragments} fragments, ${rendered.size} local diagrams with matching originals.`);
