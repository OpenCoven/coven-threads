import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { illustration, shell } from './layout.mjs';

const article = { title:'First', file:'docs/first.md', slug:'first', group:'Start' };
const next = { title:'Second', file:'docs/testing/second.md', slug:'testing/second', group:'Tests' };
const site = { pages:[article, next], revision:'b'.repeat(40), source:'https://example.org/revision/' };

test('the article shell names navigation, previous, nested next and revision source', () => {
  const html = shell(site, article, '<article></article>', [{id:'abc',text:'A & B',level:2}]);
  assert.match(html, /href="\/docs\/first" aria-current="page"/);
  assert.match(html, /rel="prev" href="\/"/);
  assert.match(html, /rel="next" href="\/docs\/testing\/second"/);
  assert.match(html, /href="https:\/\/example.org\/revision\/docs\/first.md"/);
  assert.equal(html.match(/href="#abc">A &amp; B/g).length,2);
  assert.doesNotMatch(html, /id="viewer"/);
  assert.doesNotMatch(shell(site,next,''), /rel="next"/);
});

test('diagram links survive without JS and viewer controls have accessible names', () => {
  const item = {name:'stack',url:'/diagrams/stack.png',width:800,height:960};
  const figure = illustration(item,'The "gate" & client','<p>Caption</p>',site.source);
  assert.match(figure, /href="\/diagrams\/stack.png" class="art"><img src="\/diagrams\/stack.png"/);
  assert.match(figure, /width="400" height="480" alt="The &quot;gate&quot; &amp; client"/);
  assert.match(figure, /<figcaption><p>Caption<\/p><\/figcaption>/);
  assert.match(figure, /data-file="mmd" href="\/diagrams\/src\/stack.mmd"/);
  assert.match(figure, /data-file="svg" href="\/diagrams\/stack\.svg"/);
  const html = shell(site,article,figure);
  for (const label of ['Open fullscreen','Zoom in','Zoom out','Reset zoom','Exit fullscreen (Esc)']) {
    assert.ok(html.includes(`aria-label="${label}"`),label);
  }
  assert.match(html, /<dialog id="viewer" aria-label="Fullscreen diagram">/);
});

test('every published diagram has a labeled SVG, 2× PNG and matching crossed paths', async () => {
  const dir = new URL('../docs/diagrams/',import.meta.url);
  const names = (await readdir(new URL('src/',dir))).filter(f => f.endsWith('.mmd'));
  assert.ok(names.length >= 6);
  for (const file of names) {
    const name = file.slice(0,-4);
    const source = await readFile(new URL('src/'+file,dir),'utf8');
    const svg = await readFile(new URL(name+'.svg',dir),'utf8');
    const png = await readFile(new URL(name+'.png',dir));
    assert.match(svg, /<title [^>]*>[^<]+<\/title>/,name);
    assert.match(svg, /<desc [^>]*>[^<]+<\/desc>/,name);
    const [,width,height] = svg.match(/viewBox="[^ ]+ [^ ]+ ([\d.]+) ([\d.]+)"/);
    assert.equal(png.readUInt32BE(16), Math.ceil(Number(width))*2,name);
    assert.equal(png.readUInt32BE(20), Math.ceil(Number(height))*2,name);
    const edges = source.split('\n').filter(s => /^\s*\w+ (?:-->|---|-\.->|-\.-x|~~~)/.test(s));
    const crossed = edges.flatMap((s,i) => s.includes('-.-x') ? [i] : []);
    const marked = [...source.matchAll(/linkStyle (\d+) /g)].map(m=>Number(m[1]));
    assert.deepEqual(marked,crossed,name);
    assert.equal((svg.match(/marker-end="[^"]*crossEnd/g) ?? []).length,crossed.length,name);
  }
});
