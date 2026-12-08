/* =========================================================================
   Servidor do site (Node 18+, sem dependências). Uso: npm start
   Entrega dist/site e liga /api/leads e /api/luna.
   Variáveis de ambiente: PORT (padrão 3000), LEADS_WEBHOOK_URL,
   ANTHROPIC_API_KEY.
   ========================================================================= */
const http = require('node:http');
const { createReadStream } = require('node:fs');
const { stat } = require('node:fs/promises');
const { pipeline } = require('node:stream');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', 'dist', 'site');
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY = 64 * 1024;

const API = {
  '/api/leads': require('./leads-endpoint.js'),
  '/api/luna': require('./luna-proxy.js'),
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.kml': 'application/vnd.google-earth.kml+xml',
  '.kmz': 'application/vnd.google-earth.kmz',
};

function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY) chunks.push(chunk);
  }
  if (size > MAX_BODY) return { status: 413, error: 'corpo_grande_demais' };
  try {
    return { body: size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {} };
  } catch (e) {
    return { status: 400, error: 'json_invalido' };
  }
}

// Os handlers de server/ usam a assinatura req.body + res.status().json()
async function api(handler, req, res) {
  const { body, status, error } = await readBody(req);
  if (error) return json(res, status, { error });
  req.body = body;
  res.status = (code) => ({ json: (data) => json(res, code, data) });
  await handler(req, res);
}

async function file(urlPath, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'method_not_allowed' });

  let target = path.join(ROOT, decodeURIComponent(urlPath));
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) return json(res, 404, { error: 'nao_encontrado' });

  let info;
  try {
    info = await stat(target);
    if (info.isDirectory()) {
      target = path.join(target, 'index.html');
      info = await stat(target);
    }
  } catch (e) {
    return json(res, 404, { error: 'nao_encontrado' });
  }

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'content-length': info.size,
    'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=86400',
  });
  if (req.method === 'HEAD') return res.end();
  pipeline(createReadStream(target), res, () => {});
}

http
  .createServer(async (req, res) => {
    const urlPath = req.url.split('?')[0];
    try {
      if (Object.hasOwn(API, urlPath)) await api(API[urlPath], req, res);
      else await file(urlPath, req, res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) json(res, 500, { error: 'erro_interno' });
      else res.end();
    }
  })
  .listen(PORT, () => console.log(`Lumoa Dunes em http://localhost:${PORT}`));
