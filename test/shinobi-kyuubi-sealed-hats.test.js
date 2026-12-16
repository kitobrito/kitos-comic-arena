'use strict';

// The Fox Sealed: the ally carrying Kurama wears a hat for the form they pick from his sealed skills.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
require('../shinobi-router.cjs')(path.resolve(__dirname, '../.shinobi-arena'), (_req, _res, next) => next(), () => null);
const engine = globalThis.ShinobiCombat;
const root = path.join(__dirname, '..');
const match = fs.readFileSync(path.join(root, '.shinobi-arena/match.js'), 'utf8');
// The hat picker exactly as match.js has it.
const picker = match.slice(match.indexOf('  const kyuubiSealedHats = {'), match.indexOf('\n', match.indexOf('  const kyuubiSealedHat = unit =>')));
const kyuubiSealedHat = new Function(`${picker}\nreturn kyuubiSealedHat;`)();

function battle() {
  const game = engine.create([['/chars/kurama', '/chars/uzumaki-naruto', '/chars/haruno-sakura'],
    ['/chars/uchiha-sasuke', '/chars/nara-shikamaru', '/chars/inuzuka-kiba']], () => 0);
  game.chakra = game.teams.map(() => Object.fromEntries(engine.chakraTypes.map(type => [type, 20])));
  return { game, kurama: game.teams[0][0], host: game.teams[0][1], other: game.teams[0][2] };
}
const cast = (game, unit, skill, target) => assert.ok(engine.cast(game, unit, skill, target, { prepaid: true }), `${unit.fighter.name} ${skill}`);
const nextRound = game => { engine.end(game); engine.end(game); };

test('every Kyuubi Sealed hat is a 320 by 320 picture with see-through parts', () => {
  for (const name of ['kyuubi-three-tails-v2', 'kyuubi-four-tails', 'kyuubi-six-tails', 'kurama-chakra-mode', 'kurama-chakra-mode-2',
    'kurama-tailed-beast-mode']) {
    const file = fs.readFileSync(path.join(root, `.shinobi-arena/art/rank-hats/${name}.png`));
    assert.equal(file.readUInt32BE(16), 320, `${name} width`);
    assert.equal(file.readUInt32BE(20), 320, `${name} height`);
    assert.equal(file[25], 6, `${name} has transparency`);
    assert.ok(match.includes(`'art/rank-hats/${name}.png'`), `${name} is used`);
  }
});

test('the host wears the Three-, Four- and Six-Tailed Kyuubi hats as they take each form', () => {
  const { game, kurama, host, other } = battle();
  assert.equal(kyuubiSealedHat(host), undefined, 'the rank hat before the seal');
  cast(game, kurama, 1, host);
  assert.equal(kyuubiSealedHat(host), undefined, 'the rank hat until a form is picked');
  nextRound(game);
  cast(game, host, 2, host);
  assert.equal(kyuubiSealedHat(host), 'art/rank-hats/kyuubi-three-tails-v2.png');
  assert.equal(kyuubiSealedHat(other), undefined, 'only the host');
  nextRound(game);
  cast(game, host, 3, host);
  assert.equal(kyuubiSealedHat(host), 'art/rank-hats/kyuubi-four-tails.png');
  nextRound(game);
  cast(game, host, 3, host);
  assert.equal(kyuubiSealedHat(host), 'art/rank-hats/kyuubi-six-tails.png');
});

test('the host wears the Kurama Chakra Mode, Level II and Tailed Beast Mode hats as they take each form', () => {
  const { game, kurama, host } = battle();
  cast(game, kurama, 1, host);
  nextRound(game);
  cast(game, host, 3, host);
  assert.equal(kyuubiSealedHat(host), 'art/rank-hats/kurama-chakra-mode.png');
  nextRound(game);
  cast(game, host, 3, host);
  assert.equal(kyuubiSealedHat(host), 'art/rank-hats/kurama-chakra-mode-2.png');
  nextRound(game);
  cast(game, host, 3, host);
  assert.equal(kyuubiSealedHat(host), 'art/rank-hats/kurama-tailed-beast-mode.png');
});

test('the battle board puts the form hat on the host and keeps The Fox Unleashed hat first', () => {
  assert.ok(match.includes('hat.src = unit.kyuubiUnleashed ? kyuubiUnleashedHat\n      : beastHat(unit) ?? rankHats.get('));
  assert.match(match, /const beastHat = unit => kyuubiSealedHat\(unit\) \?\?/);
  assert.match(fs.readFileSync(path.join(root, '.shinobi-arena/index.html'), 'utf8'), /match\.js\?v=kurama-([5-9]|\d\d)/);
});
