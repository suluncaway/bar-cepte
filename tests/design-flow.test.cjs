const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const js = fs.readFileSync('game.js', 'utf8');
const between = (from, to) => js.slice(js.indexOf(from), js.indexOf(to, js.indexOf(from)));

test('Kitchen items live in Malzemelerim, not in a separate tab', () => {
    assert.doesNotMatch(html, /tab-mutfak/);
    assert.doesNotMatch(js, /tab-mutfak|page === 'mutfak'|currentTab (?:=|!)== 'mutfak'/);
    assert.match(html, /data-action="alcohol-subcat"\s+data-value="mutfak"/);
});

test('Every field of the add-recipe form has its own label', () => {
    const panel = html.slice(html.indexOf('id="custom-recipe-panel"'), html.indexOf('id="my-recipes-panel"'));
    const fields = [...panel.matchAll(/<(?:input|select|textarea)[^>]*\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(fields.length, 7);
    for (const id of fields) assert.ok(panel.includes(`<label for="${id}"`), `${id} has a label`);
});

test('Hero button follows the bar and the tray toggle reports its state', () => {
    const run = new Function('selectedIngredients', 'currentLang', 'I18N', 'document',
        between('function updateHeroAction', '// Phones show the bar') + between('function updateTrayToggle', 'function renderIngredients') +
        'updateHeroAction(); updateTrayToggle();');
    const I18N = { tr: { heroBuildBar: 'Barımı oluştur', heroAddIngredients: 'Malzeme ekle' } };
    const render = (items, open) => {
        const els = { 'hero-build-bar': {}, 'btn-tray-toggle': { setAttribute(k, v) { this[k] = v; } },
            'selected-ingredients-tray': { classList: { contains: () => open } } };
        run(items, 'tr', I18N, { getElementById: id => els[id] });
        return [els['hero-build-bar'].textContent, els['btn-tray-toggle'].textContent, els['btn-tray-toggle']['aria-expanded']];
    };
    assert.deepEqual(render([], false), ['Barımı oluştur', 'Tümünü gör', 'false']);
    assert.deepEqual(render(['Gin'], true), ['Malzeme ekle', 'Daralt', 'true']);
});

test('Branded spirits are not listed as kitchen items', () => {
    const classify = new Function(between('function wordPattern', 'const ALC_GROUPS') + 'return isAlcoholicIngredientName;')();
    for (const name of ['Absolut Citron', 'Amaro Montenegro', 'Jack Daniels', 'Creme de Cacao', 'St. Germain', 'Cointreau', 'Lillet Blanc'])
        assert.equal(classify(name), true, name);
    for (const name of ['Ginger Beer', 'Mint syrup', 'Cream of coconut', 'Peach nectar', 'Angostura bitters', 'Lemon'])
        assert.equal(classify(name), false, name);
});
