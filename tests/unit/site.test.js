'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');

const merkle = require('../../frontend/js/merkle.js');
const routes = require('../../frontend/js/routes.js');
const server = require('../../scripts/serve.js');

const FRONTEND = path.join(__dirname, '..', '..', 'frontend');

test('every leaf climbs to the root, and a changed record does not', async () => {
  for (const size of [1, 2, 5, 7, 8]) {
    const records = Array.from({ length: size }, (_, i) => 'record ' + i);
    const levels = await merkle.tree(records);
    const root = levels.at(-1)[0];
    for (let i = 0; i < size; i++) {
      assert.equal(await merkle.climb(levels[0][i], merkle.path(levels, i)), root);
      const changed = await merkle.hash(records[i] + '1');
      assert.notEqual(await merkle.climb(changed, merkle.path(levels, i)), root);
    }
  }
});

test('the hash is SHA-256', async () => {
  assert.equal(await merkle.hash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('redirects stay on this site', () => {
  assert.deepEqual(routes.parseRedirect('/admin/flags?case=1'), { path: '/admin/flags', url: '/admin/flags?case=1', role: 'admin', isPublic: false });
  assert.equal(routes.parseRedirect('/citizen/trace.html?id=PMT-2006').url, '/citizen/trace?id=PMT-2006');
  assert.equal(routes.parseRedirect('/auditor/').path, '/auditor');
  for (const bad of [null, '', 'admin', '//example.com', 'https://example.com', '/\\example.com', '/admin\n', '/not-a-page', 'javascript:alert(1)']) {
    assert.equal(routes.parseRedirect(bad), null, String(bad));
  }
});

test('every route has a page and every local link has a target', () => {
  const exists = (route) => [route + '.html', route + '/index.html'].some((f) => fs.existsSync(path.join(FRONTEND, f)));
  for (const route of routes.PAGES) assert.ok(exists(route), route);

  const pages = fs.readdirSync(FRONTEND, { recursive: true }).filter((f) => f.endsWith('.html'));
  for (const page of pages) {
    const html = fs.readFileSync(path.join(FRONTEND, page), 'utf8');
    for (const [, target] of html.matchAll(/\s(?:href|src|action)="([^"]+)"/g)) {
      if (target.startsWith('#')) continue;
      assert.ok(target.startsWith('/'), `${page}: ${target} is not an absolute path`);
      const clean = target.split(/[?#]/)[0];
      assert.ok(clean === '/' || exists(clean) || fs.existsSync(path.join(FRONTEND, clean)), `${page}: ${target}`);
    }
  }
});

function get(port, target) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: target }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, location: res.headers.location, body }));
    }).on('error', reject);
  });
}

test('the local server follows the hosting rules', async (t) => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const { port } = server.address();

  for (const route of ['/', ...routes.PAGES]) assert.equal((await get(port, route)).status, 200, route);

  assert.equal((await get(port, '/admin/')).location, '/admin');
  assert.equal((await get(port, '/admin/index.html')).location, '/admin');
  assert.equal((await get(port, '/citizen/trace.html?id=PMT-2006')).location, '/citizen/trace?id=PMT-2006');
  assert.ok(!(await get(port, '//example.com/')).location.startsWith('//'));

  const missing = await get(port, '/nothing-here');
  assert.equal(missing.status, 404);
  assert.match(missing.body, /not in the ledger/);
  for (const escape of ['/..%2fpackage.json', '/%2e%2e/package.json', '/js/..%2f..%2fpackage.json']) {
    assert.equal((await get(port, escape)).status, 404, escape);
  }
});
