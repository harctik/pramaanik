/*
 * Local static server for frontend/.
 * Follows the rules in vercel.json (clean URLs, no trailing slash, custom 404, headers),
 * so a page that works here works the same on the host.
 *
 *   node scripts/serve.js            http://127.0.0.1:4102
 *   PORT=5000 node scripts/serve.js
 *
 * It listens on 127.0.0.1 unless HOST says otherwise.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'frontend');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 4102);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

const rules = (require('../vercel.json').headers || []).map((rule) => ({
  match: new RegExp('^' + rule.source + '$'),
  headers: rule.headers
}));

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch (e) {
    return false;
  }
}

function resolve(pathname) {
  const base = path.join(ROOT, pathname);
  if (base !== ROOT && !base.startsWith(ROOT + path.sep)) return null;
  return [base, base + '.html', path.join(base, 'index.html')].find(isFile) || null;
}

function send(req, res, status, file, pathname) {
  const headers = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' };
  for (const rule of rules) {
    if (!rule.match.test(pathname)) continue;
    for (const header of rule.headers) headers[header.key] = header.value;
  }
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

function handle(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }

  let pathname;
  let query;
  try {
    const url = new URL('http://localhost' + req.url);
    pathname = decodeURIComponent(url.pathname);
    query = url.search;
  } catch (e) {
    res.writeHead(400);
    return res.end();
  }

  /* /page.html -> /page, /dir/index -> /dir, /dir/ -> /dir */
  const clean = pathname
    .replace(/\.html$/, '')
    .replace(/\/index$/, '/')
    .replace(/(.)\/+$/, '$1')
    .replace(/^\/{2,}/, '/');
  if (clean !== pathname) {
    res.writeHead(308, { Location: encodeURI(clean) + query });
    return res.end();
  }

  const file = resolve(pathname);
  if (file) return send(req, res, 200, file, pathname);
  return send(req, res, 404, path.join(ROOT, '404.html'), pathname);
}

const server = http.createServer(handle);

if (require.main === module) {
  server.listen(PORT, HOST, () => console.log(`PRAMAANIK on http://${HOST}:${PORT}`));
}

module.exports = server;
