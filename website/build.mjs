import { readFile, writeFile, mkdir, cp, rm, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { Marked, Renderer } from 'marked';
import GithubSlugger from 'github-slugger';
import { headingText } from './heading-text.mjs';
import { searchText, searchPassages } from './search-index.mjs';
import { escape, illustration, shell } from './layout.mjs';

const here = import.meta.dirname;
const root = path.dirname(here);
const out = path.join(here, 'dist');
const pages = JSON.parse(await readFile(path.join(here, 'pages.json'), 'utf8'));
const revision = process.env.VERCEL_GIT_COMMIT_SHA ||
  execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
const source = `https://github.com/OpenCoven/coven-threads/blob/${revision}/`;
const routes = new Map(pages.map(p => [p.file, `/docs/${p.slug}`]));
const site = { pages, revision, source };
await rm(out, {recursive:true, force:true});
await mkdir(out, {recursive:true});
await cp(path.join(here,'assets'), path.join(out,'assets'), {recursive:true});

// Use checkout bytes even before a revision is available on GitHub.
const diagrams = path.join(root, 'docs/diagrams');
const media = new Map();
await mkdir(path.join(out, 'diagrams/src'), {recursive:true});
for (const file of (await readdir(path.join(diagrams, 'src'))).filter(f => f.endsWith('.mmd'))) {
  const name = path.basename(file, '.mmd');
  for (const asset of [`src/${file}`, `${name}.svg`, `${name}.png`]) {
    const bytes = await readFile(path.join(diagrams, asset));
    await writeFile(path.join(out, 'diagrams', asset), bytes);
    const item = { url: '/diagrams/' + asset };
    if (asset.endsWith('.png')) {
      item.width = bytes.readUInt32BE(16);
      item.height = bytes.readUInt32BE(20);
      item.name = name;
    }
    media.set('docs/diagrams/' + asset, item);
  }
}

const search = [];
for (const p of pages) {
  const markdown = await readFile(path.join(root,p.file),'utf8');
  const slugger = new GithubSlugger();
  const toc = [];
  const parser = new Marked({gfm:true});
  const relativePath = href => path.posix.join(path.posix.dirname(p.file), href);
  function resolve(href, image=false) {
    if (/^(https?:|mailto:|#)/.test(href)) return href;
    const [relative, fragment] = href.split('#');
    const resolved = relativePath(relative);
    const target = routes.get(resolved) ?? media.get(resolved)?.url;
    if (!target && image) throw Error(`Missing local image ${href} in ${p.file}`);
    return (target ?? source + resolved) + (fragment ? '#' + fragment : '');
  }
  parser.use({renderer:{
    heading({tokens,depth}) {
      const html = this.parser.parseInline(tokens);
      const text = headingText(tokens);
      const id = escape(slugger.slug(text));
      if (depth === 2 || depth === 3) toc.push({id,text,level:depth});
      const anchor = `<a class="heading-anchor" href="#${id}" aria-label="Link to ${escape(text)}">#</a>`;
      return `<h${depth} id="${id}">${html}${depth === 1 ? '' : anchor}</h${depth}>`;
    },
    link({href,title,tokens}) {
      return `<a href="${escape(resolve(href))}"${title ? ` title="${escape(title)}"` : ''}>${this.parser.parseInline(tokens)}</a>`;
    },
    image({href,text}) {
      return `<img src="${escape(resolve(href,true))}" alt="${escape(text)}" loading="lazy">`;
    },
    table(token) {
      const name = token.header.map(cell => headingText(cell.tokens)).join(', ');
      return `<div class="table-scroll" tabindex="0" role="region" aria-label="${escape(name)}">${new Renderer().table.call(this,token)}</div>`;
    }
  }});

  const tokens = parser.lexer(markdown);
  const text = searchText(tokens);
  search.push({title:p.title,url:routes.get(p.file),text,passages:searchPassages(tokens)});
  const blocks = tokens.filter(t => t.type !== 'space');
  if (blocks[0].depth !== 1 || blocks[1].type !== 'paragraph') throw Error(`Expected title and lead in ${p.file}`);
  const opening = parser.parser(blocks.splice(0,2));
  const minutes = Math.max(1, Math.ceil(text.split(/\s+/).length / 220));
  const rule = `<div class="rule"><span></span>${minutes} min read</div>`;
  let html = '';
  for (let i = 0; i < blocks.length; i++) {
    const token = blocks[i];
    const image = token.type === 'paragraph' && token.tokens.length === 1 && token.tokens[0];
    if (image?.type !== 'image') {
      html += parser.parser([token]);
      continue;
    }
    const item = media.get(relativePath(image.href));
    const caption = blocks[++i];
    if (!item?.name || !image.text || caption?.tokens?.[0]?.type !== 'em' ||
        !caption.tokens.some(t => t.type === 'link' && t.href === image.href)) {
      throw Error(`Expected local diagram, alt, caption and matching full-size link in ${p.file}`);
    }
    html += illustration(item, image.text, parser.parser([caption]), source);
  }
  await mkdir(path.join(out,'docs',path.dirname(p.slug)),{recursive:true});
  await writeFile(path.join(out,`docs/${p.slug}.html`),shell(site, p, `<article>${opening}${rule}${html}</article>`, toc));
}
const home = `<section class="hero"><h1>Coven Threads</h1>
<p class="lead">Who can change a familiar’s memory? The Coven daemon authenticates the caller and owns the write. Threads checks the authority behind the request and returns a verdict.</p>
<div class="hero-actions"><a class="primary" href="/docs/concepts">Start with concepts <span>→</span></a><a href="/docs/architecture#the-end-to-end-enforcement-flow">Trace a request →</a></div>
<div class="boundary"><span>Familiar / client</span><b aria-hidden="true">→</b><span class="trusted">Coven daemon <small>Threads validator</small></span><b aria-hidden="true">→</b><span>Protected surface</span></div>
<p class="caption">Only the daemon can act on a verdict. A proposal to replace protected <code>MEMORY.md</code> stops before staging.</p></section>
<section class="intro-grid" aria-label="Reading paths">
<a href="/docs/authority-model"><span class="eyebrow">Operators</span><h2>Read a verdict</h2><p>Distinguish a refusal from a repairable failure and find out when a new binding is required.</p></a>
<a href="/docs/channels-and-strands"><span class="eyebrow">Contracts</span><h2>Look up a channel</h2><p>Check the minimum evidence for compaction, serialization and ordinary writes.</p></a>
<a href="/docs/testing/e2e-contract"><span class="eyebrow">Contributors</span><h2>Test the boundary</h2><p>Trace a request through the real daemon and inspect the files, audit rows and pending state.</p></a>
<a href="/docs/phases#current-decision"><span class="eyebrow">Reviewers</span><h2>Check the evidence</h2><p>Find the current daemon pin, the Phase 5 criteria and the decisions that remain with Val.</p></a>
</section>`;
await writeFile(path.join(out,'index.html'),shell(site, {title:'Overview'},home));
const recovery = '<h1>Page not found</h1><p>Check the address or <a href="/">return to the handbook</a>. You can also search for a term or browse the <a href="/docs/glossary">glossary</a>.</p>';
await writeFile(path.join(out,'404.html'),shell(site,{title:'Page not found'},recovery));
await writeFile(path.join(out,'search.json'),JSON.stringify(search));
await writeFile(path.join(out,'provenance.json'),JSON.stringify({repository:'OpenCoven/coven-threads',revision,pages:pages.map(p=>p.file)},null,2));
const config = JSON.parse(await readFile(path.join(here,'vercel.json'),'utf8'));
await writeFile(path.join(out,'vercel.json'),JSON.stringify({cleanUrls:true,headers:config.headers},null,2));
console.log(`Built ${pages.length+1} pages from ${revision}`);
