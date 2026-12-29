const http = require('http');
const fs = require('fs');
const path = require('path');
const mcpHandler = require('./api/mcp.js');
const todayHandler = require('./api/today.js');

const port = Number(process.env.PORT) || 8080;
const indexPath = path.join(__dirname, 'index.html');

const MANIFEST_JSON = "{\n  \"name\": \"213 \u8ab2\u8868\",\n  \"short_name\": \"213\",\n  \"description\": \"\u5357\u79d1\u5be6\u4e2d 213 \u73ed\u7d14\u9ed1\u6975\u7c21\u8ab2\u8868\u8207\u5168\u65e5\u4f5c\u606f\",\n  \"start_url\": \"/\",\n  \"scope\": \"/\",\n  \"display\": \"standalone\",\n  \"orientation\": \"portrait\",\n  \"background_color\": \"#000000\",\n  \"theme_color\": \"#000000\",\n  \"icons\": [\n    {\n      \"src\": \"/icon-192.png?v=2\",\n      \"sizes\": \"192x192\",\n      \"type\": \"image/png\",\n      \"purpose\": \"any maskable\"\n    },\n    {\n      \"src\": \"/icon-512.png?v=2\",\n      \"sizes\": \"512x512\",\n      \"type\": \"image/png\",\n      \"purpose\": \"any maskable\"\n    }\n  ]\n}\n";
const SW_JS = "self.addEventListener('install', (event) => {\n  self.skipWaiting();\n});\n\nself.addEventListener('activate', (event) => {\n  event.waitUntil(self.clients.claim());\n});\n\nself.addEventListener('fetch', (event) => {\n  event.respondWith(fetch(event.request));\n});\n";
const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" fill="none">\n  <rect width="120" height="120" rx="26" fill="#000000"/>\n  <rect x="1.5" y="1.5" width="117" height="117" rx="24.5" stroke="#242424" stroke-width="1.5"/>\n  <!-- Clock Ring -->\n  <circle cx="60" cy="54" r="30" stroke="#3A3A3A" stroke-width="2"/>\n  <!-- Cardinal Ticks -->\n  <line x1="60" y1="26" x2="60" y2="30" stroke="#8A8A8A" stroke-width="1.75" stroke-linecap="round"/>\n  <line x1="60" y1="78" x2="60" y2="82" stroke="#8A8A8A" stroke-width="1.75" stroke-linecap="round"/>\n  <line x1="32" y1="54" x2="36" y2="54" stroke="#8A8A8A" stroke-width="1.75" stroke-linecap="round"/>\n  <line x1="84" y1="54" x2="88" y2="54" stroke="#8A8A8A" stroke-width="1.75" stroke-linecap="round"/>\n  <!-- Hands pointing to 08:05 -->\n  <line x1="60" y1="54" x2="46.5" y2="62.2" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>\n  <line x1="60" y1="54" x2="71.5" y2="34.1" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>\n  <circle cx="60" cy="54" r="2.5" fill="#FFFFFF"/>\n  <!-- Daily Schedule Baseline -->\n  <line x1="30" y1="95" x2="90" y2="95" stroke="#3A3A3A" stroke-width="1.5" stroke-linecap="round"/>\n  <line x1="48" y1="95" x2="66" y2="95" stroke="#EAEAEA" stroke-width="2" stroke-linecap="round"/>\n</svg>\n';
const ICON_192 = Buffer.from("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", 'base64');
const ICON_512 = Buffer.from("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AJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACQkAAAgIQEAAAkJAABISAAAQEICAAASEgAAkJAAAICEBAAAJCQAACAhAQAACQkAAEhIAABAQgIAABISAACQkAAAgIQEAAAkJAAAICEBAAAJCQAASEgAAEBCAgAAEhIAAJCQAACAhAQAACT0/wAAAP//Po9xLgAAAAZJREFUAwA4Kr+m6s/MvAAAAABJRU5ErkJggg==", 'base64');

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

  if (urlPath === '/manifest.json') {
    res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    res.end(MANIFEST_JSON);
    return;
  }

  if (urlPath === '/sw.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    res.end(SW_JS);
    return;
  }

  if (urlPath === '/icon.svg') {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
    res.end(ICON_SVG);
    return;
  }

  if (urlPath === '/icon-192.png') {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
    res.end(ICON_192);
    return;
  }

  if (urlPath === '/icon-512.png') {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
    res.end(ICON_512);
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
