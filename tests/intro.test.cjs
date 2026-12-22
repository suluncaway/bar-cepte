const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function visit({ tab = {}, hash = '', search = '', hostname = 'barcepte.com.tr', ua = 'Mozilla/5.0', referrer = '', standalone = false, blocked = false } = {}) {
    const store = new Map(Object.entries(tab));
    let target = null;
    const context = {
        location: { hash, search, hostname, origin: 'https://' + hostname, replace: url => { target = url; } },
        document: { referrer },
        navigator: { userAgent: ua },
        matchMedia: () => ({ matches: standalone }),
        sessionStorage: {
            getItem: k => store.get(k) ?? null,
            setItem(k, v) { if (blocked) throw new Error('blocked'); store.set(k, v); }
        }
    };
    context.window = context;
    vm.runInNewContext(read('intro.js'), context);
    return { target, tab: Object.fromEntries(store) };
}

test('every new visit opens the intro page; reloading the app in the same tab does not', () => {
    const first = visit();
    assert.equal(first.target, 'landing.html');
    assert.equal(visit({ tab: first.tab }).target, null);
    assert.equal(visit().target, 'landing.html');
    assert.equal(visit({ referrer: 'https://www.google.com/' }).target, 'landing.html');
});

test('coming from another page of the site opens the app, also after a reload', () => {
    const app = visit({ referrer: 'https://barcepte.com.tr/tarif/negroni.html' });
    assert.equal(app.target, null);
    assert.equal(visit({ tab: app.tab }).target, null);
    assert.equal(visit({ referrer: 'https://barcepte.com.tr.evil.example/' }).target, 'landing.html');
});

test('shared links, installed apps, crawlers and blocked storage open the app directly', () => {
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
