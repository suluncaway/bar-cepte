const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function visit({ saved = {}, hash = '', search = '', hostname = 'barcepte.com.tr', ua = 'Mozilla/5.0', standalone = false, blocked = false } = {}) {
    const store = new Map(Object.entries(saved));
    let target = null;
    const context = {
        location: { hash, search, hostname, replace: url => { target = url; } },
        navigator: { userAgent: ua },
        matchMedia: () => ({ matches: standalone }),
        localStorage: {
            get length() { return store.size; },
            key: i => [...store.keys()][i],
            setItem(k, v) { if (blocked) throw new Error('blocked'); store.set(k, v); }
        }
    };
    context.window = context;
    vm.runInNewContext(read('intro.js'), context);
    return { target, store };
}

test('a new visitor sees the intro page once, then the app', () => {
    const first = visit();
    assert.equal(first.target, 'landing.html');
    assert.equal(visit({ saved: Object.fromEntries(first.store) }).target, null);
});

test('third-party storage keys do not hide the intro', () => {
    assert.equal(visit({ saved: { google_adsense_settings: '1' } }).target, 'landing.html');
});

test('existing users, shared links, installed apps and crawlers open the app directly', () => {
    for (const key of ['selectedIngredients', 'favoriteCocktails', 'customRecipes', 'bar_cepte_lang', 'barcepte_theme', 'personalPreferences']) {
        assert.equal(visit({ saved: { [key]: 'x' } }).target, null, key);
    }
    for (const options of [{ hash: '#tarif=11003' }, { search: '?x=1' }, { hostname: 'appassets.androidplatform.net' },
        { ua: 'Mozilla/5.0 Electron/38.0' }, { ua: 'Googlebot/2.1' }, { standalone: true }, { blocked: true }]) {
        assert.equal(visit(options).target, null, JSON.stringify(options));
    }
});

test('intro.js runs before styles and the intro page leads back to the app', () => {
    const index = read('index.html');
    assert.ok(index.indexOf('src="intro.js"') > 0 && index.indexOf('src="intro.js"') < index.indexOf('rel="stylesheet"'));
    assert.match(read('landing.html'), /<a class="btn" href="index\.html">/);
});

test('landing page claims and recipe links match the recipe data', () => {
    const html = read('landing.html');
    const drinks = JSON.parse(read('cocktails.json'));
    const free = drinks.filter(d => d.strAlcoholic === 'Non alcoholic').length;
    assert.match(html, new RegExp(`<p class="big">${free}</p><div><h3>Alkolsüz tarif`));
    assert.ok(drinks.length > 440);
    const slugs = [...html.matchAll(/^ '([a-z-]+)':\['/gm)].map(m => m[1]);
    assert.equal(slugs.length, 21);
    for (const slug of slugs) assert.ok(fs.existsSync(path.join(__dirname, '..', 'tarif', slug + '.html')), slug);
});
