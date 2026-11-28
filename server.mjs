// 로컬 개발 서버: web/ 정적 파일 + api/ 함수를 Vercel과 같은 경로로 제공합니다.
// 실행: npm run dev  (같은 폴더의 .env 파일이 있으면 환경변수로 읽습니다)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as context from './api/context.js';
import * as routes from './api/routes.js';
import * as mapConfig from './api/map-config.js';

const PORT = Number(process.env.PORT) || 3000;
const WEB = path.resolve('web');
const api = { '/api/context': context, '/api/routes': routes, '/api/map-config': mapConfig };
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    try {
      const handler = api[url.pathname]?.[req.method];
      if (handler) {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
        const response = await handler(new Request(url, { method: req.method, headers: req.headers, body }));
        res.writeHead(response.status, Object.fromEntries(response.headers));
        return res.end(Buffer.from(await response.arrayBuffer()));
      }
      if (api[url.pathname]) return res.writeHead(405).end('Method not allowed');
      const file = path.join(WEB, url.pathname === '/' ? 'index.html' : url.pathname);
      if (!file.startsWith(WEB)) return res.writeHead(403).end();
      const data = await fs.readFile(file);
      res.writeHead(200, {
        'Content-Type': (types[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8',
      });
      res.end(data);
    } catch (e) {
      res.writeHead(e.code === 'ENOENT' ? 404 : 500).end(e.code === 'ENOENT' ? 'Not found' : 'Server error');
    }
  })
  .listen(PORT, () => console.log(`http://localhost:${PORT}`));
