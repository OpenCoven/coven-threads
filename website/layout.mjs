export const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const repo = 'https://github.com/OpenCoven/coven-threads';
const paths = {
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  theme: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 1-9-9Z',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  close: 'M5 5l14 14M19 5 5 19',
  out: 'M5 12h14', in: 'M5 12h14M12 5v14',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6'
};
function icon(name) {
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
const button = (name,label,attr) => `<button type="button" ${attr} aria-label="${label}" title="${label}">${icon(name)}</button>`;

export function illustration({url,name,width,height},alt,caption,source) {
  const files = `<a data-file="mmd" href="/diagrams/src/${name}.mmd">Mermaid</a><a data-file="svg" href="/diagrams/${name}.svg">SVG</a>`;
  return `<figure data-diagram="${name}">
    <div class="tools"><a class="original" href="${source}docs/diagrams/src/${name}.mmd">Source ↗</a>${files}
      ${button('expand','Open fullscreen','data-expand hidden aria-haspopup="dialog"')}
    </div>
    <a href="${url}" class="art"><img src="${url}" width="${width/2}" height="${height/2}" alt="${escape(alt)}"></a>
    <figcaption>${caption}</figcaption>
  </figure>`;
}

const viewer = `<dialog id="viewer" aria-label="Fullscreen diagram">
  <div class="tools">
    ${button('out','Zoom out','data-zoom="-1"')}<output aria-label="Zoom level">100%</output>
    ${button('in','Zoom in','data-zoom="1"')}${button('reset','Reset zoom','data-zoom="0"')}
    ${button('close','Exit fullscreen (Esc)','data-close autofocus')}
  </div>
  <div class="canvas" tabindex="0" role="region" aria-label="Diagram, scroll to pan"></div>
  <div class="tools copies"><button data-copy="mmd">Copy Mermaid source</button><button data-copy="svg">Copy SVG</button></div>
  <span role="status"></span>
</dialog>`;
const search = `<dialog id="search-dialog" aria-labelledby="search-label">
  <div class="tools"><label id="search-label" for="search-input">Search Threads</label>${button('close','Close search','data-close')}</div>
  <input id="search-input" type="search" autofocus placeholder="Concept, channel or identifier" autocomplete="off">
  <p role="status"></p><div id="search-results"></div>
</dialog>`;
const brand = `<a class="brand" href="/"><img src="/assets/sigil.svg" width="28" height="28" alt="">Coven Threads <span>Docs</span></a>`;
const theme = button('theme','Switch color theme','data-theme-toggle hidden');
const links = `<a href="https://docs.opencoven.ai">Coven Docs ↗</a><a href="${repo}">GitHub ↗</a>`;

function navigation(pages, current) {
  let last;
  const entries = [{title:'Overview'}, ...pages];
  return entries.map(p => {
    const label = p.group === last ? '' : `<p class="nav-label">${escape(p.group)}</p>`;
    last = p.group;
    const url = p.slug ? '/docs/' + p.slug : '/';
    return `${label}<a href="${url}"${current.title === p.title ? ' aria-current="page"' : ''}>${escape(p.title)}</a>`;
  }).join('');
}

function neighbors(pages, page) {
  const i = pages.indexOf(page);
  if (i < 0) return '';
  const prev = pages[i-1], next = pages[i+1];
  return `<nav aria-label="Adjacent pages" class="page-bottom">
    <a rel="prev" href="${prev ? '/docs/'+prev.slug : '/'}"><span>← Previous</span>${escape(prev?.title ?? 'Overview')}</a>
    ${next ? `<a rel="next" href="/docs/${next.slug}"><span>Next →</span>${escape(next.title)}</a>` : ''}
  </nav>`;
}

export function shell({pages,revision,source},page,body,toc=[]) {
  const title = escape(page.title);
  const canonical = source + (page.file ?? 'README.md');
  const nav = navigation(pages,page);
  const outline = toc.map(h=>`<a class="depth-${h.level}" href="#${h.id}">${escape(h.text)}</a>`).join('');
  const context = page.file ? `<div class="crumb"><span>${escape(page.group)}</span> <span>›</span> ${title}</div>` : '';
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${title} · Coven Threads</title>
<meta name="description" content="${title} · Typed authority contracts for protected familiar surfaces.">
<link rel="icon" href="/assets/sigil.svg" type="image/svg+xml">
<script src="/assets/theme.js"></script>
<link rel="stylesheet" href="/assets/style.css">
<script src="/assets/site.js" type="module"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header>${brand}${button('search','Search documentation','data-search hidden')}${theme}
  <details id="mobile-nav"><summary aria-label="Documentation menu">${icon('menu')}</summary>
    <nav aria-label="Mobile documentation">${nav}<div class="ecosystem">${links}</div></nav>
  </details>
</header>
<div class="layout">
  <aside class="sidebar">
    ${brand}
    <button class="search-button" type="button" data-search hidden>${icon('search')} Search <kbd>⌘ K</kbd></button>
    <nav aria-label="Documentation">${nav}</nav>
    <div class="ecosystem">${links}${theme}</div>
  </aside>
  <main id="main" tabindex="-1">
    ${outline ? `<details id="contents"><summary>On this page</summary><nav aria-label="Article sections">${outline}</nav></details>` : ''}
    ${context}
    <div class="page-meta"><span>OpenCoven/coven-threads</span><a href="${canonical}">Source ↗</a></div>
    ${body}
    ${neighbors(pages,page)}
    <footer>Source snapshot <a href="${repo}/tree/${revision}">${revision.slice(0,8)}</a>
      <p>These pages explain the contracts. <a href="${source}docs/README.md#normative-sources">Check the normative sources ↗</a></p>
    </footer>
  </main>
  ${outline ? `<nav class="toc" aria-label="On this page"><p>On this page</p>${outline}</nav>` : ''}
</div>
${search}
${body.includes('<figure ') ? viewer : ''}
</body></html>`;
}
