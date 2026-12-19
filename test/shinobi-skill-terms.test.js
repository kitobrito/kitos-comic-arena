'use strict';

// Evasion on the battle portraits, the Settings > Glossary, and Nullify, Evasion and Silence as official skill terms.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const repo = path.resolve(__dirname, '..');
const arena = path.join(repo, '.shinobi-arena');
const contentFiles = fs.readFileSync(path.join(repo, 'shinobi-router.cjs'), 'utf8')
  .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-edits.js',
  'combat-kits.js', 'combat.js', 'missions.js', 'roles.js', 'effect-tips.js']) {
  require(path.join(arena, file));
}
const engine = globalThis.ShinobiCombat;
const roster = globalThis.shinobiRoster.roster;
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const fighter = id => roster.find(entry => entry.id === '/chars/' + id);
const skill = (id, index) => fighter(id).skills[index].description;

let roll = 0.99;
const battle = (first, enemies = ['uchiha-sasuke', 'hyuuga-hinata', 'inuzuka-kiba']) => {
  roll = 0.99;
  const game = engine.create([[first, 'uzumaki-naruto', 'haruno-sakura'], enemies].map(ids => ids.map(id => '/chars/' + id)),
    () => roll);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  return game;
};
const cast = (game, unit, index, target) =>
  assert.equal(engine.cast(game, unit, index, target, { prepaid: true }), true, `cast ${index}`);

test('the portrait chance counts Evasion only: Sharingan Madara, Drunken Lee and Shinobi Alliance A', () => {
  let game = battle('edo-tensei-sharingan-madara-(s)');
  const [madara] = game.teams[0];
  assert.equal(engine.evasionChance(game, madara), 0, 'nothing yet');
  cast(game, madara, 0, 'all enemies');
  assert.ok(Math.abs(engine.evasionChance(game, madara) - 0.1) < 1e-9);
  engine.end(game); engine.end(game);
  cast(game, madara, 1, madara);
  assert.ok(Math.abs(engine.evasionChance(game, madara) - 0.4) < 1e-9, 'One Shinobi Army and Spinning Staff Smash');
  madara.hp = 0;
  assert.equal(engine.evasionChance(game, madara), 0, 'a fallen character shows nothing');

  game = battle('drunken-lee');
  const [lee] = game.teams[0];
  cast(game, lee, 0, game.teams[1][0]);
  assert.equal(engine.evasionChance(game, lee), 0.25);

  game = battle('shinobi-alliance-a-(s)');
  const [a] = game.teams[0];
  a.effects.allianceLightningDodge = { until: game.turn + 2, value: 0.3 };
  assert.ok(Math.abs(engine.evasionChance(game, a) - 0.3) < 1e-9);
});

test('a guaranteed block is Nullify, not Evasion: 5th Gate Agility and Lee’n Back show no %', () => {
  let game = battle('5th-gate-rock-lee');
  const [gateLee] = game.teams[0];
  cast(game, gateLee, 3, gateLee);
  assert.equal(engine.evasionChance(game, gateLee), 0);
  engine.end(game);
  const [sasuke] = game.teams[1];
  const hp = gateLee.hp;
  cast(game, sasuke, 0, gateLee);
  assert.equal(gateLee.hp, hp);
  assert.ok(game.log.some(line => /Lee.* nullified /.test(line)), 'the battle log says nullified');

  game = battle('drunken-lee');
  const [lee, naruto] = game.teams[0];
  cast(game, lee, 2, naruto);
  assert.equal(engine.evasionChance(game, naruto), 0);
});

test('an evaded skill says evaded in the battle log', () => {
  const game = battle('shinobi-alliance-a-(s)');
  const [a] = game.teams[0];
  const [sasuke] = game.teams[1];
  engine.end(game);
  a.effects.allianceLightningDodge = { until: game.turn + 2, value: 0.4 };
  roll = 0.1;
  const hp = a.hp;
  cast(game, sasuke, 0, a);
  assert.equal(a.hp, hp);
  assert.ok(game.log.some(line => / evaded /.test(line)));
});

test('skill text uses Nullify, Evasion and Silence, and no old wording is left', () => {
  const nullify = [['chiyo-(s)', 2], ['shinobi-alliance-bee-(s)', 0], ['et-nidaime-mizukage-(s)', 0],
    ['et-nidaime-mizukage-(s)', 4], ['edo-tensei-yagura-(s)', 4], ['rehabilitated-obito-(s)', 3], ['5th-gate-rock-lee', 3],
    ['drunken-lee', 2]];
  for (const [id, index] of nullify) assert.match(skill(id, index), /nullifies the next .*skill used on (them|him)/, id);
  const evasion = [['drunken-lee', 0], ['drunken-lee', 3], ['edo-tensei-sharingan-madara-(s)', 0],
    ['edo-tensei-sharingan-madara-(s)', 1], ['shinobi-alliance-a-(s)', 0], ['shinobi-alliance-a-(s)', 3]];
  for (const [id, index] of evasion) assert.match(skill(id, index), /evasion/, id);
  const silence = [['yamanaka-inoichi-(s)', 2], ['kitsuchi-(s)', 0], ['tobi-(s)', 1], ['edo-tensei-hanzo-(s)', 1],
    ['edo-tensei-rinnegan-madara-(s)', 1], ['shinobi-alliance-darui-(s)', 1], ['shinobi-alliance-darui-(s)', 4],
    ['shinobi-alliance-darui-(s)', 5], ['bird-mask-anbu-captain', 0]];
  assert.match(fighter('shinobi-alliance-neji-(s)').skills.find(each => /Price of Perseverance/.test(each.name)).description,
    /will be silenced for the rest of the game/);
  for (const [id, index] of silence) assert.match(skill(id, index), /silenc/, id);
  assert.match(skill('chiyo-(s)', 2), /^Chiyo guards one ally/);
  assert.match(skill('et-nidaime-mizukage-(s)', 0), /illusory mist.*becomes a mirage/);
  assert.match(skill('5th-gate-rock-lee', 3), /Next turn, Skyward Kick costs 1 less random chakra\./, 'the rest is unchanged');
  const old = /dodge chance|chance to dodge|non-damage effects (are |will be )?nullified|nullif(y|ying) (the )?non-damage|nullification|lose their non-damage|ignores? the first|illsory|becoms|nullyfing/i;
  for (const entry of roster) {
    for (const each of entry.skills) {
      if (entry.id === '/chars/uchiha-itachi') continue; // Exploding Shadow Clone works like a counter.
      assert.doesNotMatch(each.description, old, `${entry.id}: ${each.name}`);
    }
  }
});

test('status icon tips use the new terms', () => {
  const tips = read('.shinobi-arena/effect-tips.js');
  assert.doesNotMatch(tips, /dodge chance|chance to dodge|100% chance to dodge|non-damage effects are nullified/i);
  assert.match(tips, /"Nullifies the next harmful enemy skill used on him\.",/);
  assert.match(tips, /"10% evasion\.",/);
  assert.match(tips, /"They are silenced\./);
});

test('battle portraits get the afterimages and the % for Evasion', () => {
  const match = read('.shinobi-arena/match.js');
  assert.match(match, /engine\.evasionChance\(game, unit\)/);
  assert.match(match, /'dodge-ghost'/);
  assert.match(match, /'dodge-marker'/);
  assert.match(match, /% evasion`/);
  const css = read('.shinobi-arena/style.css');
  assert.match(css, /\.character-face \.dodge-marker \{/);
  assert.match(css, /@keyframes dodge-afterimage/);
  assert.match(css, /\.enemy-characters \.dodge-marker \{ scale: -1 1; \}/, 'readable on the mirrored enemy side');
  assert.match(css, /prefers-reduced-motion/);
  const page = read('.shinobi-arena/index.html');
  // Each file is cache-busted (by the Kurama update or a later one).
  for (const file of ['style.css', 'match.js', 'combat.js']) assert.match(page, new RegExp(`${file.replace('.', '\\.')}\\?v=(kurama|audit|gedo-mazo|might-guy-8th-gate)-\\d`), file);
});

test('Settings > Glossary explains every effect, and opens from Settings and the battle menu', () => {
  const window = {};
  const listeners = [];
  vm.runInNewContext(read('.shinobi-arena/glossary.js'), { window, document: { addEventListener: (...args) => listeners.push(args) } });
  const terms = Array.from(window.ShinobiGlossary.TERMS, ([term]) => term);
  for (const term of ['Banish', 'Silence', 'Delay', 'Paralyze', 'Fear', 'Stun', 'Drain', 'Remove', 'Blind', 'Taunt',
    'Nullify', 'Evasion', 'Counter', 'Reflect', 'Invulnerable', 'Affliction damage', 'Piercing damage']) {
    assert.ok(terms.includes(term), term);
  }
  assert.deepEqual(terms, [...terms].sort((x, y) => x.localeCompare(y)), 'alphabetical');
  assert.equal(typeof window.ShinobiGlossary.open, 'function');
  assert.match(read('.shinobi-arena/arena-select.js'), /proxy\('Glossary', function \(\) \{ if \(window\.ShinobiGlossary\) window\.ShinobiGlossary\.open\(\); \}\);/);
  assert.ok(read('.shinobi-arena/index.html').match(/<script src="glossary\.js\?v=(skill-terms|beasts|untargetable)-\d+"><\/script>/));
  assert.ok(read('shinobi-router.cjs').includes("'glossary.js'"), 'the server sends the file');
});

test('the Game Manual explains Nullify, Evasion and Silence', () => {
  const site = read('scripts/shinobi-site.js');
  const at = site.indexOf("['Nullify, Evasion and Silence'");
  assert.ok(at > site.indexOf("['Status Icons'") && at < site.indexOf("['Winning'"));
  assert.match(site, /An evaded skill is nullified/);
  assert.match(site, /Settings > Glossary/);
});

test('the news post shows every changed character, and the server publishes it', async () => {
  const publish = require('../shinobi-skill-terms-news.cjs');
  assert.equal(publish.characters.length, 17);
  for (const id of publish.characters) assert.ok(roster.some(entry => entry.id === id), id);
  const saved = [];
  const state = [];
  const news = { updateOne: async (query, update) => saved.push({ query, update }) };
  const appState = { findOne: async () => null, updateOne: async query => state.push(query) };
  await publish(news, appState, function ObjectId(id) { return { id }; });
  const { query, update } = saved[0];
  assert.equal(query._id.id, '6a211c110000000000000064');
  const blocks = update.$set.blocks;
  assert.deepEqual(blocks.filter(block => block.type === 'character').map(block => [block.id, block.allSkills]),
    publish.characters.map(id => [id, true]));
  assert.match(update.$set.title, /Evasion/);
  assert.ok(update.$set.paragraphs.some(text => /Glossary/.test(text)));
  const list = update.$set.paragraphs.find(text => text.startsWith('Nullify:'));
  for (const id of publish.characters) {
    const { name } = roster.find(entry => entry.id === id);
    assert.ok(list.includes(name), `the list names ${name} as the game does`);
  }
  assert.doesNotMatch(list, /Alliance/);
  assert.deepEqual(state, [{ key: 'shinobi-skill-terms-news-v2' }]);
  assert.ok(read('server.js').includes("require('./shinobi-skill-terms-news.cjs')(newsPostsCollection, appStateCollection, ObjectId)"));
  assert.ok(!fs.readdirSync(repo).filter(file => file.endsWith('-news.cjs') && file !== 'shinobi-skill-terms-news.cjs')
    .some(file => read(file).includes("'6a211c110000000000000064'")), 'the id is unused elsewhere');
});
