'use strict';

// Status effect names over a character's head in battle (kito, Dec 26): "If you are stunned or affected with a
// status effect by a character, can you have the name of that effect pop up over head your character and linger
// there until the effect subsides".
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const E = require('../prototypes/final-fantasy-arena/engine');
const { roster } = require('../prototypes/final-fantasy-arena/roster');
const Labels = require('../prototypes/final-fantasy-arena/effect-labels');

const dir = path.join(__dirname, '../prototypes/final-fantasy-arena');
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const rich = () => ({ strength: 9, intelligence: 9, vitality: 9, wisdom: 9 });
const skillIndex = (unit, id) => unit.fighter.skills.findIndex(skill => skill.id === id);
const names = (game, unit, viewer = 0) => Labels.labelsFor(E, game, unit, viewer).map(label => label.text);

function battle() {
  const game = E.create({ teams: [['warrior', 'red-mage', 'vampire-lord'], ['thief', 'black-mage', 'white-mage']], roster, firstSide: 1, random: () => 0.1 });
  const turn = (side, plan = []) => {
    game.aether[side] = rich();
    const costs = plan.flatMap(entry => E.effectiveSkill(game, game.teams[side][entry.slot], entry.skill).cost);
    return E.applyTurn(game, { exchanges: [], plan, payment: costs.filter(cost => cost === 'random').map(() => 'strength') });
  };
  return { game, turn, me: game.teams[0], them: game.teams[1] };
}

test('an enemy\'s stun, sleep, silence and the rest show by name over the character they landed on', () => {
  const { game, turn, me, them } = battle();
  them[0].luck = 3;
  const silence = them[2].fighter.skills.find(skill => /silence/i.test(skill.name));
  turn(1, [
    { slot: 0, skill: skillIndex(them[0], 'thief-dagger-stab'), target: { side: 0, slot: 0 } },
    { slot: 1, skill: skillIndex(them[1], 'black-mage-sleep'), target: { side: 0, slot: 1 } },
    { slot: 2, skill: skillIndex(them[2], silence.id), target: { side: 0, slot: 0 } },
  ]);
  // Most important first: the silence, then the higher costs, then the bleeding.
  assert.deepEqual(names(game, me[0]), ['Silenced', 'Costs Up', 'Bleeding']);
  assert.deepEqual(names(game, me[1]), ['Sleep']);
  assert.deepEqual(names(game, me[2]), []);
  // Gaze: a stun, paralyzed cooldowns and a mark on the Thief.
  turn(0, [{ slot: 2, skill: skillIndex(me[2], 'vampire-lord-gaze'), target: { side: 1, slot: 0 } }]);
  assert.deepEqual(names(game, them[0]), ['Stunned', 'Marked', 'Paralyzed']);
});

test('the names stay until the effect ends, and go when it does', () => {
  const { game, turn, me, them } = battle();
  turn(1, [{ slot: 1, skill: skillIndex(them[1], 'black-mage-sleep'), target: { side: 0, slot: 1 } }]);
  // Sleep lasts 2 turns: through your next turn and the one after it.
  assert.deepEqual(names(game, me[1]), ['Sleep']);
  turn(0);
  assert.deepEqual(names(game, me[1]), ['Sleep']);
  turn(1);
  assert.deepEqual(names(game, me[1]), ['Sleep']);
  turn(0);
  assert.deepEqual(names(game, me[1]), []);
});

test('damage wakes a sleeping character, and the name goes with it', () => {
  const { game, turn, me, them } = battle();
  turn(1, [{ slot: 1, skill: skillIndex(them[1], 'black-mage-sleep'), target: { side: 0, slot: 1 } }]);
  turn(0);
  turn(1, [{ slot: 0, skill: skillIndex(them[0], 'thief-dagger-stab'), target: { side: 0, slot: 1 } }]);
  assert.ok(!names(game, me[1]).includes('Sleep'));
});

test('helpful effects, your own team\'s effects and fallen characters show nothing', () => {
  const { game, me, them } = battle();
  const status = (kind, casterSide, extra = {}) => ({ kind, harmful: true, casterSide, casterSlot: 0, until: game.turn + 4, at: game.turn,
    skill: 'Test', source: 'Test', classes: ['Tactical', 'Instant'], action: 'Instant', ...extra });
  me[0].statuses.push(status('invulnerable', 0, { harmful: false }), status('stun', 0));
  assert.deepEqual(names(game, me[0]), [], 'your own stun on yourself is not an enemy\'s doing');
  me[1].statuses.push(status('stun', 1));
  assert.deepEqual(names(game, me[1]), ['Stunned']);
  assert.deepEqual(Labels.labelsFor(E, game, me[1], 0, false), [], 'nothing over a fallen fighter (or one the replay shows falling)');
  // A stun on only harmful skills reads as such, and a full stun makes it say nothing more.
  them[0].statuses.push(status('stun', 0, { only: 'harmful' }));
  assert.deepEqual(names(game, them[0]), ['Harmful Stun']);
  them[0].statuses.push(status('stun', 0));
  assert.deepEqual(names(game, them[0]), ['Stunned']);
  // Sleep takes precedence until they wake.
  them[2].statuses.push(status('sleep', 0, { bonus: 10 }), status('stun', 0));
  assert.deepEqual(names(game, them[2]), ['Sleep']);
  them[2].statuses.find(effect => effect.kind === 'sleep').until = game.turn;
  assert.deepEqual(names(game, them[2]), ['Stunned']);
  // Two afflictions show one name.
  them[1].statuses.push(status('afflict', 0, { amount: 5 }), status('afflict', 0, { amount: 5 }));
  assert.deepEqual(names(game, them[1]), ['Afflicted']);
});

test('the battle page loads the names module, draws them on the battlefield and keeps them in step with the replay', () => {
  const html = read('index.html');
  assert.match(html, /effect-labels\.js\?v=\d+/);
  assert.ok(html.indexOf('effect-labels.js') < html.indexOf('app.js?v='), 'effect-labels.js loads before app.js');
  const app = read('app.js');
  assert.match(app, /class: 'ff-tags'/);
  assert.match(app, /Scene\.announce\(event\.target, event\.kind\)/, 'a name appears as its effect lands in the replay');
  assert.match(read('ff-arena.css'), /\.ff-tags \{/);
  assert.equal(Labels.MAX_SHOWN, 1);
});

test('the held news post has an Effect names over heads section', () => {
  const news = require('../prototypes/final-fantasy-arena/news');
  const post = news.find(entry => entry.key === 'ff-arena-starter-kits-v1');
  const section = post.sections.find(entry => entry.title === 'Effect names over heads');
  assert.ok(section, 'section is there');
  assert.ok(fs.existsSync(path.join(dir, section.image.src)), 'its picture is there');
  assert.match(section.text, /sleep shows as Stunned/);
});
