import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { preview } from './serve.mjs';

test('the preview survives a clean rebuild and serves the new files with their own MIME types', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'threads-preview-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  assert.equal((await preview(root, '/missing')).status, 503);
  await writeFile(path.join(root, '404.html'), 'Lost');
  assert.equal((await preview(root, '/missing')).status, 404);
  for (const [file, url, type] of [
    ['index.html', '/', 'text/html'], ['guide.html', '/guide', 'text/html'],
    ['drawing.png', '/drawing.png', 'image/png'], ['drawing.svg', '/drawing.svg', 'image/svg+xml'],
    ['source.mmd', '/source.mmd', 'text/plain']
  ]) {
    await writeFile(path.join(root, file), file);
    const response = await preview(root, url);
    assert.equal(response.status, 200);
    assert.equal(response.type.split(';')[0], type);
    assert.equal(response.body.toString(), file);
  }
});
