'use strict';

// Shinobi Arena can use the Classic layout (like Comic and Pokémon Arena): the choice is read before the
// stylesheets, Naruto-Arena stays the default, and every new file is served.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const arena = path.resolve(__dirname, '../.shinobi-arena');
const files = ['ui-layout.js', 'ui-layout-settings.js', 'classic-select.js', 'classic-select.css', 'classic-battle.css', 'arena-select.js'];

function layoutFor(stored = {}, search = '', pathname = '/shinobi/index.html') {
    const classes = new Set();
    const storage = { ...stored };
    const context = {
        localStorage: { getItem: key => storage[key] ?? null, setItem: (key, value) => { storage[key] = value; } },
        URLSearchParams,
        window: { location: { search, pathname } },
        document: {
            documentElement: { classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), add: (...names) => names.forEach(name => classes.add(name)) } },
            head: { appendChild() {} },
            createElement: () => ({ setAttribute() {} }),
        },
    };
    vm.runInNewContext(fs.readFileSync(path.join(arena, 'ui-layout.js'), 'utf8'), context);
    return { layout: context.window.ShinobiUiLayout, classes, storage };
}

test('Arena (character select) and Classic (battle) are the defaults; other layouts are saved choices, and ?layout= wins', () => {
    const plain = layoutFor();
    assert.equal(plain.layout.select, 'match');
    assert.equal(plain.layout.ingame, 'arena');
    assert.ok(plain.classes.has('sh-arena-select'));
    assert.ok(plain.classes.has('selection-mockup'));

    const classic = layoutFor({ 'shinobiUiLayout.selection': 'arena' });
    assert.equal(classic.layout.select, 'arena');
    assert.ok(classic.classes.has('sh-classic-select'));
    assert.equal(classic.classes.has('sh-arena-select'), false);
    assert.equal(layoutFor({ 'shinobiUiLayout.selection': 'scroll' }, '?layout=match').layout.select, 'match');

    const saved = layoutFor({ 'shinobiUiLayout.selection': 'scroll', 'shinobiUiLayout.ingame': 'scroll' });
    assert.equal(saved.layout.select, 'scroll');
    assert.equal(saved.layout.ingame, 'scroll');
    assert.equal(saved.classes.has('sh-classic-select'), false);

    assert.equal(layoutFor({ 'shinobiUiLayout.ingame': 'scroll' }, '?layout=classic').layout.ingame, 'arena');
    assert.equal(layoutFor({ 'shinobiUiLayout.ingame': 'arena' }, '?layout=naruto-arena').layout.ingame, 'scroll');
    const { layout, storage } = layoutFor();
    layout.set('ingame', 'scroll');
    layout.set('ingame', 'nonsense');
    assert.equal(storage['shinobiUiLayout.ingame'], 'scroll');
});

test('the page loads the layout choice before the stage script, and the router serves the new files', () => {
    const page = fs.readFileSync(path.join(arena, 'index.html'), 'utf8');
    assert.ok(page.indexOf('ui-layout.js') < page.indexOf('scroll-stage.js'));
    for (const file of files) {
        assert.ok(fs.existsSync(path.join(arena, file)), file);
        if (file !== 'classic-battle.css') assert.match(page, new RegExp(file.replace('.', '\\.')));
    }
    const router = fs.readFileSync(path.resolve(__dirname, '../shinobi-router.cjs'), 'utf8');
    for (const file of files) assert.match(router, new RegExp(`'${file.replace('.', '\\.')}'`));
});

test('the Arena select uses the shared Comic / Pokémon screen with the three game tabs', () => {
    const script = fs.readFileSync(path.join(arena, 'arena-select.js'), 'utf8');
    for (const game of ['comic', 'pokemon', 'shinobi']) assert.match(script, new RegExp(`data-as-game="${game}"`));
    const comic = fs.readFileSync(path.resolve(__dirname, '../scripts/arena-select-ui.js'), 'utf8');
    for (const game of ['comic', 'pokemon', 'shinobi']) assert.match(comic, new RegExp(`data-as-game="${game}"`));
    const css = fs.readFileSync(path.resolve(__dirname, '../styles/arena-select.css'), 'utf8');
    assert.match(css, /'tabs\s+tabs'/);
    // Both screens are drawn at the same design size.
    assert.match(script, /LAND = \{ w: 1002, h: 970 \}/);
    assert.match(comic, /LAND = \{ w: 1002, h: 970 \}/);
    const router = fs.readFileSync(path.resolve(__dirname, '../shinobi-router.cjs'), 'utf8');
    assert.match(router, /'arena-select-shinobi\.css'/);
});
