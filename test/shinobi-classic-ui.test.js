'use strict';

// Shinobi Arena can use the Classic layout (like Comic and Pokémon Arena): the choice is read before the
// stylesheets, Naruto-Arena stays the default, and every new file is served.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const arena = path.resolve(__dirname, '../.shinobi-arena');
const files = ['ui-layout.js', 'ui-layout-settings.js', 'classic-select.js', 'classic-select.css', 'classic-battle.css'];

function layoutFor(stored = {}, search = '', pathname = '/shinobi/index.html') {
    const classes = new Set();
    const storage = { ...stored };
    const context = {
        localStorage: { getItem: key => storage[key] ?? null, setItem: (key, value) => { storage[key] = value; } },
        URLSearchParams,
        window: { location: { search, pathname } },
        document: {
            documentElement: { classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), add: name => classes.add(name) } },
            head: { appendChild() {} },
            createElement: () => ({ setAttribute() {} }),
        },
    };
    vm.runInNewContext(fs.readFileSync(path.join(arena, 'ui-layout.js'), 'utf8'), context);
    return { layout: context.window.ShinobiUiLayout, classes, storage };
}

test('Classic is the default; Naruto-Arena is a saved choice per screen, and ?layout= wins', () => {
    const plain = layoutFor();
    assert.equal(plain.layout.select, 'arena');
    assert.equal(plain.layout.ingame, 'arena');
    assert.ok(plain.classes.has('sh-classic-select'));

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
