'use strict';

// New skill terms (Shield, Armor, Exposed) and classes (Bypassing, Uncounterable, Unreflectable, Unignorable,
// Soulbound), with Classic terms to show the old wording. Display only: the engine reads the text as written.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const roster = globalThis.shinobiRoster.roster;
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// A fresh copy of the module with its own saved choice.
function terms(saved) {
  const store = new Map(saved ? [['shinobi-terms', saved]] : []);
  globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
  delete require.cache[require.resolve('../scripts/shinobi-terms.js')];
  const api = require('../scripts/shinobi-terms.js');
  return { api, store };
}
const fighter = id => roster.find(entry => entry.id === id);
const skillOf = (id, name) => fighter(id).skills.find(skill => skill.name === name);

test.after(() => { delete globalThis.localStorage; });

test('new terms are the default; Classic terms shows every skill exactly as written', () => {
  const { api, store } = terms();
  assert.equal(api.mode(), 'new');
  const neji = skillOf('/chars/hyuuga-neji', '8-Trigrams Circle');
  assert.notEqual(api.skill(neji, fighter('/chars/hyuuga-neji')).description, neji.description);
  api.set('classic');
  assert.equal(store.get('shinobi-terms'), 'classic');
  for (const entry of roster) for (const skill of entry.skills) {
    assert.deepEqual(api.skill(skill, entry), { description: skill.description || '', classes: skill.classes || '' });
  }
  assert.equal(api.text('Gains 5 points of destructible defense every turn.'), 'Gains 5 points of destructible defense every turn.');
  api.set('new');
  assert.equal(api.text('Gains 5 points of destructible defense every turn.'), 'Gains 5 Shield every turn.');
});

test('skills that ignore invulnerability, or cannot be countered, reflected or ignored, say so in their classes', () => {
  const { api } = terms();
  const check = (id, name, classes, description) => {
    const shown = api.skill(skillOf(id, name), fighter(id));
    assert.equal(shown.classes, classes, `${name} classes`);
    if (description) assert.equal(shown.description, description, `${name} text`);
  };
  check('/chars/hyuuga-neji', '8-Trigrams Circle', 'Chakra, Instant, Ranged, Bypassing.',
    'For 5 turns, one enemy is Exposed, 64-Palms on them is used twice, and 128-Palms on them deals both hits at once.');
  check('/chars/yondaime-hokage', 'Hiraishin Rasengan', 'Chakra, Instant, Melee, Bypassing, Uncounterable, Unreflectable.',
    'Yondaime deals 40 damage to one enemy. The following turn, this skill will cost 1 ninjutsu chakra and will deal 35 damage instead.');
  check('/chars/tsuchikage-(s)', 'Dust Implode', 'Chakra, Instant, Ranged, Uncounterable, Unignorable.');
  check('/chars/shimura-danzo-(s)', 'Stolen Kotoamatsukami', 'Mental, Instant, Ranged, Uncounterable, Unreflectable, Invisible.');
  assert.match(api.description(skillOf('/chars/shimura-danzo-(s)', 'Stolen Kotoamatsukami')), /will have no cost\.$/);
  // Only some of the time: the class stays off, and the text says Bypassing damage.
  check('/chars/maito-gai', 'Strong Whirlwind', 'Physical, Instant, Melee.',
    "Gai kicks with a strong whirlwind, dealing 35 damage to one enemy. During 'Sixth Gate Opening', this skill is improved and deals 65 Bypassing piercing damage.");
  // Text the rules can't take apart has its own wording.
  check('/chars/uzumaki-kushina', 'Life Link', 'Mental, Instant, Ranged, Bypassing, Uncounterable, Unreflectable, Unignorable.');
  assert.match(api.description(skillOf('/chars/uzumaki-kushina', 'Life Link')), /This skill cannot be removed or interact with other skills\.$/);
});

test('invisible skills are classed Invisible; a skill invisible only at first, or only its target, keeps its words', () => {
  const { api } = terms();
  const invisible = roster.flatMap(entry => entry.skills.map(skill => [entry, skill]))
    .filter(([entry, skill]) => /This skill is invisible\./.test(skill.description) && !/Action|Ongoing|Control|Channeled/.test(skill.classes));
  assert.ok(invisible.length > 20, `${invisible.length} skills say they are invisible`);
  for (const [entry, skill] of invisible) {
    const shown = api.skill(skill, entry);
    assert.match(shown.classes, /Invisible/, `${entry.name}: ${skill.name}`);
    assert.doesNotMatch(shown.description, /This skill is invisible\./, `${entry.name}: ${skill.name}`);
  }
  assert.equal(api.classes(skillOf('/chars/eight-headed-serpent-(s)', 'Eight-Headed Serpent Unleashed')), 'Chakra, Instant, Invisible.');
  assert.match(api.description(skillOf('/chars/eight-headed-serpent-(s)', 'Eight-Headed Serpent Unleashed')), /otherwise\. Can’t be removed\./);
  assert.match(api.description(skillOf('/chars/gekko-hayate', 'Eavesdrop')), /This skill is invisible the first turn\./);
  assert.doesNotMatch(api.classes(skillOf('/chars/gekko-hayate', 'Eavesdrop')), /Invisible/);
  assert.match(api.description(skillOf('/chars/omoi-(s)', 'Crescent Moon Reverse Beheading')), /The target of this skill is invisible\./);
});

test('Instant skills that end when their user dies are Soulbound; Action skills keep saying so', () => {
  const { api } = terms();
  const hinata = api.skill(skillOf('/chars/hyuuga-hinata', 'Byakugan'), fighter('/chars/hyuuga-hinata'));
  assert.equal(hinata.classes, 'Mental, Soulbound, Ranged, Uncounterable.');
  assert.equal(hinata.description, "Hinata activates her Byakugan and gains 5 Armor for 3 turns. The following 3 turns, 'Byakugan' will reveal any invisible skills used by the enemy team. While active, Hinata's skills will be improved.");
  assert.equal(api.classes(skillOf('/chars/sandaime-hokage', 'Dead Demon Consuming Seal')), 'Affliction, Soulbound, Melee, Unignorable.');
  const devastation = api.skill(skillOf('/chars/kurama', 'Kyuubi Devastation'), fighter('/chars/kurama'));
  assert.equal(devastation.classes, 'Physical, Melee, Ongoing.');
  assert.match(devastation.description, /it ends if Kurama dies\.$/);
  // "Ibiki or the target dies" is not only about its user.
  assert.match(api.description(skillOf('/chars/morino-ibiki-(s)', 'Payback')), /ends when Ibiki or the target dies/);
});

test('no skill in the new terms still writes the old words or the moved classes', () => {
  const { api } = terms();
  const old = [/destructible defen[cs]e/i, /damage redu(c)?tion/i, /reduce damage (or|and) becom/i, /invulnerable or reduc/i,
    /ignor\w* invulnerability/i, /(cannot|can't) be (countered|reflected)/i, /This skill(?: it)?\s*[.;]/, /,,|\s{2,}(?=\S)/];
  let changed = 0;
  for (const entry of roster) for (const skill of entry.skills) {
    const shown = api.skill(skill, entry);
    assert.ok(shown.description.trim(), `${entry.name}: ${skill.name} keeps its text`);
    if (shown.description !== skill.description || shown.classes !== skill.classes) changed++;
    for (const re of old) {
      if (re.source.startsWith('damage') && /The damage reduction stacks/.test(skill.description)) continue;
      if (re.source.startsWith(',,') && re.test(skill.description)) continue;
      assert.ok(!re.test(shown.description), `${entry.name}: ${skill.name} still says ${re}: ${shown.description}`);
    }
  }
  assert.ok(changed > 300, `${changed} skills are worded differently`);
});

test('the terms change no gameplay: the engine never reads them and battles play out the same either way', () => {
  for (const file of ['combat.js', 'combat-kits.js', 'match-protocol.js', 'roles.js']) {
    assert.ok(!read(`.shinobi-arena/${file}`).includes('ShinobiTerms'), `${file} doesn't use the terms`);
  }
  const before = JSON.stringify(roster.map(entry => entry.skills.map(skill => [skill.description, skill.classes])));
  const play = mode => {
    terms(mode).api.skill(skillOf('/chars/hyuuga-neji', '8-Trigrams Circle'), fighter('/chars/hyuuga-neji'));
    const game = engine.create([['/chars/hyuuga-neji', '/chars/hyuuga-hinata', '/chars/namikaze-minato'],
      ['/chars/uzumaki-kushina', '/chars/yondaime-hokage', '/chars/sandaime-hokage']], (() => { let n = 7; return () => (n = (n * 9301 + 49297) % 233280) / 233280; })());
    game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 30])));
    for (let turn = 0; turn < 12 && game.winner === null; turn++) {
      const side = engine.active(game);
      for (const unit of game.teams[side]) {
        for (let index = 0; index < 4; index++) {
          const targets = engine.options(game, unit, index);
          if (targets.length && engine.cast(game, unit, index, targets[0])) break;
        }
      }
      engine.end(game);
    }
    return JSON.stringify({ log: game.log, hp: game.teams.map(team => team.map(unit => unit.hp)) });
  };
  assert.equal(play('new'), play('classic'));
  assert.equal(JSON.stringify(roster.map(entry => entry.skills.map(skill => [skill.description, skill.classes]))), before, 'skill data untouched');
});

test('effect notes, the Glossary and the Manual follow the setting', () => {
  const { api } = terms();
  assert.equal(api.text("Can't reduce damage or become invulnerable."), 'Exposed.');
  assert.equal(api.text("After 'Cursed Seal Awakening': can't reduce damage or become invulnerable."), "After 'Cursed Seal Awakening': Exposed.");
  assert.equal(api.text('15 damage reduction (10 unpierceable instead).'), '15 Armor (10 unpierceable instead).');
  assert.equal(api.text("'Strong Whirlwind' deals 65 piercing damage and ignores invulnerability."), "'Strong Whirlwind' deals 65 piercing damage and is Bypassing.");
  assert.equal(api.text('The damage reduction stacks.'), 'The damage reduction stacks.', 'lowering enemy damage is not Armor');
  const glossary = read('.shinobi-arena/glossary.js');
  for (const term of ['Bypassing', 'Uncounterable', 'Unreflectable', 'Unignorable', "'Invisible': ['Invisible', 'A class.", 'Soulbound', 'Exposed', "'Shield'", "'Armor'", 'Classic terms'])
    assert.ok(glossary.includes(term), term);
  assert.match(read('.shinobi-arena/arena-select.js'), /Terms: Classic/);
  assert.match(read('scripts/shinobi-site.js'), /Classic terms/);
  const index = read('.shinobi-arena/index.html');
  assert.ok(index.indexOf('shinobi-terms.js') < index.indexOf('glossary.js'), 'the terms load before the Glossary');
  for (const page of fs.readdirSync(root).filter(file => /^shinobi-.*\.html$/.test(file) && read(file).includes('shinobi-site.js'))) {
    assert.ok(read(page).indexOf('shinobi-terms.js') < read(page).indexOf('shinobi-site.js'), `${page} loads the terms first`);
  }
});

test('one news post explains the new terms and the toggle, with example characters', async () => {
  const saved = [];
  const queries = [];
  const news = { updateOne: async (query, update) => { queries.push(query); saved.push(update.$set); } };
  const appState = { findOne: async () => null, updateOne: async () => {} };
  await require('../shinobi-new-terms-news.cjs')(news, appState, function ObjectId(value) { this.id = value; });
  assert.equal(queries[0]._id.id, '6a211c11000000000000007c');
  const text = saved[0].paragraphs.join(' ');
  for (const part of ['Bypassing', 'Uncounterable', 'Unreflectable', 'Unignorable', 'Invisible', 'Soulbound', 'Shield', 'Armor', 'Exposed',
    'Barrier keeps its name', 'Classic terms', 'Nothing about how any skill works has changed'])
    assert.ok(text.includes(part), part);
  const characters = saved[0].blocks.filter(block => block.type === 'character');
  assert.ok(characters.length >= 3 && characters.every(block => block.allSkills && fighter(block.id)));
  assert.ok(!/ [-–—] /.test(text + ' ' + saved[0].title), 'no dashes');
  assert.ok(!/\b(joins?|rework|becomes?)\b/i.test(saved[0].title), 'not listed as a release or rework');
  assert.ok(read('server.js').includes("require('./shinobi-new-terms-news.cjs')"));
  const others = fs.readdirSync(root).filter(file => file.endsWith('.cjs') && file !== 'shinobi-new-terms-news.cjs')
    .filter(file => read(file).includes('6a211c11000000000000007c'));
  assert.deepEqual(others, []);
});
