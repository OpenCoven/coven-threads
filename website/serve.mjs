import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.mmd': 'text/plain; charset=utf-8', '.txt': 'text/plain'
};

export async function preview(root, url) {
  try {
    let name = decodeURIComponent(new URL(url, 'http://localhost').pathname);
    if (name === '/') name = '/index.html';
    else if (!path.extname(name)) name += '.html';
    const file = path.resolve(root, '.' + name);
    if (!file.startsWith(root + path.sep)) throw Error('outside root');
    return { status: 200, type: types[path.extname(file)] || 'application/octet-stream', body: await readFile(file) };
  } catch {
    // A clean rebuild removes the error page along with the requested file.
    const body = await readFile(path.join(root, '404.html')).catch(() => null);
    if (!body) return { status: 503, type: types['.txt'], body: 'Preview unavailable. Retry after the build finishes.' };
    return { status: 404, type: types['.html'], body };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.join(import.meta.dirname, 'dist');
  const port = Number(process.env.THREADS_DOCS_PORT || 18474);
  http.createServer(async (req, res) => {
    const { status, type, body } = await preview(root, req.url);
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  }).listen(port, '127.0.0.1', () => console.log(`Threads docs: http://127.0.0.1:${port}`));
}
