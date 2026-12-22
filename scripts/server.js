'use strict';
/**
 * Bar Cepte API sunucusu: AI Barmen ve anonim kullanım sayaçları.
 * Kullanıcı hesabı, ödeme ya da kişisel veri tutmaz.
 */
const http = require('http');
const { timingSafeEqual } = require('crypto');
const { createAIAssistant } = require('./ai-assistant');
const { createMetricsStore } = require('./metrics-store');

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const ALLOWED_ORIGINS = new Set(['https://barcepte.com.tr', 'https://www.barcepte.com.tr', 'https://suluncaway.github.io', 'https://appassets.androidplatform.net']);

const aiAssistant = createAIAssistant();
const metrics = createMetricsStore();
const aiRateLimits = new Map();
const metricsRateLimits = new Map();

// Hourly per-address limit kept in memory only (addresses are never stored elsewhere).
function allowRequest(limits, ip, max) {
    const now = Date.now();
    const windowMs = 60 * 60 * 1000;
    const row = limits.get(ip) || { startedAt: now, count: 0 };
    if (now - row.startedAt >= windowMs) { row.startedAt = now; row.count = 0; }
    if (row.count >= max) return false;
    row.count++;
    limits.set(ip, row);
    if (limits.size > 5000) {
        for (const [key, value] of limits) if (now - value.startedAt >= windowMs) limits.delete(key);
    }
    return true;
}

// X-Forwarded-For is trusted only behind a known proxy (Render sets RENDER; elsewhere set TRUST_PROXY=1).
// The proxy appends the real client address last; earlier entries are client-controlled and spoofable.
// Without a proxy the header is fully client-controlled, so rate limits use the socket address.
const trustProxy = () => process.env.TRUST_PROXY === '1' || Boolean(process.env.RENDER);
// One IPv6 user usually owns a whole /64, so limits count the network instead of the single address.
function rateLimitKey(ip) {
    if (!ip.includes(':') || ip.includes('.')) return ip;
    const [head, tail] = ip.toLowerCase().split('%')[0].split('::');
    const left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
    const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
    return groups.slice(0, 4).map(group => group.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
function clientAddress(req) {
    const forwarded = trustProxy() ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() : '';
    return forwarded || req.socket?.remoteAddress || 'unknown';
}

function readJsonBody(req, maxBytes = 64 * 1024) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let bytes = 0;
        let tooLarge = false;
        req.on('data', chunk => {
            if (tooLarge) return;
            bytes += chunk.length;
            if (bytes > maxBytes) {
                tooLarge = true;
                return reject(new Error('Payload Too Large'));
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            if (tooLarge) return;
            try {
                const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid JSON object');
                resolve(parsed);
            } catch {
                reject(new Error('Invalid JSON'));
            }
        });
        req.on('error', reject);
    });
}

function isAdmin(req) {
    const auth = req.headers.authorization || '';
    if (!ADMIN_TOKEN || !auth.startsWith('Basic ')) return false;
    const credentials = Buffer.from(auth.slice(6), 'base64').toString('utf8');
    const separator = credentials.indexOf(':');
    if (separator < 0) return false;
    const actual = Buffer.from(credentials.slice(separator + 1));
    const expected = Buffer.from(ADMIN_TOKEN);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

function isAllowedOrigin(origin) {
    if (ALLOWED_ORIGINS.has(origin)) return true;
    try {
        const { protocol, hostname } = new URL(origin);
        return protocol === 'http:' && ['localhost', '127.0.0.1'].includes(hostname);
    } catch { return false; }
}

async function handleRequest(req, res) {
    const origin = req.headers.origin;
    if (origin) {
        if (!isAllowedOrigin(origin)) { res.writeHead(403); return res.end('Origin denied'); }
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') { res.writeHead(200); return res.end(); }

    const route = req.method + ' ' + new URL(req.url, 'http://localhost').pathname;

    if (route === 'GET /' || route === 'GET /health') {
        return sendJson(res, 200, { status: 'ok', service: 'Bar Cepte API', timestamp: new Date().toISOString() });
    }

    // Anahtar yalnızca sunucuda tutulur; istekler IP başına sınırlandırılır.
    if (route === 'POST /api/ai-assistant') {
        if (!allowRequest(aiRateLimits, rateLimitKey(clientAddress(req)), 12)) {
            return sendJson(res, 429, { success: false, reason: 'Saatlik AI kullanım sınırına ulaştın. Bir saat sonra tekrar dene.' });
        }
        try {
            const params = await readJsonBody(req, 32 * 1024);
            return sendJson(res, 200, { success: true, ...await aiAssistant.respond(params) });
        } catch (error) {
            // Only errors raised deliberately (with a status) carry a user-facing message; anything else may leak internals.
            if (!error.status) console.error('AI request failed:', error);
            return sendJson(res, Number(error.status) || 502, { success: false, reason: (error.status && error.message) || 'AI isteği tamamlanamadı.' });
        }
    }

    // Anonymous usage counters: only allow-listed event names and counts, nothing that identifies a person.
    if (route === 'POST /api/metrics') {
        if (!allowRequest(metricsRateLimits, rateLimitKey(clientAddress(req)), 60)) { res.writeHead(429); return res.end(); }
        try {
            const body = await readJsonBody(req, 4 * 1024);
            const counts = {};
            for (const [name, n] of Object.entries(body.events || {}).slice(0, 40)) {
                if (/^(tab|recipe|action):[a-z0-9_-]{1,40}$/.test(name) && Number.isInteger(n) && n > 0) counts[name] = Math.min(n, 50);
            }
            if (Object.keys(counts).length) await metrics.bump(new Date().toISOString().slice(0, 10), counts);
            res.writeHead(204); return res.end();
        } catch {
            res.writeHead(400); return res.end();
        }
    }
    if (route === 'GET /api/metrics/summary') {
        if (!isAdmin(req)) {
            res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Bar Cepte Admin", charset="UTF-8"' });
            return res.end('Unauthorized');
        }
        const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        const days = await metrics.since(since);
        const totals = {};
        for (const row of Object.values(days)) for (const [name, n] of Object.entries(row)) totals[name] = (totals[name] || 0) + n;
        return sendJson(res, 200, { since, totals: Object.fromEntries(Object.entries(totals).sort((a, b) => b[1] - a[1])), days });
    }

    res.writeHead(404);
    res.end('Bulunamadı');
}

const server = http.createServer((req, res) => {
    handleRequest(req, res).catch(error => {
        console.error('Request failed:', error.message);
        if (!res.headersSent) return sendJson(res, 503, { success: false, reason: 'Sunucuya şu an ulaşılamıyor. Tekrar dene.' });
        res.end();
    });
});

if (require.main === module) {
    server.listen(PORT, () => console.log(`Bar Cepte API çalışıyor (port ${PORT})`));
}

module.exports = { rateLimitKey, server, clientAddress, readJsonBody };
