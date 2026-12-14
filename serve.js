// 极简静态服务器：node serve.js  然后手机与电脑同一局域网，浏览器打开 http://<电脑IP>:8080
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const ROOT = path.join(__dirname, 'app');
const PORT = 8080;
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.gpx':'application/gpx+xml', '.png':'image/png' };

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, () => {
  const nets = os.networkInterfaces();
  const addrs = [];
  for (const k in nets) for (const n of nets[k]) if (n.family === 'IPv4' && !n.internal) addrs.push(n.address);
  console.log('已启动：');
  console.log('  本机  http://localhost:' + PORT);
  addrs.forEach(a => console.log('  手机  http://' + a + ':' + PORT));
  console.log('提示：完整功能（定位 / 添加到主屏幕）需 HTTPS，建议部署到 GitHub Pages 或 Vercel。');
});
