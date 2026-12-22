const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const js = fs.readFileSync('game.js', 'utf8');
const source = js.slice(js.indexOf("let shownPage = 'home'"), js.indexOf('function switchTab('));

function app({ dialog = null } = {}) {
    const calls = [], handlers = {};
    const context = vm.createContext({
        Event: class { constructor(type) { this.type = type; } },
        location: { pathname: '/', search: '' },
        history: { replaceState: s => calls.push(['replace', s.page]), pushState: (s, _, url) => calls.push(['push', s.page, url]), forward: () => calls.push(['forward']) },
        window: { scrollY: 120, scrollTo: o => calls.push(['scroll', o.top]), addEventListener: (type, fn) => { handlers[type] = fn; } },
        document: { getElementById: () => null, querySelector: q => q === 'dialog[open]' ? dialog : null }
    });
    vm.runInContext(`${source}; function switchTab(page) { rememberPage(page); }`, context);
    calls.length = 0;
    return { context, calls, back: state => handlers.popstate({ state }) };
}

test('each visited page becomes one history entry', () => {
    const { context, calls } = app();
    vm.runInContext("switchTab('alkol'); switchTab('alkol');", context);
    assert.deepEqual(calls, [['replace', 'home'], ['push', 'alkol', '/']]);
});

test('back returns to the previous page and its scroll position', () => {
    const { context, calls, back } = app();
    vm.runInContext("switchTab('alkol')", context);
    calls.length = 0;
    back({ page: 'home', y: 120 });
    assert.deepEqual(calls, [['scroll', 120]]);
    assert.equal(vm.runInContext('shownPage', context), 'home');
});

test('back closes an open layer and stays on the page', () => {
    let closed = 0;
    const { context, calls, back } = app({ dialog: { dispatchEvent: () => true, close: () => { closed++; } } });
    vm.runInContext("switchTab('bar')", context);
    calls.length = 0;
    back({ page: 'home', y: 0 });
    assert.equal(closed, 1);
    assert.deepEqual(calls, [['forward']]);
    assert.equal(vm.runInContext('shownPage', context), 'bar');
});
