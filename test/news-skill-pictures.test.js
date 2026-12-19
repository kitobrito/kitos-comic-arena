const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const rule = (css, selector) => {
    const start = css.indexOf(`${selector} {`);
    assert.notEqual(start, -1, `${selector} rule is missing`);
    return css.slice(start, css.indexOf('}', start));
};

test('Comic home news shows skill pictures at 75x75 beside the text', () => {
    const html = read('index.html');
    const art = rule(html, '    .news-change-art');
    assert.match(art, /width: 75px;/);
    assert.match(art, /height: 75px;/);
    assert.doesNotMatch(art, /width: 100%/);
    const item = rule(html, '    .news-change-item');
    assert.match(item, /grid-template-columns: auto minmax\(0, 1fr\);/);
    assert.doesNotMatch(html, /minmax\(120px, 176px\)/);
    assert.match(html, /container: news-changes \/ inline-size;/);
    assert.match(html, /@container news-changes \(max-width: 520px\)/);
    assert.match(html, /\.news-change-group-list \{\s*display: contents;/);
});

test('Pokemon home news shows skill pictures at 75x75', () => {
    const css = read('styles/pokemon-portal.css');
    const art = rule(css, '#news-feed-content .news-change-art');
    assert.match(art, /width: 75px;/);
    assert.match(art, /height: 75px;/);
    assert.match(read('pokemon-home.html'), /pokemon-portal\.css\?v=ground-up-v8&news-skill-art-75/);
});

test('the fix has a news post on Comic and Pokemon Arena', () => {
    const { comicPost, pokemonPost } = require('../sync_news_skill_pictures_news');
    assert.equal(comicPost.arena, 'comic');
    assert.equal(pokemonPost.arena, 'pokemon');
    assert.match(comicPost.paragraphs[0], /75x75/);
    assert.match(read('server.js'), /await syncNewsSkillPicturesNews\(db\);/);
});
