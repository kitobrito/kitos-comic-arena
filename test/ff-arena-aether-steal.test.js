'use strict';

// kito, Dec 28: "When you steal Aether from someone can you make it very obvious which one you take".
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const engine = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');

const dir = path.join(__dirname, '..', 'prototypes', 'final-fantasy-arena');
const app = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');

function game(mine, theirs, random) {
  const created = engine.create({ teams: [mine, theirs], roster, random });
  for (const pool of created.aether) for (const type of engine.AETHER) pool[type] = 5;
  return created;
}
function use(match, slot, name, target) {
  const unit = match.teams[engine.active(match)][slot];
  const index = unit.fighter.skills.findIndex(skill => skill.name === name);
  const costs = engine.effectiveSkill(match, unit, index).cost;
  return engine.execute(match, [{ slot, skill: index, target }], engine.autoPayment(match.aether[unit.side], costs));
}

test('a Mana Potion steal says which skill took it and names the colour in the battle log', () => {
  // item 1 = mana; the Mana Potion now takes any colour (kito, Dec 28), and 0.25 picks gem 1 = Blue
  const match = game(['thief', 'warrior', 'monk'], ['warrior', 'white-mage', 'black-mage'], () => 0.25);
  const events = use(match, 0, 'Pickpocket', { side: 1, slot: 0 });
  const drain = events.find(event => event.type === 'drain');
  assert.deepEqual({ skill: drain.skill, item: drain.item, aether: drain.aether, from: drain.from, to: drain.to },
    { skill: 'Pickpocket', item: 'mana', aether: 'intelligence', from: 1, to: 0 });
  assert.ok(match.log.includes('Thief (FFI)\'s Mana Potion steals 1 Blue Aether from Warrior (FFI)\'s team.'), match.log.join('\n'));
  assert.equal(match.aether[0].intelligence, 6, 'the Thief\'s team ends with 1 more Blue');
  assert.equal(match.aether[1].intelligence, 4);
});

test('Vampire Bite and Lich Drain name their skill and the colour too', () => {
  const bite = game(['vampire-lord', 'warrior', 'monk'], ['warrior', 'white-mage', 'black-mage'], () => 0);
  bite.teams[1][0].hp = 60;
  const burn = use(bite, 0, 'Vampire Bite', { side: 1, slot: 0 }).find(event => event.type === 'burn');
  assert.equal(burn.skill, 'Vampire Bite');
  assert.ok(bite.log.some(line => /removes 1 (Red|Blue) Aether from/.test(line)));
  assert.equal(engine.AETHER_WORDS.strength, 'Red');
  assert.equal(engine.AETHER_WORDS.wisdom, 'White');
});

test('drain and burn play the flying gem, and the enemy\'s gem goes to their character, not to a count', () => {
  assert.match(app, /case 'drain': \/\/[^\n]*\n\s+case 'burn': \/\/[^\n]*\n\s+await aetherMoves\(event, recentMove, ticks\);/);
  assert.ok(app.includes("const to = !stolen ? null : event.to === me ? spotOf(aetherChip(type)) || faceSpot(event.actor) : faceSpot(event.actor);"));
  assert.ok(app.includes("const from = lostSide === me ? spotOf(aetherChip(type)) || faceSpot(event.target) : faceSpot(event.target);"));
  // aetherChip only ever looks in your own aether bars.
  assert.ok(app.includes("const AETHER_BARS = ['#aether-bar', '#pb-aether', '#cl-aether'];"));
});

function playback(viewSide) {
  const match = game(['thief', 'warrior', 'monk'], ['lich', 'white-mage', 'black-mage'], () => 0.25);
  const battle = { game: match, recent: [] };
  const appended = [];
  const node = () => ({ append: (...nodes) => appended.push(...nodes), getClientRects: () => [], getBoundingClientRect: () => ({ width: 0 }),
    querySelector: () => null, classList: { add() {}, remove() {} }, style: { setProperty() {} }, textContent: '' });
  const shown = {};
  const context = {
    battle, viewSide: () => viewSide, unit: ref => engine.unitAt(match, ref), allSkills: fighter => fighter.skills,
    el: (tag, props, ...children) => ({ tag, props, children, cloneNode() { return this; } }), crystal: type => ({ crystal: type }), AETHER_INFO: { strength: { name: 'Strength', colour: '#e3343c' } },
    $: selector => (shown[selector] ||= node()), info: (...lines) => { context.infoLines = lines; },
    renderRecent() {}, renderBattle() {}, cardOf: () => null, cardsOf: () => [], wait: () => Promise.resolve(),
    document: { querySelector: () => null, querySelectorAll: () => [], body: { append() {} } }, setTimeout,
  };
  const code = app.slice(app.indexOf('  const AETHER_WORD ='), app.indexOf('  function endMatch()'));
  Object.assign(context, vm.runInNewContext(`${code}\n({ aetherMoves });`, context));
  return { match, battle, context, appended };
}

test('your steal adds a green +1 gem to the skill\'s row in recent moves and a line in the info box', async () => {
  const { battle, context, appended } = playback(0);
  const move = { skill: 'Pickpocket', mine: true, hits: [], targets: [] };
  await context.aetherMoves({ type: 'drain', actor: { side: 0, slot: 0 }, target: { side: 1, slot: 0 }, from: 1, to: 0, aether: 'strength', skill: 'Pickpocket' }, move, new Map());
  assert.equal(move.aether.length, 1);
  assert.equal(move.aether[0].sign, '+');
  assert.equal(move.aether[0].good, true);
  assert.ok(JSON.stringify(appended).includes('You stole 1 Red Aether from Lich.'));
  assert.equal(battle.recent.length, 0, 'it goes on the Pickpocket row, not a new one');
});

test('when the enemy\'s Lich Drain steals from you, its row shows a red -1 gem', async () => {
  const { battle, context } = playback(0);
  await context.aetherMoves({ type: 'drain', actor: { side: 1, slot: 0 }, target: { side: 0, slot: 0 }, from: 0, to: 1, aether: 'strength', skill: 'Lich Drain' }, null, new Map());
  assert.equal(battle.recent.length, 1);
  assert.equal(battle.recent[0].skill, 'Lich Drain');
  assert.deepEqual({ ...battle.recent[0].aether[0] }, { type: 'strength', good: false, sign: '-' });
  assert.ok(JSON.stringify(context.infoLines).includes('Lich stole 1 Red Aether from you.'));
});
