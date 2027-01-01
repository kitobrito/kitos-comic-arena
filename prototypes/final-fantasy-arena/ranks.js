/* Final Fantasy Arena's ranks (kito, Dec 26; bands every 5 levels from Dec 30): one rank and hat for every 5 levels,
 * Holy Paladin from level 46, and the Crystal Sovereign for the ladder's number 1 once they are level 46 or higher.
 * Used by the battle screen's hats, character select's player card, the home page's top ten and the server. */
(function (root) {
  'use strict';
  var BANDS = [
    { hat: 'adventurer', name: 'Adventurer' },
    { hat: 'thief', name: 'Thief' },
    { hat: 'white-mage', name: 'White Mage' },
    { hat: 'black-mage', name: 'Black Mage' },
    { hat: 'red-mage', name: 'Red Mage' },
    { hat: 'dragoon', name: 'Dragoon' },
    { hat: 'samurai', name: 'Samurai' },
    { hat: 'summoner', name: 'Summoner' },
    { hat: 'dark-knight', name: 'Dark Knight' },
    { hat: 'holy-paladin', name: 'Holy Paladin' },
  ];
  var TOP = { hat: 'crystal-sovereign', name: 'Crystal Sovereign' };
  var TOP_MIN_LEVEL = 46;
  function level(value) { return Math.min(50, Math.max(1, Math.floor(Number(value) || 1))); }
  function botLevel(value) { return Math.min(6, level(value)); }
  // The rank for a level: levels 1-5 Adventurer, 6-10 Thief ... 41-45 Dark Knight, 46+ Holy Paladin. top is the
  // ladder's number 1, who wears the Crystal Sovereign only from level 46.
  function forLevel(value, top) {
    var lv = level(value);
    var rank = top && lv >= TOP_MIN_LEVEL ? TOP : BANDS[Math.min(BANDS.length - 1, Math.floor((lv - 1) / 5))];
    return { name: rank.name, hat: rank.hat, src: 'art/rank-hats/' + rank.hat + '.png', top: rank === TOP };
  }
  // The levels a rank covers, for lists ("Levels 6-10").
  function levels(index) {
    var first = index * 5 + 1;
    return index === BANDS.length - 1 ? first + '+' : first + '-' + (first + 4);
  }
  var api = { bands: BANDS, top: TOP, topMinLevel: TOP_MIN_LEVEL, forLevel: forLevel, botLevel: botLevel, levels: levels };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FFArenaRanks = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
