'use strict';

// New terms call invulnerable Untargetable; Classic terms keeps invulnerable. Display only: the engine still reads
// the text as written.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
require('../.shinobi-arena/effect-tips.js');
const roster = globalThis.shinobiRoster.roster;
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function terms(saved) {
  const store = new Map(saved ? [['shinobi-terms', saved]] : []);
  globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
  delete require.cache[require.resolve('../scripts/shinobi-terms.js')];
  return require('../scripts/shinobi-terms.js');
}
const fighter = id => roster.find(entry => entry.id === id);
const skillOf = (id, name) => fighter(id).skills.find(skill => skill.name === name);
const OLD = /invulnerab|ivnulnerab|invulnerbale/i;

test.after(() => { delete globalThis.localStorage; });

test('new terms say Untargetable wherever skill text and effect notes said invulnerable', () => {
  const api = terms();
  let renamed = 0;
  for (const entry of roster) for (const skill of entry.skills) {
    const shown = api.skill(skill, entry);
    assert.doesNotMatch(shown.description + ' ' + shown.classes, OLD, `${entry.id} ${skill.name}`);
    if (OLD.test(skill.description || '') && /Untargetable/.test(shown.description)) renamed++;
  }
  assert.ok(renamed > 100, `${renamed} skills renamed`);
  for (const kit of Object.values(globalThis.shinobiEffectTips)) for (const sides of Object.values(kit))
    for (const lines of Object.values(sides)) for (const line of lines) assert.doesNotMatch(api.text(line), OLD, line);
  assert.equal(api.text('Invulnerable.'), 'Untargetable.');
  assert.equal(api.text('Invulnerable to non-mental skills.'), 'Untargetable to non-mental skills.');
  assert.match(api.description(skillOf('/chars/uzumaki-naruto', 'Sexy Technique'), fighter('/chars/uzumaki-naruto')),
    /^This skill makes Uzumaki Naruto Untargetable for 1 turn\./);
  assert.match(api.description(skillOf('/chars/uchiha-obito-(s)', 'Wood Style Absorb'), fighter('/chars/uchiha-obito-(s)')),
    /If that enemy is Untargetable, Obito also steals 1 random chakra\.$/);
  assert.match(api.description(skillOf('/chars/shinobi-alliance-sakura-(s)', 'Strength of a Hundred Seal')), /other than her Untargetable skill/);
  assert.match(api.description(skillOf('/chars/5th-gate-rock-lee', 'Bandage Wrap Catch')), /Refreshes the Untargetable effect on Lee/);
  // Exposed and Bypassing are unchanged.
  assert.equal(api.text('Can\'t reduce damage or become invulnerable.'), 'Exposed.');
  assert.equal(api.text('Sticky Earth Drop costs 1 less random chakra and ignores invulnerability.'), 'Sticky Earth Drop costs 1 less random chakra and is Bypassing.');
  assert.equal(api.classes(skillOf('/chars/uchiha-obito-(s)', 'Wood Style Absorb'), fighter('/chars/uchiha-obito-(s)')), 'Physical, Melee, Instant, Bypassing.');
});

test('Classic terms still say invulnerable', () => {
  const api = terms('classic');
  const naruto = skillOf('/chars/uzumaki-naruto', 'Sexy Technique');
  assert.equal(api.description(naruto, fighter('/chars/uzumaki-naruto')), naruto.description);
  assert.match(naruto.description, /invulnerable/);
  assert.equal(api.text('Invulnerable.'), 'Invulnerable.');
});

test('the Glossary says Untargetable in new terms and Invulnerable in Classic terms', () => {
  const shown = mode => {
    const window = { ShinobiTerms: terms(mode) };
    vm.runInNewContext(read('.shinobi-arena/glossary.js'), { window, document: { addEventListener() {} } });
    return window;
  };
  const glossary = shown().ShinobiGlossary;
  assert.ok(glossary.TERMS.some(([term]) => term === 'Invulnerable'), 'classic list');
  const site = read('.shinobi-arena/glossary.js');
  assert.match(site, /'Invulnerable': \['Untargetable', 'An Untargetable character can\\'t be targeted by new enemy skills/);
  assert.match(site, /\['Bypassing', 'A class\. The skill still reaches Untargetable characters\./);
  assert.match(site, /\['Exposed', 'An Exposed character can\\'t reduce damage or become Untargetable\./);
  assert.match(site, /Classic terms \(destructible defense, damage reduction, invulnerable and the old classes\)/);
});

test('the pages load the new terms and Glossary, and a news post tells players', () => {
  for (const page of fs.readdirSync(root).filter(file => /^shinobi-.*\.html$/.test(file))) {
    const html = read(page);
    if (html.includes('shinobi-terms.js')) assert.match(html, /shinobi-terms\.js\?v=untargetable-1/, page);
  }
  assert.match(read('.shinobi-arena/index.html'), /shinobi-terms\.js\?v=untargetable-1[\s\S]*glossary\.js\?v=untargetable-\d+/);
  const news = read('shinobi-untargetable-terms-news.cjs');
  assert.match(news, /const id = '6a211c110000000000000080'/);
  assert.match(news, /Invulnerable is now Untargetable/);
  assert.match(news, /Classic terms still says invulnerable/);
  assert.match(news, /Nothing about how any skill works has changed/);
  const server = read('server.js');
  const at = server.indexOf("require('./shinobi-untargetable-terms-news.cjs')");
  assert.ok(at > server.indexOf("require('./shinobi-skills-two-per-row-news.cjs')"));
  // No other news post uses this id.
  for (const file of fs.readdirSync(root).filter(f => /-news\.cjs$/.test(f) && f !== 'shinobi-untargetable-terms-news.cjs'))
    assert.ok(!read(file).includes('6a211c110000000000000080'), file);
});
