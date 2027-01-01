'use strict';
// One set of tooltips for review, release news, character cards and the current shot.
function arrowDetails(e) {
  const data = [
    ['iron', e.iron + ' damage.'],
    [
      'fire',
      e.fire +
        ' physical and ' +
        e.burn +
        ' affliction damage, then ' +
        e.tick +
        ' affliction damage each turn for ' +
        e.burnTurns +
        ' turns.',
    ],
    ['ice', e.ice + ' damage. Delays the next skill used during the following turn by ' + e.delay + ' turns.'],
    [
      'lightning',
      e.lightning +
        ' piercing damage and ' +
        e.splash +
        ' piercing damage to the other enemies. Paralyzes all enemy cooldowns for ' +
        e.turns +
        ' turn(s).',
    ],
    [
      'earth',
      'Destroys destructible defense, deals ' +
        e.earth +
        ' damage and stuns helpful skills for ' +
        e.turns +
        ' turn(s).',
    ],
    ['holy', e.holy + ' damage. Silences for ' + e.turns + ' turn(s) and heals Ranger for ' + e.heal + '.'],
    [
      'demon',
      e.demon + ' piercing damage. Blocks healing for ' + e.turns + ' turn(s). Ranger loses ' + e.loss + ' HP.',
    ],
  ];
  return data.map(([key, text]) => ({
    key,
    icon: 'art/ranger-' + key + '-px36.png',
    description: text.replaceAll('1 turn(s)', '1 turn').replaceAll('turn(s)', 'turns'),
  }));
}
if (typeof module !== 'undefined') module.exports = arrowDetails;
