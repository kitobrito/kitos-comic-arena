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
  root.classList.add('ss-shinobi');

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
    root.style.setProperty('--bs-k', battle.toFixed(4));
    root.style.setProperty('--bs-x', Math.max(0, (w - 1000 * battle) / 2).toFixed(1) + 'px');
    root.style.setProperty('--bs-y', Math.max(0, (h - 728 * battle) / 2).toFixed(1) + 'px');
  }
  fit();
  window.addEventListener('resize', fit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);

  function sync() {
    var battle = document.querySelector('#battle');
    var showingBattle = Boolean(battle && !battle.hidden);
    root.classList.toggle('battle-scroll', showingBattle);
    root.classList.toggle('selection-scroll-shinobi', !showingBattle);
    if (document.body) document.body.classList.add('bs-shinobi');
  }

  document.addEventListener('DOMContentLoaded', function () {
    sync();
    var battle = document.querySelector('#battle');
    if (battle) new MutationObserver(sync).observe(battle, { attributes: true, attributeFilter: ['hidden'] });
  });

  window.ShinobiStage = { fit: fit, sync: sync };
})();
