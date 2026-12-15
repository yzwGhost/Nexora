import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const designPath = path.join(root, 'personal-workspace-design.html');
const faviconPath = path.join(root, 'public', 'favicon.svg');
const loaderPath = path.join(root, 'public', 'brand', 'nexora-loader.svg');

test('navigation shows the approved Nexora logo', async () => {
  const html = await readFile(designPath, 'utf8');
  assert.match(html, /<img class="brand-logo" src="\.\/public\/brand\/nexora-logo-dark\.svg" alt="Nexora" height="32"/);
});

test('favicon is available through HTTP', async () => {
  const favicon = await readFile(faviconPath);
  const server = createServer((request, response) => {
    if (request.url !== '/favicon.svg') {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': 'image/svg+xml' });
    response.end(favicon);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/favicon.svg`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<svg/);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('loader unmounts as soon as loading finishes', async () => {
  const html = await readFile(designPath, 'utf8');
  assert.match(html, /window\.addEventListener\('load', \(\) => document\.getElementById\('app-loader'\)\?\.remove\(\), \{ once: true \}\)/);
  assert.doesNotMatch(html, /setTimeout\([^)]*app-loader|app-loader[^]*setTimeout/);
});

test('loader renders statically for reduced motion', async () => {
  const loader = await readFile(loaderPath, 'utf8');
  assert.match(loader, /@media\(prefers-reduced-motion: reduce\)/);
  assert.match(loader, /animation:none/);
});
