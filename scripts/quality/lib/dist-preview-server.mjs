import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);

function readBodyBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Starts a local production-bundle static server from `frontend/dist` with
 * `/api/*` reverse proxy to `apiUrl` and gzip compression, matching Nginx behavior.
 */
export async function startDistPreviewServer({ distDir, apiUrl, apiPrefix = '/api/v1' }) {
  const absDist = path.resolve(distDir);
  if (!fs.existsSync(path.join(absDist, 'index.html'))) {
    throw new Error(`Missing production build at "${absDist}". Run "npm run build:fe" first.`);
  }

  const targetBase = String(apiUrl ?? '').replace(/\/+$/, '');
  const cleanPrefix = String(apiPrefix ?? '/api/v1').replace(/\/+$/, '');

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

      if (reqUrl.pathname === '/env-config.js') {
        const js = `window.__CORE_RUNTIME_CONFIG__ = Object.assign({}, window.__CORE_RUNTIME_CONFIG__, { apiBaseUrl: ${JSON.stringify(cleanPrefix)} });\n`;
        res.writeHead(200, {
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'no-cache',
          'content-length': String(Buffer.byteLength(js)),
        });
        res.end(js);
        return;
      }

      if (reqUrl.pathname === '/api' || reqUrl.pathname.startsWith('/api/')) {
        const upstreamUrl = `${targetBase}${reqUrl.pathname}${reqUrl.search}`;
        const forwardHeaders = {};
        for (const [k, v] of Object.entries(req.headers)) {
          if (!v || k === 'host' || k === 'connection' || k === 'content-length') continue;
          forwardHeaders[k] = Array.isArray(v) ? v.join(', ') : v;
        }

        const method = (req.method || 'GET').toUpperCase();
        const hasBody = method !== 'GET' && method !== 'HEAD';
        const body = hasBody ? await readBodyBuffer(req) : undefined;

        const upstreamRes = await fetch(upstreamUrl, {
          method,
          headers: forwardHeaders,
          body,
          redirect: 'manual',
        });

        const outHeaders = {};
        upstreamRes.headers.forEach((value, key) => {
          const lower = key.toLowerCase();
          if (lower === 'transfer-encoding' || lower === 'content-encoding' || lower === 'content-length') return;
          outHeaders[key] = value;
        });

        const buf = Buffer.from(await upstreamRes.arrayBuffer());
        outHeaders['content-length'] = String(buf.byteLength);
        res.writeHead(upstreamRes.status, outHeaders);
        res.end(buf);
        return;
      }

      const decodedPath = decodeURIComponent(reqUrl.pathname);
      const safeRel = path.normalize(decodedPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
      let filePath = path.join(absDist, safeRel || 'index.html');

      if (!filePath.startsWith(absDist)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let exists = fs.existsSync(filePath) && fs.statSync(filePath).isFile();
      if (!exists && !path.extname(decodedPath)) {
        filePath = path.join(absDist, 'index.html');
        exists = fs.existsSync(filePath);
      }

      if (!exists) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
      const raw = await fsp.readFile(filePath);
      const acceptGzip = String(req.headers['accept-encoding'] ?? '').includes('gzip');

      const headers = {
        'content-type': mime,
        'content-security-policy':
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' http: https: ws: wss:; frame-ancestors 'self'; base-uri 'self'; form-action 'self';",
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'SAMEORIGIN',
        'referrer-policy': 'strict-origin-when-cross-origin',
        'cache-control': filePath.includes(`${path.sep}assets${path.sep}`)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      };

      if (acceptGzip && COMPRESSIBLE_EXTS.has(ext) && raw.byteLength > 256) {
        const gz = zlib.gzipSync(raw, { level: 6 });
        headers['content-encoding'] = 'gzip';
        headers['content-length'] = String(gz.byteLength);
        res.writeHead(200, headers);
        res.end(gz);
        return;
      }

      headers['content-length'] = String(raw.byteLength);
      res.writeHead(200, headers);
      res.end(raw);
    } catch (err) {
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(err instanceof Error ? err.message : 'Preview proxy error');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
