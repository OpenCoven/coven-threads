// Apply the saved preference before the stylesheet paints.
try {
  const saved = localStorage.getItem('threads-theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
} catch { /* Storage may be disabled. */ }
