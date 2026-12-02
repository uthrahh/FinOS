/* Tiny static server for dist/ (localhost only). Usage: npm start  ->  http://localhost:5173 */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, 'dist'), port = Number(process.env.PORT) || 5173;
http.createServer((req, res) => {
  const f = path.join(root, 'index.html');
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(500); return res.end('Run npm run build first'); } res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(b); });
}).listen(port, '127.0.0.1', () => console.log('FiTrack on http://localhost:' + port));
