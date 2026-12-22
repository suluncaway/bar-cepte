const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const assets = require('../web-assets.json');

test('all local HTML entrypoint resources are bundled on desktop and Android', () => {
    for (const entry of ['index.html', 'privacy.html', 'landing.html']) {
        const html = fs.readFileSync(entry, 'utf8');
        for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
            const resource = match[1];
            if (/^[a-z]+:/i.test(resource) || resource.startsWith('//')) continue;
            const name = resource.replace(/^\.\//, '').split(/[?#]/)[0];
            assert.ok(assets.includes(name), `${entry}: ${name} missing from shared bundle`);
        }
    }
    const gradle = fs.readFileSync('android/app/build.gradle', 'utf8');
    assert.match(gradle, /web-assets\.json/);
    assert.match(gradle, /dependsOn\('syncWebAssets'\)/);
});
