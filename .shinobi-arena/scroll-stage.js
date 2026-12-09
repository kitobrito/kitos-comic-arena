/*
 * Shinobi Arena uses the Naruto-Arena layout of Comic and Pokémon Arena on both screens:
 * the character select is a 993 x 729 stage (scroll-select.css) and the battle a 1000 x 728 stage
 * (scroll-battle.css, on top of ../styles/ingame-scroll.css). This file scales whichever stage is
 * showing to fit the window, the same way scripts/selection-scroll.js and scripts/ingame-scroll.js do,
 * and switches the page classes when the battle opens or closes.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  // The Naruto-Arena select screen needs html.ss-shinobi; Classic and Arena have their own styles.
  var ownSelect = window.ShinobiUiLayout && ['arena', 'match'].includes(window.ShinobiUiLayout.select);
  if (!ownSelect) root.classList.add('ss-shinobi');

  function fit() {
    // Pinch zoom: while the page is zoomed in, keep the stage where it is (iPhone shrinks innerWidth/Height while zoomed).
    if (window.visualViewport && window.visualViewport.scale > 1.01) return;
    var w = window.innerWidth;
    var h = window.innerHeight;
    var select = Math.max(0.3, Math.min(w / 993, h / 729, 2));
    var battle = Math.max(0.3, Math.min(w / 1000, h / 728, 2));
    root.style.setProperty('--ss-k', select.toFixed(4));
    root.style.setProperty('--ss-x', Math.max(0, (w - 993 * select) / 2).toFixed(1) + 'px');
    root.style.setProperty('--ss-y', Math.max(0, (h - 729 * select) / 2).toFixed(1) + 'px');
    // Classic character select: a 1000 x 720 stage, or 480 x 1110 on a phone held upright.
    var upright = h > w * 1.15;
    root.classList.toggle('cs-portrait', upright);
    var cw = upright ? 480 : 1000;
    var ch = upright ? 1110 : 720;
    var classic = Math.max(0.3, Math.min(w / cw, h / ch, 1.6));
    root.style.setProperty('--cs-k', classic.toFixed(4));
    root.style.setProperty('--cs-x', Math.max(0, (w - cw * classic) / 2).toFixed(1) + 'px');
    root.style.setProperty('--cs-y', Math.max(0, (h - ch * classic) / 2).toFixed(1) + 'px');
    root.style.setProperty('--bs-k', battle.toFixed(4));
    root.style.setProperty('--bs-x', Math.max(0, (w - 1000 * battle) / 2).toFixed(1) + 'px');
    root.style.setProperty('--bs-y', Math.max(0, (h - 728 * battle) / 2).toFixed(1) + 'px');
  }
  fit();
  window.addEventListener('resize', fit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);

  var layouts = window.ShinobiUiLayout;
  var classicBattle = Boolean(layouts && layouts.ingame === 'arena');
  var classicSelect = Boolean(layouts && ['arena', 'match'].includes(layouts.select));
  var arenaSelect = Boolean(layouts && layouts.select === 'match');

  // Classic battle: the Comic/Pokémon board is drawn on a 996 x 560 canvas (480 wide, as tall as the phone, when
  // the phone is upright) and scaled to the window, the same way scripts/script.js does it.
  function fitClassicBattle() {
    var board = document.querySelector('#battle.backgroundingame');
    if (!board || !root.classList.contains('sh-classic-battle')) return;
    if (window.visualViewport && window.visualViewport.scale > 1.01) return;
    var w = Math.min(window.innerWidth, (window.visualViewport && window.visualViewport.width) || window.innerWidth);
    var h = Math.min(window.innerHeight, (window.visualViewport && window.visualViewport.height) || window.innerHeight);
    var portrait = h > w * 1.15;
    root.classList.toggle('battle-portrait', portrait);
    var canvasW = portrait ? 480 : 996;
    var canvasH = portrait ? Math.round(Math.min(1100, Math.max(800, (480 * h) / w))) : 560;
    board.style.setProperty('--battle-canvas-h', canvasH + 'px');
    var k = Math.min(1.6, Math.max(0.3, (w - (portrait ? 0 : 12)) / canvasW), Math.max(0.3, (h - (portrait ? 0 : 12)) / canvasH));
    board.style.setProperty('--experimental-battle-scale', k.toFixed(4));
  }
  window.addEventListener('resize', fitClassicBattle);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitClassicBattle);

  function sync() {
    var battle = document.querySelector('#battle');
    var showingBattle = Boolean(battle && !battle.hidden);
    if (classicBattle) {
      layouts.battleStyles(showingBattle);
      root.classList.toggle('battle-experimental', showingBattle);
      root.classList.toggle('sh-classic-battle', showingBattle);
      root.classList.remove('battle-scroll');
      if (!showingBattle) root.classList.remove('battle-portrait');
    } else {
      root.classList.toggle('battle-scroll', showingBattle);
    }
    root.classList.toggle('selection-scroll-shinobi', !showingBattle && !classicSelect);
    root.classList.toggle('ss-shinobi', !classicSelect || showingBattle);
    // Comic/Pokémon select styles only while the character select shows.
    if (arenaSelect) root.classList.toggle('selection-mockup', !showingBattle);
    if (document.body) {
      document.body.classList.add('bs-shinobi');
      document.body.classList.toggle('arena-mode-shinobi', classicBattle);
    }
    fitClassicBattle();
  }

  document.addEventListener('DOMContentLoaded', function () {
    sync();
    var battle = document.querySelector('#battle');
    if (battle) new MutationObserver(sync).observe(battle, { attributes: true, attributeFilter: ['hidden'] });
  });

  window.ShinobiStage = { fit: fit, sync: sync };
})();
