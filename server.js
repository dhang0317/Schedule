const http = require('http');
const fs = require('fs');
const path = require('path');
const mcpHandler = require('./api/mcp.js');
const todayHandler = require('./api/today.js');

const port = Number(process.env.PORT) || 8080;
const indexPath = path.join(__dirname, 'index.html');

function createResAdapter(res) {
  let statusCode = 200;
  res.status = (code) => {
    statusCode = code;
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
    return res;
  };
  const origEnd = res.end.bind(res);
  res.end = (chunk, encoding, cb) => {
    if (!res.headersSent) {
      res.writeHead(statusCode);
    }
    return origEnd(chunk, encoding, cb);
  };
  return res;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  const staticFiles = {
    '/manifest.json': { file: 'manifest.json', type: 'application/manifest+json; charset=utf-8' },
    '/sw.js': { file: 'sw.js', type: 'application/javascript; charset=utf-8' },
    '/icon-192.png': { file: 'icon-192.png', type: 'image/png' },
    '/icon-512.png': { file: 'icon-512.png', type: 'image/png' },
  };
  if (staticFiles[urlPath]) {
    const entry = staticFiles[urlPath];
    fs.readFile(path.join(__dirname, entry.file), (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': entry.type, 'Cache-Control': 'public, max-age=3600' });
      res.end(data);
    });
    return;
  }

  if (urlPath === '/api/today') {
    todayHandler(req, createResAdapter(res)).catch((err) => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: String(err.message || err) }));
      }
    });
    return;
  }

  if (urlPath === '/api/mcp') {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', async () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (raw) {
          req.body = JSON.parse(raw);
        }
        await mcpHandler(req, createResAdapter(res));
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: String(err.message || err) }));
        }
      }
    });
    return;
  }

  fs.readFile(indexPath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Server listening on port ${port}`);
});
