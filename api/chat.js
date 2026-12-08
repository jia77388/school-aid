// Vercel Serverless Function: 代理 DeepSeek 请求，key 只保存在环境变量中
const API_URL = 'https://api.deepseek.com/v1/chat/completions';

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method Not Allowed' });
        return;
    }

    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
        res.status(500).json({ error: '服务端未配置 DEEPSEEK_API_KEY' });
        return;
    }

    const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});

    let upstream;
    try {
        upstream = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey
            },
            body
        });
    } catch (err) {
        res.status(502).json({ error: '上游 AI 服务请求失败' });
        return;
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');

    if (!upstream.body) {
        res.end(await upstream.text());
        return;
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(decoder.decode(value, { stream: true }));
        }
    } finally {
        res.end();
    }
};