'use strict';

// Black Mage changes (kito, Dec 29):
// - "Make black mages Fira be 15 affliction damage to one enemy + 5 affliction the following turn"
// - "Can you make it so his passive can't select the same affinity before the others are also selected"
const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const blackMage = roster.find(f => f.id === 'black-mage');
const FIRE = blackMage.skills.findIndex(s => s.name === 'Fire');
const foe = slot => ({ side: 1, slot });

function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
function setup(teams, random = () => 0) {
  const game = engine.create({ teams, roster, random });
  for (const pool of game.aether) for (const color of engine.AETHER) pool[color] = 10;
  return game;
}
function cast(game, slot, skill, target) {
  const source = game.teams[engine.active(game)][slot];
  const costs = engine.effectiveSkill(game, source, skill).cost;
  return engine.execute(game, [{ slot, skill, target }], engine.autoPayment(game.aether[source.side], costs));
}
const fireHits = events => events.filter(e => e.type === 'damage' && e.skill === 'Fire');

test('Fire: one enemy, 15 affliction damage, then 5 as the Black Mage ends his next turn, then nothing', () => {
  const skill = blackMage.skills[FIRE];
  assert.equal(skill.target, 'enemy');
  assert.deepEqual(skill.cost, ['strength'], 'cost kept');
  assert.equal(skill.cooldown, 1, 'cooldown kept');
  assert.deepEqual(skill.classes, ['Affliction', 'Instant'], 'classes kept');
  assert.equal(skill.description,
    'The Black Mage engulfs one enemy in flames, dealing 15 affliction damage to them, followed by 5 affliction damage the following turn.');

  const game = setup([['black-mage', 'warrior', 'thief'], ['warrior', 'monk', 'white-mage']]);
  const mage = game.teams[0][0];
  mage.affinity = 'frost';
  const first = cast(game, 0, FIRE, foe(1));
  assert.deepEqual(game.teams[1].map(u => u.hp), [100, 85, 100], '15 to the chosen enemy only');
  assert.equal(fireHits(first).length, 1);
  assert.equal(fireHits(engine.endTurn(game)).length, 0, 'nothing as he hands over the turn');
  assert.equal(fireHits(engine.endTurn(game)).length, 0, 'nothing as their turn ends');
  // His next turn: the 5 comes as he ends it (effects act when their user ends a turn, kito Dec 29).
  const ends = engine.endTurn(game);
  assert.equal(fireHits(ends).length, 1);
  assert.deepEqual(game.teams[1].map(u => u.hp), [100, 80, 100], '5 more the following turn');
  for (let i = 0; i < 6; i++) assert.equal(fireHits(engine.endTurn(game)).length, 0, 'then it is over');
  assert.equal(game.teams[1][1].hp, 80);
});

test('Fire with the Fire affinity: 10 more on the first hit only (25, then 5)', () => {
  const game = setup([['black-mage', 'warrior', 'thief'], ['warrior', 'monk', 'white-mage']]);
  game.teams[0][0].affinity = 'fire';
  const events = cast(game, 0, FIRE, foe(0));
  assert.ok(events.some(e => e.type === 'cast' && e.boosted));
  assert.equal(game.teams[1][0].hp, 75);
  engine.endTurn(game); engine.endTurn(game); engine.endTurn(game);
  assert.equal(game.teams[1][0].hp, 70);
});

// The affinity he has on each of his own turns, from the start of the battle.
function affinities(random, turns) {
  const game = setup([['black-mage', 'warrior', 'thief'], ['warrior', 'monk', 'white-mage']], random);
  const mage = game.teams[0][0];
  const seen = [];
  while (seen.length < turns) {
    if (engine.active(game) === 0) seen.push(mage.affinity);
    engine.endTurn(game);
  }
  return seen;
}

test('Spellbook: each affinity once per round of three, in a random order, and never the same twice in a row', () => {
  const all = ['fire', 'frost', 'lightning'];
  const orders = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const list = affinities(lcg(seed), 30);
    for (let i = 0; i < list.length; i += 3) {
      assert.deepEqual([...list.slice(i, i + 3)].sort(), all, `seed ${seed}: turns ${i + 1}-${i + 3} have all three`);
      orders.add(list.slice(i, i + 3).join());
    }
    for (let i = 1; i < list.length; i++) assert.notEqual(list[i], list[i - 1], `seed ${seed}: turn ${i + 1} repeats`);
  }
  assert.ok(orders.size >= 4, 'the order inside a round changes');
});

test('Spellbook: a Black Mage on each team keeps his own round; the second team\'s counts the affinity shown before his first turn', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const game = setup([['black-mage', 'warrior', 'thief'], ['black-mage', 'monk', 'white-mage']], lcg(seed));
    const mages = [game.teams[0][0], game.teams[1][0]];
    const seen = [[mages[0].affinity], [mages[1].affinity]]; // both shown from the start of the battle
    for (let turn = 0; turn < 24; turn++) {
      engine.endTurn(game);
      seen[engine.active(game)].push(mages[engine.active(game)].affinity);
    }
    for (const list of seen) {
      for (let i = 0; i + 3 <= list.length; i += 3) assert.deepEqual([...list.slice(i, i + 3)].sort(), ['fire', 'frost', 'lightning']);
      for (let i = 1; i < list.length; i++) assert.notEqual(list[i], list[i - 1]);
    }
  }
});

test('the held news post shows the Black Mage\'s kit with the new Fire and Spellbook text, and cache versions moved', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(p => p.key === 'ff-arena-black-mage-fire-affinities');
  assert.ok(post);
  assert.equal(new Set(news.map(p => p.id)).size, news.length, 'news ids are unique');
  assert.deepEqual(post.sections.map(s => s.character), ['black-mage']);
  assert.equal(post.sections[0].skills, undefined, 'the whole kit, passive included');
  assert.match(post.paragraphs.join(' '), /15 affliction damage to one enemy/);
  assert.match(blackMage.passive.description, /can't gain the same affinity again until he has gained the other two/);
  const folder = path.join(__dirname, '../prototypes/final-fantasy-arena');
  for (const page of ['index.html', 'home.html', 'characters.html', 'maker.html']) {
    const html = fs.readFileSync(path.join(folder, page), 'utf8');
    // Later updates (the White Wizard, Dec 30) raised it again.
    assert.ok(Number(/roster\.js\?v=(\d+)/.exec(html)?.[1]) >= 80, page);
    assert.ok(Number(/news\.js\?v=(\d+)/.exec(html)?.[1]) >= 117, page);
  }
  assert.ok(Number(/engine\.js\?v=(\d+)/.exec(fs.readFileSync(path.join(folder, 'index.html'), 'utf8'))?.[1]) >= 38);
});
