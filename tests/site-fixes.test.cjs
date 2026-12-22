const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const gameJs = read('game.js');
function fnSource(name) {
    const start = gameJs.indexOf(`function ${name}(`);
    assert.ok(start >= 0, name);
    return gameJs.slice(start, gameJs.indexOf('\n}\n', start) + 2);
}

test('leaving Favourites turns the favourites-only filter off on every other page', () => {
    const element = { classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {} };
    const context = vm.createContext({
        onlyFavoritesFilter: false, currentTab: 'alkol', runs: [],
        document: { getElementById: () => element }, window: { scrollTo() {} },
        rememberPage() {}, track() {}, updateFavoritesFilterUI() {}, renderDashboard() {}, renderMyRecipes() {}, renderShoppingList() {}, renderIngredients() {}, refreshHomeDaily() {}
    });
    vm.runInContext('function filterCocktails() { runs.push(onlyFavoritesFilter); }\n' + fnSource('switchTab'), context);
    for (const page of ['bar', 'home', 'shop', 'ai', 'alkol', 'ingredients']) {
        vm.runInContext(`switchTab('favorites'); runs = [];`, context);
        assert.equal(context.onlyFavoritesFilter, true);
        vm.runInContext(`switchTab('${page}')`, context);
        assert.equal(context.onlyFavoritesFilter, false, page);
        assert.ok(context.runs.length && context.runs.every(value => value === false), `${page}: lists are filtered again`);
    }
});

test('empty favourites says so instead of blaming filters', () => {
    const context = vm.createContext({ currentLang: 'tr' });
    vm.runInContext(fnSource('emptyFavoritesHtml'), context);
    assert.match(vm.runInContext('emptyFavoritesHtml(0)', context), /Henüz favorin yok.*show-all-recipes/);
    assert.match(vm.runInContext('emptyFavoritesHtml(2)', context), /hazır olan henüz yok/);
    assert.match(read('dynamic-ui.js'), /case 'show-all-recipes'/);
});

test('page language follows the chosen language', () => {
    assert.match(gameJs, /document\.documentElement\.lang = currentLang/);
});

test('project scripts use crypto, not Math.random', () => {
    for (const file of fs.readdirSync(path.join(__dirname, '..')).filter(name => name.endsWith('.js'))) {
        assert.ok(!read(file).includes('Math.random'), file);
    }
});

test('AI chat never sends a history entry the server would reject', async () => {
    const { validateInput } = require('../scripts/ai-assistant.js');
    const node = () => ({ className: '', append() {}, appendChild() {}, remove() {}, replaceChildren() {}, focus() {} });
    const sent = [];
    const context = vm.createContext({
        window: { currentLang: 'tr' },
        document: { readyState: 'loading', addEventListener() {}, createElement: node, getElementById: id => id === 'ai-assistant-panel' ? null : node() },
        fetch: async (url, options) => {
            sent.push(JSON.parse(options.body));
            return { ok: true, json: async () => ({ success: true, message: 'x'.repeat(5000), recipes: [] }) };
        }
    });
    vm.runInContext(read('ai-assistant-ui.js'), context);
    await context.window.BarAI.sendMessage('merhaba');
    await context.window.BarAI.sendMessage('tekrar');
    assert.equal(sent[1].history.length, 2);
    if (validateInput) assert.doesNotThrow(() => validateInput(sent[1]));
    assert.ok(sent[1].history.every(item => item.content.length <= 1500));
});

test('every privacy section has an English version', () => {
    const js = read('privacy.js');
    for (const [, key] of read('privacy.html').matchAll(/data-i18n="(\w+)"/g)) assert.match(js, new RegExp(`\\n {8}${key}: "`), key);
});
