/*
 * Shinobi Arena user interface layouts (the same choice Comic and Pokémon Arena offer in Settings > User interface).
 *
 *   Character select   arena   Classic layout (default)         html.sh-classic-select (classic-select.css)
 *                      scroll  Naruto-Arena layout              html.ss-shinobi (scroll-select.css)
 *   In-game            arena   Classic battle interface (default) html.battle-experimental.sh-classic-battle
 *                      scroll  Naruto-Arena layout              html.battle-scroll (scroll-battle.css)
 *                              (the Comic/Pokémon battle styles plus classic-battle.css)
 *
 * Loaded synchronously in the <head>, before the layout stylesheets. The choice is saved on this device;
 * a ?layout=classic or ?layout=naruto-arena in the address wins for that page load.
 */
(function () {
  'use strict';

  var KEYS = { selection: 'shinobiUiLayout.selection', ingame: 'shinobiUiLayout.ingame' };
  var OPTIONS = {
    selection: [
      { id: 'arena', name: 'Classic', blurb: 'A big character stage, the roster beside it, your team and the Ladder, Quick and Private game buttons.' },
      { id: 'scroll', name: 'Naruto-Arena', blurb: 'A roster scroll with your team, Ladder, Quick and Private game buttons above it.' },
    ],
    ingame: [
      { id: 'arena', name: 'Classic', blurb: 'The battle interface: a framed board with the skill panel along the bottom.' },
      { id: 'scroll', name: 'Naruto-Arena', blurb: 'Skill scrolls beside each character, the opponent’s team on the right, and scroll buttons at the bottom.' },
    ],
  };
  var read = function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } };
  var write = function (key, value) { try { localStorage.setItem(key, value); } catch (e) { /* storage blocked */ } };
  var valid = function (page, id) { return OPTIONS[page].some(function (o) { return o.id === id; }); };
  // Classic is the default; a player who picked Naruto-Arena keeps it.
  var DEFAULT = 'arena';
  var get = function (page) { var stored = read(KEYS[page]); return valid(page, stored) ? stored : DEFAULT; };
  var set = function (page, id) { if (valid(page, id)) write(KEYS[page], id); };
  var forced = (function () {
    try { return (new URLSearchParams(window.location.search).get('layout') || '').toLowerCase(); } catch (e) { return ''; }
  })();
  var current = function (page) {
    if (forced === 'classic' || forced === 'arena') return 'arena';
    if (forced === 'naruto-arena' || forced === 'scroll') return 'scroll';
    return get(page);
  };

  var root = document.documentElement;
  var select = current('selection');
  var ingame = current('ingame');
  root.classList.toggle('sh-classic-select', select === 'arena');
  root.classList.toggle('sh-classic-choice', ingame === 'arena');

  // The classic battle borrows Comic and Pokémon Arena's battle styles. They are only switched on while a battle
  // is showing (scroll-stage.js), so they never touch the character select.
  var BATTLE_STYLES = ['/styles/style.css?v=shinobi-classic-1', '/styles/ingame-experimental.css?v=shinobi-classic-1',
    '/styles/ingame-arena-skin.css?v=shinobi-classic-1', 'classic-battle.css?v=skill-panel-clearance-1'];
  var links = [];
  function battleStyles(on) {
    if (on && !links.length) {
      links = BATTLE_STYLES.map(function (href) {
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-sh-classic', '');
        document.head.appendChild(link);
        return link;
      });
    }
    links.forEach(function (link) { link.disabled = !on; });
  }
  // The dedicated battle page (/ingame.html?arena=shinobi) is only ever a battle: load the styles right away.
  if (ingame === 'arena' && /ingame/i.test(window.location.pathname)) battleStyles(true);

  window.ShinobiUiLayout = {
    OPTIONS: OPTIONS, DEFAULT: DEFAULT, get: get, set: set, select: select, ingame: ingame, battleStyles: battleStyles,
  };
})();
