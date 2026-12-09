// Netlify Edge Function: 代理 DeepSeek 请求，key 只保存在环境变量中
export default async (request, context) => {
    if (request.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
            status: 405,
            headers: { 'content-type': 'application/json' }
        });
    }

    const apiKey =
        (globalThis.Netlify?.env?.get?.('DEEPSEEK_API_KEY')) ||
        (context?.env?.DEEPSEEK_API_KEY) || '';

    if (!apiKey) {
        return new Response(JSON.stringify({ error: '服务端未配置 DEEPSEEK_API_KEY' }), {
            status: 500,
            headers: { 'content-type': 'application/json' }
        });
    }

    const body = await request.text();

    const upstream = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + apiKey
        },
        body
    });

    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') || 'text/event-stream; charset=utf-8');
    headers.set('Cache-Control', 'no-cache');

    return new Response(upstream.body, { status: upstream.status, headers });
};