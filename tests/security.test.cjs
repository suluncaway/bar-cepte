const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const security = require('../security.js');
const valid = {
    idDrink: 'custom_123', strDrink: 'Test', strInstructions: 'Karıştır',
    customIngredients: ['Gin'], strDrinkThumb: '', strAlcoholic: 'Alcoholic'
};
test('normal backup retains valid recipe and Turkish strings', () => {
    const result = security.backup({ customs: [valid], shopping: ['Şeker'], favorites: ['123'], selected: ['Gin'] });
    assert.equal(result.customs[0].strDrink, 'Test');
    assert.equal(result.shopping[0], 'Şeker');
});
test('malformed and oversized backup fields are rejected', () => {
    for (const payload of [null, [], {shopping: [{}]}, {customs: [{}]}, {selected: ['a'.repeat(201)]}]) {
        assert.throws(() => security.backup(payload));
    }
    assert.throws(() => security.backup({customs: Array(301).fill(valid)}));
});
test('injected recipe IDs and duplicate IDs are rejected', () => {
    assert.throws(() => security.recipe({...valid, idDrink: "custom_');alert(1);//"}));
    assert.throws(() => security.recipes([valid, valid]));
});
test('unknown computed HTML/class fields never survive import', () => {
    const result = security.recipe({...valid, computedABV: {badgeCls: '"><img onerror=alert(1)>'}});
    assert.equal(result.computedABV, undefined);
});
test('image protocols and origins are allowlisted', () => {
    for (const url of ['javascript:alert(1)', 'data:image/svg+xml,<svg/>', 'http://tracker.invalid/x',
        'https://www.thecocktaildb.com.evil.invalid/images/a', 'https://attacker.invalid/x']) {
        assert.equal(security.safeImage(url), '');
    }
    assert.ok(security.safeImage('data:image/png;base64,aGVsbG8='));
    assert.ok(security.safeImage('https://www.thecocktaildb.com/images/media/drink/a.jpg'));
});
test('release links cannot leave the expected repository', () => {
    assert.equal(security.releaseURL('javascript:alert(1)'), 'https://github.com/suluncaway/bar-cepte/releases/latest');
    assert.equal(security.releaseURL('https://github.com/attacker/repo/releases/a'), 'https://github.com/suluncaway/bar-cepte/releases/latest');
});
test('malformed or inaccessible local storage does not crash startup', () => {
    global.localStorage = {getItem: () => '{'};
    assert.deepEqual(security.readStored('test', security.stringList), []);
    global.localStorage = {getItem: () => {throw new Error('blocked');}};
    assert.deepEqual(security.readStored('test', security.stringList), []);
});
test('UI contains no executable inline handlers, scripts or CDN runtime', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    const js = fs.readFileSync('game.js', 'utf8');
    assert.doesNotMatch(html, /\son(?:click|input|error)\s*=/);
    assert.doesNotMatch(html, /<script\s*>/);
    assert.doesNotMatch(js, /\son(?:click|error)\s*=/);
    assert.doesNotMatch(html, /cdn\.tailwindcss\.com/);
    assert.match(html, /script-src-attr 'none'/);
    assert.match(html, /object-src 'none'/);
});
test('support buttons open the owner-confirmed profile with opener isolation', () => {
    const vm = require('node:vm');
    const handlers = [];
    const opened = [];
    const button = { addEventListener: (type, handler) => handlers.push(handler) };
    const sandbox = {
        URL,
        document: {
            querySelectorAll: selector => selector === '[data-support-button]' ? [button, button] : [],
            getElementById: () => ({addEventListener: () => {}})
        },
        window: {open: (...args) => opened.push(args)}
    };
    vm.runInNewContext(fs.readFileSync('support.js', 'utf8'), sandbox);
    handlers.forEach(handler => handler());
    assert.equal(opened.length, 2);
    for (const args of opened) {
        assert.deepEqual(args, ['https://buymeacoffee.com/suluncau', '_blank', 'noopener,noreferrer']);
    }
});
test('original user-supplied coffee widget is preserved with a narrow CSP exception', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    // The user's snippet, unchanged except for `defer` so it doesn't block first paint.
    const snippet = '<script type="text/javascript" src="https://cdnjs.buymeacoffee.com/1.0.0/button.prod.min.js" data-name="bmc-button" data-slug="suluncau" data-color="#FFDD00" data-emoji=""  data-font="Bree" data-text="Buy me a coffee" data-outline-color="#000000" data-font-color="#000000" data-coffee-color="#ffffff" ';
    assert.ok(html.includes(snippet + '></script>') || html.includes(snippet + ' defer></script>'));
    assert.equal(html.split(snippet).length - 1, 1);
    assert.match(html, /script-src 'self' https:\/\/cdnjs\.buymeacoffee\.com\/1\.0\.0\/button\.prod\.min\.js/);
    assert.doesNotMatch(html, /coffee-support-link|coffee-support-cup/);
    assert.match(html, /script-src-attr 'none'/);
});
test('Google AdSense integration and CSP exceptions are configured correctly', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    assert.match(html, /https:\/\/pagead2\.googlesyndication\.com/);
    assert.match(html, /frame-src [^;]*https:\/\/googleads\.g\.doubleclick\.net/);
    assert.match(html, /frame-src [^;]*https:\/\/pagead2\.googlesyndication\.com/);
    assert.ok(fs.existsSync('ads.txt'));
    assert.ok(fs.existsSync('ads.js'));
});
test('editorial layout keeps all original UI bindings', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    for (let i = 0; i < 46; i++) {
        if (i === 18) continue; // Mutfak tab: merged into Malzemelerim as a filter
        assert.equal(html.split(`data-ui="ui-${i}"`).length - 1, 1, `ui-${i} must exist once`);
    }
    assert.match(html, /src="editorial-ui\.js(?:\?v=\d+)?"/);
    assert.match(html, /id="editorial-picks-grid"/);
});
test('alcohol subcategory filter chips and grouping are present in index.html and game.js', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    const js = fs.readFileSync('game.js', 'utf8');
    assert.match(html, /id="alcohol-subcategories"/);
    assert.match(html, /data-action="alcohol-subcat"/);
    assert.match(js, /function getAlcoholGroup/);
    assert.match(js, /function setAlcoholSubCategory/);
});

test('no account, membership, payment or business panel remains in the shipped app', () => {
    const shipped = require('../web-assets.json').filter(name => /\.(?:html|js|css)$/.test(name));
    for (const name of shipped) {
        const source = fs.readFileSync(name, 'utf8');
        assert.doesNotMatch(source, /shopier|BarReserve|BarAuth|accounts\.google\.com|\/api\/(?:account|auth|business|claim-license|check-license)|business\.html/i, name);
    }
    assert.match(fs.readFileSync('index.html', 'utf8'), /connect-src [^;]*https:\/\/bar-cepte-webhook\.onrender\.com/);
});
