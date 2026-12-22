const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('Rate-limit address ignores X-Forwarded-For unless a proxy is trusted', () => {
    const { clientAddress } = require('../scripts/server');
    const req = {headers: {'x-forwarded-for': 'spoofed, 203.0.113.9'}, socket: {remoteAddress: '198.51.100.7'}};
    const saved = {TRUST_PROXY: process.env.TRUST_PROXY, RENDER: process.env.RENDER};
    try {
        delete process.env.TRUST_PROXY; delete process.env.RENDER;
        assert.equal(clientAddress(req), '198.51.100.7');
        process.env.TRUST_PROXY = '1';
        assert.equal(clientAddress(req), '203.0.113.9');
        delete process.env.TRUST_PROXY; process.env.RENDER = 'true';
        assert.equal(clientAddress(req), '203.0.113.9');
    } finally {
        for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    }
});

test('Electron desktop main.js server allows all essential application assets', () => {
    const assets = require('../web-assets.json');
    const packaged = require('../package.json').build.files;
    for (const asset of assets) {
        assert.ok(fs.existsSync(path.join(__dirname, '..', asset)), `missing asset: ${asset}`);
        assert.ok(packaged.includes(asset), `not packaged: ${asset}`);
    }
    const mainContent = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
    assert.match(mainContent, /require\('\.\/web-assets\.json'\)/);
    assert.match(mainContent, /require\('\.\/desktop-server'\)/);
    assert.ok(packaged.includes('desktop-server.js'), 'not packaged: desktop-server.js');
    const serverContent = fs.readFileSync(path.join(__dirname, '..', 'desktop-server.js'), 'utf8');
    assert.match(serverContent, /'\.mp4': 'video\/mp4'/);
    // Sabit port: rastgele port origin değiştirir ve tarayıcı depolamasını erişilmez kılır.
    assert.ok(!/server\.listen\(0/.test(serverContent), 'random port must not be used');
    assert.ok(/DESKTOP_PORT = \d+/.test(serverContent), 'single fixed desktop port');
    assert.match(fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8'), /requestSingleInstanceLock/);
});

test('Frontend support and ingredient resolution are robust against missing elements and languages', () => {
    const gameJs = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
    const supportJs = fs.readFileSync(path.join(__dirname, '..', 'support.js'), 'utf8');

    // support.js guards supportCloseBtn
    assert.match(supportJs, /const supportCloseBtn = document\.getElementById\('support-close'\);/);
    assert.match(supportJs, /if \(supportCloseBtn\)/);

    // game.js resolveIngredientName checks pi.nameEn
    assert.match(gameJs, /pi\.nameEn && pi\.nameEn\.toLowerCase\(\) === n/);

    // game.js smart advice and substitutes localize in English
    assert.match(gameJs, /currentLang === 'en' \? bestIng : translateIngredientName\(bestIng\)/);
    assert.match(gameJs, /subEn: 'Cointreau or Orange Liqueur'/);
});

test('API serves only AI, metrics and health; removed account and payment routes are gone', async t => {
    const { server } = require('../scripts/server');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const health = await fetch(base + '/health');
    assert.equal((await health.json()).status, 'ok');
    for (const route of ['/api/claim-license', '/api/check-license', '/api/auth/google', '/api/account/backup', '/api/business', '/webhook/shopier', '/licenses']) {
        assert.equal((await fetch(base + route, { method: 'POST', body: '{}' })).status, 404, route);
    }
    assert.equal((await fetch(base + '/health', { headers: { Origin: 'https://evil.example' } })).status, 403);
    const ai = await fetch(base + '/api/ai-assistant', { method: 'POST', body: '{broken' });
    assert.deepEqual([ai.status, (await ai.json()).reason], [502, 'AI isteği tamamlanamadı.']);
});

test('IPv6 clients share one rate limit per /64 network', () => {
    const { rateLimitKey } = require('../scripts/server');
    assert.equal(rateLimitKey('2001:db8:1:2::1'), rateLimitKey('2001:0db8:0001:0002:ffff:1:2:3'));
    assert.notEqual(rateLimitKey('2001:db8:1:2::1'), rateLimitKey('2001:db8:1:3::1'));
    for (const ip of ['203.0.113.9', '::ffff:203.0.113.9', 'unknown']) assert.equal(rateLimitKey(ip), ip);
});
