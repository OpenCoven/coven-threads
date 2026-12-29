import { excerpt, hasMatch, highlightMatches } from './search-text.js';
import { setupViewer } from './viewer.js';

for (const button of document.querySelectorAll('[data-theme-toggle]')) {
  button.hidden = false;
  button.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('threads-theme',theme); } catch { /* Use this page only. */ }
  });
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
}
for (const details of document.querySelectorAll('details')) {
  document.addEventListener('click',event => {
    if (!details.contains(event.target) || event.target.closest('a')) details.open = false;
  });
  details.addEventListener('keydown',event => {
    if (event.key === 'Escape' && details.open) {
      details.open = false;
      details.querySelector('summary').focus();
    }
  });
}

const dialog = document.querySelector('#search-dialog');
const input = dialog.querySelector('input');
const results = dialog.querySelector('#search-results');
const status = dialog.querySelector('[role=status]');
let index;
function highlighted(text, query, className) {
  const container = document.createElement('span');
  container.className = className;
  for (const part of highlightMatches(text, query)) {
    const node = document.createElement(part.match ? 'mark' : 'span');
    node.textContent = part.text;
    container.append(node);
  }
  return container;
}
async function find() {
  const q = input.value.trim();
  results.replaceChildren();
  status.textContent = q ? 'Searching…' : 'Try Forced, Gate 4 or WindowCloseReason.';
  if (!q) return;
  try {
    index ??= fetch('/search.json').then(r => {
      if (!r.ok) throw Error('No search index');
      return r.json();
    });
    const pages = await index;
    if (q !== input.value.trim()) return;
    const matches = pages.filter(p => hasMatch(p.title+' '+p.text,q))
      .sort((a,b) => Number(hasMatch(b.title,q))-Number(hasMatch(a.title,q)));
    status.textContent = matches.length
      ? `${matches.length} ${matches.length === 1 ? 'page' : 'pages'} found`
      : 'No pages found. Try a shorter term or check the spelling.';
    for (const page of matches) {
      const link = document.createElement('a');
      link.href = page.url;
      link.append(highlighted(page.title,q,'search-title'),
        highlighted(excerpt(page.text,q,180,page.passages),q,'search-excerpt'));
      results.append(link);
    }
  } catch {
    index = undefined;
    status.textContent = 'Search could not load. Use the documentation menu to browse.';
  }
}
function openSearch() {
  if (document.querySelector('dialog[open]')) return;
  dialog.showModal();
  input.select();
  find();
}
for (const button of document.querySelectorAll('[data-search]')) {
  button.hidden = false;
  button.onclick = openSearch;
}
document.addEventListener('keydown',e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearch();
  }
});
dialog.addEventListener('keydown',e => {
  // A search input can consume Escape to clear itself before the dialog closes.
  if (e.key === 'Escape' && !e.isComposing) {
    e.preventDefault();
    dialog.close();
    return;
  }
  if (e.key === 'Enter' && e.target === input && !e.isComposing) results.firstElementChild?.click();
  if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
  const items = [input,...results.children];
  const i = items.indexOf(e.target);
  if (i < 0) return;
  e.preventDefault();
  items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
});
input.addEventListener('input',find);

for (const pre of document.querySelectorAll('pre')) {
  const code = pre.querySelector('code');
  if (!code) continue;
  const frame = document.createElement('div');
  frame.className = 'sample';
  const button = document.createElement('button');
  button.textContent = 'Copy code';
  button.setAttribute('aria-live','polite');
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      document.getSelection().removeAllRanges();
      document.getSelection().addRange(range);
      button.textContent = 'Selected for manual copy';
    }
    setTimeout(() => { button.textContent = 'Copy code'; },2500);
  };
  pre.before(frame);
  pre.tabIndex = 0;
  frame.append(button,pre);
}

// Observe the wrapper and the table. Font loading can change the minimum
// column width without resizing the article.
if ('ResizeObserver' in window) {
  for (const region of document.querySelectorAll('.table-scroll')) {
    function refresh() {
      const scroll = region.scrollWidth > region.clientWidth;
      region.toggleAttribute('data-scroll',scroll);
      region.tabIndex = scroll ? 0 : -1;
    }
    // The cue changes the region’s height. Write outside the observer delivery.
    const observer = new ResizeObserver(() => requestAnimationFrame(refresh));
    refresh();
    observer.observe(region);
    observer.observe(region.querySelector('table'));
  }
}

const outline = [...document.querySelectorAll('.toc a')];
if (outline.length) {
  const headings = outline.map(a => document.getElementById(a.hash.slice(1)));
  let current;
  function updateOutline() {
    const active = outline[Math.max(0,headings.findLastIndex(h => h.getBoundingClientRect().top <= 105))];
    if (active === current) return;
    current?.removeAttribute('aria-current');
    current = active;
    active.setAttribute('aria-current','location');
    const rail = active.parentElement;
    if (active.offsetTop < rail.scrollTop || active.offsetTop + active.offsetHeight > rail.scrollTop + rail.clientHeight) {
      rail.scrollTop = active.offsetTop - 60;
    }
  }
  window.addEventListener('scroll', updateOutline, {passive:true});
  updateOutline();
}
setupViewer();
