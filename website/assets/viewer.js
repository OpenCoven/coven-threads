export function setupViewer() {
  const dialog = document.querySelector('#viewer');
  if (!dialog) return;
  const canvas = dialog.querySelector('.canvas');
  const image = new Image();
  const output = dialog.querySelector('output');
  const status = dialog.querySelector('[role=status]');
  let figure, opener, zoom, fit;

  // Size the image itself. A transformed image can leave its top and left
  // edges outside the scrollable area at high magnification.
  function size(step = 0) {
    const x = (canvas.scrollLeft + canvas.clientWidth / 2) / canvas.scrollWidth;
    const y = (canvas.scrollTop + canvas.clientHeight / 2) / canvas.scrollHeight;
    if (!step) {
      const original = figure.querySelector('img');
      fit = Math.min(canvas.clientWidth - 24,
        (canvas.clientHeight - 24) * original.getAttribute('width') / original.getAttribute('height'), Number(original.getAttribute('width')) * 2);
      zoom = 1;
    } else zoom = Math.min(4,Math.max(0.5,zoom + step * 0.25));
    image.style.width = Math.round(fit * zoom) + 'px';
    output.value = Math.round(zoom * 100) + '%';
    canvas.scrollLeft = x * canvas.scrollWidth - canvas.clientWidth / 2;
    canvas.scrollTop = y * canvas.scrollHeight - canvas.clientHeight / 2;
  }
  function open(source, trigger) {
    figure = source;
    opener = trigger;
    const original = source.querySelector('img');
    canvas.append(image);
    image.src = original.src;
    image.alt = original.alt;
    status.textContent = '';
    dialog.showModal();
    size();
  }
  for (const item of document.querySelectorAll('figure[data-diagram]')) {
    const expand = item.querySelector('[data-expand]');
    expand.hidden = false;
    expand.onclick = () => open(item, expand);
    const art = item.querySelector('.art');
    art.setAttribute('aria-haspopup','dialog');
    art.onclick = e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      open(item,art);
    };
  }
  for (const button of dialog.querySelectorAll('[data-zoom]')) {
    button.onclick = () => size(Number(button.dataset.zoom));
  }
  dialog.addEventListener('keydown',event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = {'+':1,'=':1,'-':-1,'0':0}[event.key];
    if (step !== undefined) {
      event.preventDefault();
      size(step);
    }
  });
  for (const button of dialog.querySelectorAll('[data-copy]')) {
    button.onclick = async () => {
      const kind = button.dataset.copy;
      const url = figure.querySelector(`a[data-file="${kind}"]`).href;
      try {
        const response = await fetch(url);
        if (!response.ok) throw Error('Missing source');
        await navigator.clipboard.writeText(await response.text());
        status.textContent = kind === 'svg' ? 'SVG copied' : 'Mermaid source copied';
      } catch {
        const link = document.createElement('a');
        link.href = url;
        link.textContent = 'Open file to copy manually';
        status.replaceChildren(link);
      }
    };
  }
  window.addEventListener('resize', () => { if (dialog.open) size(); });
  dialog.addEventListener('close', () => opener.focus({preventScroll:true}));
}
