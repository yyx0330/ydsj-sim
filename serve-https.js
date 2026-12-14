// 本地 HTTPS 静态服务器（支持手机局域网测试「定位 + 添加到主屏幕」）
// 用法：node serve-https.js  手机与电脑同 WiFi，访问 https://<电脑IP>:8443（自签名证书，首次会有警告，点继续即可）
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, 'app');
const CERT_DIR = path.join(__dirname, 'certs');
const KEY = path.join(CERT_DIR, 'key.pem');
const CERT = path.join(CERT_DIR, 'cert.pem');
const PORT = 8443;
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.gpx':'application/gpx+xml', '.png':'image/png' };

function findOpenssl(){
  const cs = ['openssl', 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe', '/usr/bin/openssl'];
  for(const c of cs){ try{ execFileSync(c, ['version'], {stdio:'ignore'}); return c; }catch(e){} }
  return null;
}

if(!fs.existsSync(CERT) || !fs.existsSync(KEY)){
  const o = findOpenssl();
  if(!o){ console.error('未找到 openssl，请安装 Git for Windows 或指定 openssl 路径。'); process.exit(1); }
  fs.mkdirSync(CERT_DIR, {recursive:true});
  execFileSync(o, ['req','-x509','-newkey','rsa:2048','-keyout',KEY,'-out',CERT,'-days','3650','-nodes','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'], {stdio:'inherit'});
  console.log('已生成自签名证书到 certs/');
}

function handler(req, res){
  let p = decodeURIComponent(req.url.split('?')[0]);
  if(p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if(!file.startsWith(ROOT)){ res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data)=>{
    if(err){ res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control':'no-store' });
    res.end(data);
  });
}

https.createServer({ key: fs.readFileSync(KEY), cert: fs.readFileSync(CERT) }, handler).listen(PORT, ()=>{
  const addrs = [];
  const nets = os.networkInterfaces();
  for(const k in nets) for(const n of nets[k]) if(n.family==='IPv4' && !n.internal) addrs.push(n.address);
  console.log('HTTPS 服务已启动：');
  console.log('  本机  https://localhost:' + PORT);
  addrs.forEach(a => console.log('  手机  https://' + a + ':' + PORT));
  console.log('提示：自签名证书首次访问会有安全警告，点「高级→继续前往」即可；生产使用建议部署到 GitHub Pages。');
});
