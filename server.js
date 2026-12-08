// 校园AED系统 - 静态页面 + DeepSeek 代理服务
// key 只保存在服务端环境变量（或同目录 .env），不会发送到浏览器
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

// 读取同目录 .env（KEY=VALUE），已存在的环境变量优先
function loadEnv() {
    try {
        const txt = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
        txt.split(/\r?\n/).forEach((line) => {
            const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
            if (!m || !m[1]) return;
            const val = m[2].replace(/^["']|["']$/g, '');
            if (!process.env[m[1]]) process.env[m[1]] = val;
        });
    } catch (e) { /* 没有 .env 时忽略 */ }
}
loadEnv();

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.DEEPSEEK_API_KEY;
const API_HOST = 'api.deepseek.com';
const API_PATH = '/v1/chat/completions';
const MAX_BODY = 512 * 1024;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

function sendJSON(res, status, obj) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
}

function proxyChat(req, res) {
    if (!API_KEY) {
        return sendJSON(res, 500, { error: '服务端未配置 DEEPSEEK_API_KEY' });
    }
    let body = '';
    let tooLarge = false;
    req.on('data', (chunk) => {
        body += chunk;
        if (body.length > MAX_BODY) { tooLarge = true; req.destroy(); }
    });
    req.on('end', () => {
        if (tooLarge) return sendJSON(res, 413, { error: '请求内容过大' });

        const upstream = https.request({
            hostname: API_HOST,
            path: API_PATH,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + API_KEY,
                'Content-Length': Buffer.byteLength(body)
            }
        }, (upRes) => {
            res.writeHead(upRes.statusCode || 502, {
                'Content-Type': upRes.headers['content-type'] || 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive'
            });
            upRes.pipe(res);
        });

        upstream.on('error', () => {
            if (!res.headersSent) sendJSON(res, 502, { error: '上游 AI 服务请求失败' });
            else res.end();
        });

        upstream.write(body);
        upstream.end();
    });
}

function serveStatic(req, res) {
    let urlPath;
    try {
        urlPath = decodeURIComponent(req.url.split('?')[0]);
    } catch (e) {
        res.writeHead(400);
        return res.end('Bad Request');
    }
    if (urlPath === '/') urlPath = '/AED.html';

    const filePath = path.join(__dirname, path.normalize(urlPath));
    if (!filePath.startsWith(__dirname + path.sep)) {
        res.writeHead(403);
        return res.end('Forbidden');
    }

    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(404);
            return res.end('Not Found');
        }
        res.writeHead(200, {
            'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
        });
        if (req.method === 'HEAD') res.end();
        else res.end(data);
    });
}

const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api/chat') return proxyChat(req, res);
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res);
    res.writeHead(405);
    res.end('Method Not Allowed');
});

server.listen(PORT, () => {
    console.log('校园AED系统已启动: http://localhost:' + PORT);
    if (!API_KEY) console.log('警告: 未配置 DEEPSEEK_API_KEY，AI 功能将不可用');
});