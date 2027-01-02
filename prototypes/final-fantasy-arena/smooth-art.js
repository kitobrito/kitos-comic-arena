/**
 * Smooth art (kito, Dec 26): a setting that shows character faces, skill pictures, full bodies and rank hats without
 * the pixel look. The pixel pictures in art/ are pixelated copies of kito's original art, so turning the setting on
 * swaps each one for a smooth copy made from the original (art/smooth/), cropped and framed the same way. Pictures
 * with no smooth copy yet keep their pixel look. Pictures added through the character editor or the Character Maker
 * are drawn without pixelating. Battle animations (art/sprites/) are not touched.
 *
 * The choice is kept in this browser. Any button with data-ff-art="pixel" or data-ff-art="smooth" picks it, and any
 * button with data-ff-art-toggle switches it (its text comes from data-label-pixel / data-label-smooth).
 * window.FFArt: { smooth(), set(on), toggle(), map(src) }.
 */
(function () {
  'use strict';
  var KEY = 'ff-arena-art-v1';
  var SMOOTH = {
    'viking-face-pixel.png': 'smooth/viking-face.jpg',
    'viking-full-body-pixel.png': 'smooth/viking-full-body.jpg',
    'viking-bloodlust-px36.png': 'smooth/viking-bloodlust.jpg',
    'viking-thors-hammer-px36.png': 'smooth/viking-thors-hammer.jpg',
    'viking-axe-throw-px36.png': 'smooth/viking-axe-throw.jpg',
    'viking-berserker-rage-px36.png': 'smooth/viking-berserker-rage.jpg',
    'viking-ignore-pain-px36.png': 'smooth/viking-ignore-pain.jpg',
    'ranger-mark-px36.png': 'smooth/ranger-mark.jpg',
    'ranger-iron-px36.png': 'smooth/ranger-iron.jpg',
    'ranger-fire-px36.png': 'smooth/ranger-fire.jpg',
    'ranger-ice-px36.png': 'smooth/ranger-ice.jpg',
    'ranger-lightning-px36.png': 'smooth/ranger-lightning.jpg',
    'ranger-earth-px36.png': 'smooth/ranger-earth.jpg',
    'ranger-holy-px36.png': 'smooth/ranger-holy.jpg',
    'ranger-demon-px36.png': 'smooth/ranger-demon.jpg',
    'ranger-face-pixel.png': 'smooth/ranger-face.jpg',
    'ranger-barrage-px36.png': 'smooth/ranger-barrage.jpg',
    'ranger-roll-px36.png': 'smooth/ranger-roll.jpg',
    'ranger-boomerang-px36.png': 'smooth/ranger-boomerang.jpg',
    'ranger-passive-px36.png': 'smooth/ranger-passive.jpg',
    'ranger-full-body-pixel.png': 'smooth/ranger-full-body.jpg',
    'garland-face-pixel.png': 'smooth/garland-face.jpg',
    'garland-full-body-pixel.png': 'smooth/garland-full-body.jpg',
    'garland-cyclone-px36.png': 'smooth/garland-cyclone.jpg',
    'garland-soul-of-chaos-px36.png': 'smooth/garland-soul-of-chaos.jpg',
    'garland-chain-impact-px36.png': 'smooth/garland-chain-impact.jpg',
    'garland-cycle-of-battle-px36.png': 'smooth/garland-cycle-of-battle.jpg',
    'garland-twin-blades-px36.png': 'smooth/garland-twin-blades.jpg',
    'garland-blaze-px36.png': 'smooth/garland-blaze.jpg',
    'garland-earthquake-px36.png': 'smooth/garland-earthquake.jpg',
    'garland-thrill-px36.png': 'smooth/garland-thrill.jpg',
    'sora-face-pixel.png': 'smooth/sora-face.jpg',
    'sora-full-body-pixel.png': 'smooth/sora-full-body.jpg',
    'sora-upward-slash-px36.png': 'smooth/sora-upward-slash.jpg',
    'sora-rising-thrust-px36.png': 'smooth/sora-rising-thrust.jpg',
    'sora-downward-slash-px36.png': 'smooth/sora-downward-slash.jpg',
    'sora-ragnarok-px36.png': 'smooth/sora-ragnarok.jpg',
    'sora-fire-px36.png': 'smooth/sora-fire.jpg',
    'sora-thunder-px36.png': 'smooth/sora-thunder.jpg',
    'sora-blizzard-px36.png': 'smooth/sora-blizzard.jpg',
    'sora-sealing-the-keyhole-px36.png': 'smooth/sora-sealing-the-keyhole.jpg',

    'barrett-wallace-face-pixel.png': 'smooth/barrett-wallace-face.jpg',
    'barrett-wallace-full-body-pixel.png': 'smooth/barrett-wallace-full-body.jpg',
    'barrett-wallace-gatling-gun-px36.png': 'smooth/barrett-wallace-gatling-gun.jpg',
    'barrett-wallace-catastrophe-px36.png': 'smooth/barrett-wallace-catastrophe.jpg',
    'barrett-wallace-tetra-disaster-px36.png': 'smooth/barrett-wallace-tetra-disaster.jpg',
    'barrett-wallace-steelskin-px36.png': 'smooth/barrett-wallace-steelskin.jpg',
    'barrett-wallace-limiter-px36.png': 'smooth/barrett-wallace-limiter.jpg',
    'barrett-wallace-lifesaver-px36.png': 'smooth/barrett-wallace-lifesaver.jpg',
    'astos-face-pixel.png': 'smooth/astos-face.jpg',
    'astos-full-body-pixel.png': 'smooth/astos-full-body.jpg',
    'astos-bolt-px36.png': 'smooth/astos-bolt.jpg',
    'astos-slow-px36.png': 'smooth/astos-slow.jpg',
    'astos-fog-px36.png': 'smooth/astos-fog.jpg',
    'astos-reaper-px36.png': 'smooth/astos-reaper.jpg',
    'tiamat-face-pixel.png': 'smooth/tiamat-face.jpg',
    'tiamat-full-body-pixel.png': 'smooth/tiamat-full-body.jpg',
    'tiamat-hydra-strike-px36.png': 'smooth/tiamat-hydra-strike.jpg',
    'tiamat-tri-attack-px36.png': 'smooth/tiamat-tri-attack.jpg',
    'tiamat-poison-gas-px36.png': 'smooth/tiamat-poison-gas.jpg',
    'tiamat-magic-resistance-px36.png': 'smooth/tiamat-magic-resistance.jpg',
    'tiamat-wind-crystal-px36.png': 'smooth/tiamat-wind-crystal.jpg',
    'lich-face-pixel.png': 'smooth/lich-face.jpg',
    'lich-full-body-platform-pixel.png': 'smooth/lich-full-body-platform.jpg',
    'lich-drain-px36.png': 'smooth/lich-drain.jpg',
    'lich-decay-px36.png': 'smooth/lich-decay.jpg',
    'lich-deathfrost-px36.png': 'smooth/lich-deathfrost.jpg',
    'lich-stop-time-px36.png': 'smooth/lich-stop-time.jpg',
    'lich-rotting-earth-px36.png': 'smooth/lich-rotting-earth.jpg',
    'ninja-face-pixel.png': 'smooth/ninja-face.jpg',
    'ninja-full-body-pixel.png': 'smooth/ninja-full-body-moonlight.png',
    'ninja-full-body-moonlight-pixel.png': 'smooth/ninja-full-body-moonlight.png',
    'ninja-moonlight-chunkier-pixel.png': 'smooth/ninja-full-body-moonlight.png',
    'ninja-katana-px36.png': 'smooth/ninja-katana.jpg',
    'ninja-shuriken-px36.png': 'smooth/ninja-shuriken.jpg',
    'ninja-caltrops-px36.png': 'smooth/ninja-caltrops.jpg',
    'ninja-smoke-bomb-px36.png': 'smooth/ninja-smoke-bomb.jpg',
    'ninja-fukiya-px36.png': 'smooth/ninja-fukiya.jpg',
    'ninja-metsubushi-px36.png': 'smooth/ninja-metsubushi.jpg',
    'ninja-kaginawa-px36.png': 'smooth/ninja-kaginawa.jpg',
    'ninja-tools-px36.png': 'smooth/ninja-tools.jpg',
    'master-face-pixel.png': 'smooth/master-face.jpg',
    'master-full-body-v3-pixel.png': 'smooth/master-full-body-v3.jpg',
    'master-reflecting-strike-px36.png': 'smooth/master-reflecting-strike.jpg',
    'master-awakening-breath-px36.png': 'smooth/master-awakening-breath.jpg',
    'master-retaliatory-strikes-px36.png': 'smooth/master-retaliatory-strikes.jpg',
    'master-evasion-guard-px36.png': 'smooth/master-evasion-guard.jpg',
    'knight-face-v2-pixel.png': 'smooth/knight-face-v2.jpg',
    'knight-full-body-pixel.png': 'smooth/knight-full-body.jpg',
    'knight-sword-lunge-px36.png': 'smooth/knight-sword-lunge.jpg',
    'knight-shield-slam-px36.png': 'smooth/knight-shield-slam.jpg',
    'knight-shield-throw-px36.png': 'smooth/knight-shield-throw.jpg',
    'knight-shield-guard-px36.png': 'smooth/knight-shield-guard.jpg',
    'knight-ruse-px36.png': 'smooth/knight-ruse.jpg',
    'piscodemon-face.png': 'smooth/piscodemon-face.jpg',
    'piscodemon-render.png': 'smooth/piscodemon-render.jpg',
    'piscodemon-beam.png': 'smooth/piscodemon-beam.jpg',
    'piscodemon-tentacle.png': 'smooth/piscodemon-tentacle.jpg',
    'piscodemon-slam.png': 'smooth/piscodemon-slam.jpg',
    'piscodemon-shield.png': 'smooth/piscodemon-shield.jpg',
    'piscodemon-mending.png': 'smooth/piscodemon-mending.jpg',
    'warrior-of-light-face-pixel.png': 'smooth/warrior-of-light-face.jpg',
    'warrior-of-light-full-body-pixel.png': 'smooth/warrior-of-light-full-body.jpg',
    'warrior-of-light-wave-px36.png': 'smooth/warrior-of-light-wave.jpg',
    'warrior-of-light-shield-px36.png': 'smooth/warrior-of-light-shield.jpg',
    'warrior-of-light-barrier-px36.png': 'smooth/warrior-of-light-barrier.jpg',
    'warrior-of-light-ultimate-px36.png': 'smooth/warrior-of-light-ultimate.jpg',
    'warrior-of-light-swords-px36.png': 'smooth/warrior-of-light-swords.jpg',
    'soldier-of-light-face-pixel.png': 'smooth/soldier-of-light-face.jpg',
    'soldier-of-light-full-body-pixel.png': 'smooth/soldier-of-light-full-body.jpg',
    'soldier-of-light-wave-px36.png': 'smooth/soldier-of-light-wave.jpg',
    'soldier-of-light-shield-px36.png': 'smooth/soldier-of-light-shield.jpg',
    'soldier-of-light-barrier-px36.png': 'smooth/soldier-of-light-barrier.jpg',
    'soldier-of-light-ultimate-px36.png': 'smooth/soldier-of-light-ultimate.jpg',
    'soldier-of-light-swords-px36.png': 'smooth/soldier-of-light-swords.jpg',
    'black-wizard-face-pixel.png': 'smooth/black-wizard-face.jpg',
    'black-wizard-full-body-pixel.png': 'smooth/black-wizard-full-body.jpg',
    'black-wizard-qake-px36.png': 'smooth/black-wizard-qake.jpg',
    'black-wizard-zap-px36.png': 'smooth/black-wizard-zap.jpg',
    'black-wizard-bane-px36.png': 'smooth/black-wizard-bane.jpg',
    'black-wizard-nuke-px36.png': 'smooth/black-wizard-nuke.jpg',
    'white-wizard-face-pixel.png': 'smooth/white-wizard-face.jpg',
    'white-wizard-full-body-pixel.png': 'smooth/white-wizard-full-body.jpg',
    'white-wizard-focused-holy-px36.png': 'smooth/white-wizard-focused-holy.jpg',
    'white-wizard-guardian-spirit-px36.png': 'smooth/white-wizard-guardian-spirit.jpg',
    'white-wizard-holy-px36.png': 'smooth/white-wizard-holy.jpg',
    'white-wizard-protera-px36.png': 'smooth/white-wizard-protera.jpg',
    // Red Wizard (kito, Dec 30).
    'red-wizard-face-pixel.png': 'smooth/red-wizard-face.jpg',
    'red-wizard-full-body-pixel.png': 'smooth/red-wizard-full-body.jpg',
    'red-wizard-powerful-fire-px36.png': 'smooth/red-wizard-powerful-fire.jpg',
    'red-wizard-thunder-bolt-px36.png': 'smooth/red-wizard-thunder-bolt.jpg',
    'red-wizard-dualcast-px36.png': 'smooth/red-wizard-dualcast.jpg',
    'red-wizard-reflect-px36.png': 'smooth/red-wizard-reflect.jpg',
    'red-wizard-arcane-resonance-px36.png': 'smooth/red-wizard-arcane-resonance.jpg',
    // Warmech (kito, Dec 30).
    'warmech-face-pixel.png': 'smooth/warmech-face.jpg',
    'warmech-full-body-pixel.png': 'smooth/warmech-full-body.jpg',
    'warmech-war-missiles-px36.png': 'smooth/warmech-war-missiles.jpg',
    'warmech-war-lasers-px36.png': 'smooth/warmech-war-lasers.jpg',
    'warmech-nuclear-strike-px36.png': 'smooth/warmech-nuclear-strike.jpg',
    'warmech-war-booster-blowback-px36.png': 'smooth/warmech-war-booster-blowback.jpg',
    'warmech-regenerator-px36.png': 'smooth/warmech-regenerator.jpg',
    'kraken-face-pixel.png': 'smooth/kraken-face.jpg',
    'kraken-full-body-pixel.png': 'smooth/kraken-platform.jpg',
    'kraken-full-body-reframed-pixel.png': 'smooth/kraken-platform.jpg',
    'kraken-platform-pixel.png': 'smooth/kraken-platform.jpg',
    'kraken-tentacle-slam-px36.png': 'smooth/kraken-tentacle-slam.jpg',
    'kraken-waterga-px36.png': 'smooth/kraken-waterga.jpg',
    'kraken-tentacle-counter-px36.png': 'smooth/kraken-tentacle-counter.jpg',
    'kraken-ink-defense-px36.png': 'smooth/kraken-ink-defense.jpg',
    'kraken-ink-supremacy-px36.png': 'smooth/kraken-ink-supremacy.jpg',
    'marlith-face-pixel.png': 'smooth/marlith-face.jpg',
    'marlith-angry-face-pixel.png': 'smooth/marlith-angry-face.jpg',
    'marlith-full-body-platform-pixel.png': 'smooth/marlith-full-body-platform.jpg',
    'marlith-sword-slash-px36.png': 'smooth/marlith-sword-slash.jpg',
    'marlith-coil-px36.png': 'smooth/marlith-coil.jpg',
    'marlith-flame-sword-px36.png': 'smooth/marlith-flame-sword.jpg',
    'marlith-slither-away-px36.png': 'smooth/marlith-slither-away.jpg',
    'marlith-wrath-of-a-snake-px36.png': 'smooth/marlith-wrath-of-a-snake.jpg',
    'warrior-face-v2-pixel.png': 'smooth/warrior-face.jpg',
    'warrior-sword-slash-v2-px36.png': 'smooth/warrior-sword-slash.jpg',
    'warrior-sword-stab-v2-px36.png': 'smooth/warrior-sword-stab.jpg',
    'warrior-dual-wield-v2-px36.png': 'smooth/warrior-dual-wield.jpg',
    'warrior-sword-parry-v2-px36.png': 'smooth/warrior-sword-parry.jpg',
    'warrior-render-pixel.png': 'smooth/warrior-render.jpg',
    'warrior-render-fine-pixel.png': 'smooth/warrior-render.jpg',
    'monk-face-v2-pixel.png': 'smooth/monk-face.jpg',
    'monk-combo-v2-px36.png': 'smooth/monk-combo.jpg',
    'monk-punch-v2-px36.png': 'smooth/monk-punch.jpg',
    'monk-strong-uppercut-v2-px36.png': 'smooth/monk-strong-uppercut.jpg',
    'monk-flurry-of-punches-v2-px36.png': 'smooth/monk-flurry-of-punches.jpg',
    'monk-evasive-dodge-v2-px36.png': 'smooth/monk-evasive-dodge.jpg',
    'black-mage-face-v2-pixel.png': 'smooth/black-mage-face.jpg',
    'black-mage-spellbook-v2-px36.png': 'smooth/black-mage-spellbook.jpg',
    'black-mage-fire-v2-px36.png': 'smooth/black-mage-fire.jpg',
    'black-mage-ice-v2-px36.png': 'smooth/black-mage-ice.jpg',
    'black-mage-thunder-v2-px36.png': 'smooth/black-mage-thunder.jpg',
    'black-mage-sleep-v2-px36.png': 'smooth/black-mage-sleep.jpg',
    'white-mage-face-v2-pixel.png': 'smooth/white-mage-face.jpg',
    'white-mage-silence-v2-px36.png': 'smooth/white-mage-silence.jpg',
    'white-mage-regen-v2-px36.png': 'smooth/white-mage-regen.jpg',
    'white-mage-life-v2-px36.png': 'smooth/white-mage-life.jpg',
    'white-mage-blink-v2-px36.png': 'smooth/white-mage-blink.jpg',
    'vampire-lord-face-v2-pixel.png': 'smooth/vampire-lord-face.jpg',
    'vampire-lord-vampire-claw-v2-px36.png': 'smooth/vampire-lord-vampire-claw.jpg',
    'vampire-lord-gaze-v2-px36.png': 'smooth/vampire-lord-gaze.jpg',
    'vampire-lord-vampire-bite-v2-px36.png': 'smooth/vampire-lord-vampire-bite.jpg',
    'vampire-lord-flee-v2-px36.png': 'smooth/vampire-lord-flee.jpg',
    'vampire-lord-swarm-of-bats-v2-px36.png': 'smooth/vampire-lord-swarm-of-bats.jpg',
    'red-mage-face-v2-pixel.png': 'smooth/red-mage-face.jpg',
    'red-mage-sword-slice-v2-px36.png': 'smooth/red-mage-sword-slice.jpg',
    'red-mage-fira-v2-px36.png': 'smooth/red-mage-fira.jpg',
    'red-mage-thundera-v2-px36.png': 'smooth/red-mage-thundera.jpg',
    'red-mage-blizzard-v2-px36.png': 'smooth/red-mage-blizzard.jpg',
    'red-mage-temper-v2-px36.png': 'smooth/red-mage-temper.jpg',
    'red-mage-haste-v2-px36.png': 'smooth/red-mage-haste.jpg',
    'red-mage-jack-of-all-trades-v2-px36.png': 'smooth/red-mage-jack-of-all-trades.jpg',
    'thief-face-v2-pixel.png': 'smooth/thief-face.jpg',
    'thief-dagger-stab-v2-px36.png': 'smooth/thief-dagger-stab.jpg',
    'thief-pickpocket-v2-px36.png': 'smooth/thief-pickpocket.jpg',
    'thief-gloves-v2-px36.png': 'smooth/thief-gloves.jpg',
    'thief-backflip-v2-px36.png': 'smooth/thief-backflip.jpg',
    'thief-luck-v2-px36.png': 'smooth/thief-luck.jpg',
    'black-mage-chibi-v2-pixel.png': 'smooth/black-mage-full-body.jpg',
    'monk-body-v2-pixel.png': 'smooth/monk-full-body.jpg',
    'vampire-lord-full-body-v2-pixel.png': 'smooth/vampire-lord-full-body.jpg',
    'white-mage-full-body-v2-pixel.png': 'smooth/white-mage-full-body.jpg',
    'red-mage-full-body-v2-pixel.png': 'smooth/red-mage-full-body.jpg',
    'thief-full-body-hair-v2-pixel.png': 'smooth/thief-full-body.jpg',
    'rank-hats/adventurer.png': 'smooth/rank-hats/adventurer.png',
    'rank-hats/black-mage.png': 'smooth/rank-hats/black-mage.png',
    'rank-hats/crystal-sovereign.png': 'smooth/rank-hats/crystal-sovereign.png',
    'rank-hats/dark-knight.png': 'smooth/rank-hats/dark-knight.png',
    'rank-hats/dragoon.png': 'smooth/rank-hats/dragoon.png',
    'rank-hats/holy-paladin.png': 'smooth/rank-hats/holy-paladin.png',
    'rank-hats/red-mage.png': 'smooth/rank-hats/red-mage.png',
    'rank-hats/samurai.png': 'smooth/rank-hats/samurai.png',
    'rank-hats/summoner.png': 'smooth/rank-hats/summoner.png',
    'rank-hats/thief.png': 'smooth/rank-hats/thief.png',
    'rank-hats/white-mage.png': 'smooth/rank-hats/white-mage.png'
  };
  var STATIC = /^(?:(?:https?:\/\/[^/]+)?\/(?:final-)?fantasy-arena\/|(?:\.\/)?)art\/([^?#]+)/;
  var SKIP = '.ff-ed-preview, .ff-maker-pic img';

  var on = false;
  try { on = localStorage.getItem(KEY) === 'smooth'; } catch (e) { /* private mode */ }

  // A face uploaded on the Characters & Skills page: the editor makes its pixel copy, and the character keeps the
  // uploaded picture as portraitSmooth (character-edits.js). Found through the roster, so saved edits need no list here.
  var EDITOR = /editor\/art\/[a-f0-9]{24}\.(?:png|jpg|webp|gif)/;
  function uploadedSmooth(src) {
    var m = EDITOR.exec(src || '');
    var roster = m && window.FFArenaRoster && window.FFArenaRoster.roster;
    if (!roster) return null;
    for (var i = 0; i < roster.length; i++) {
      var f = roster[i];
      if (f && f.portraitSmooth && f.portrait === m[0]) return src.slice(0, m.index) + f.portraitSmooth + src.slice(m.index + m[0].length);
    }
    return null;
  }

  // The smooth copy for a picture's src, or null when it has none.
  function map(src) {
    var m = STATIC.exec(src || '');
    if (!m || !SMOOTH[m[1]]) return uploadedSmooth(src);
    return src.slice(0, m.index) + src.slice(m.index).replace(/art\/[^?#]+/, 'art/' + SMOOTH[m[1]]);
  }
  // Pictures from outside the arena's own art folder (the editor and the Character Maker): kito's own art, drawn smooth.
  function uploaded(src) {
    return !!src && !STATIC.test(src) && !/^data:image\/svg|\.svg(\?|#|$)/i.test(src) && !/\/sprites\//.test(src);
  }

  function fix(img) {
    if (!img || img.tagName !== 'IMG' || (img.matches && img.matches(SKIP))) return;
    var src = img.getAttribute('src');
    if (!src) return;
    if (on) {
      var smooth = map(src);
      if (smooth) { img.setAttribute('data-ff-pixel-src', src); img.setAttribute('src', smooth); img.classList.add('ff-art-smooth'); }
      else if (src === img.getAttribute('data-ff-smooth-src')) img.classList.add('ff-art-smooth');
      else if (uploaded(src)) img.classList.add('ff-art-smooth');
      else img.classList.remove('ff-art-smooth');
      if (smooth) img.setAttribute('data-ff-smooth-src', smooth);
    } else {
      var pixel = img.getAttribute('data-ff-pixel-src');
      if (pixel && src === img.getAttribute('data-ff-smooth-src')) img.setAttribute('src', pixel);
      img.removeAttribute('data-ff-pixel-src'); img.removeAttribute('data-ff-smooth-src');
      img.classList.remove('ff-art-smooth');
    }
  }
  function fixAll(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === 'IMG') fix(root);
    var imgs = root.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) fix(imgs[i]);
  }

  // Watches for pictures being added or changed anywhere on the page.
  var observer = new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      if (r.type === 'attributes') fix(r.target);
      else for (var j = 0; j < r.addedNodes.length; j++) if (r.addedNodes[j].nodeType === 1) fixAll(r.addedNodes[j]);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });

  var style = document.createElement('style');
  style.textContent = 'html img.ff-art-smooth { image-rendering: auto !important; }';
  document.documentElement.appendChild(style);

  function syncButtons() {
    document.documentElement.classList.toggle('ff-smooth-art', on);
    var picks = document.querySelectorAll('[data-ff-art]');
    for (var i = 0; i < picks.length; i++) picks[i].setAttribute('aria-pressed', String((picks[i].getAttribute('data-ff-art') === 'smooth') === on));
    var toggles = document.querySelectorAll('[data-ff-art-toggle]');
    for (var j = 0; j < toggles.length; j++) {
      var t = toggles[j];
      t.textContent = on ? (t.getAttribute('data-label-smooth') || 'Pixel Art') : (t.getAttribute('data-label-pixel') || 'Smooth Art');
      t.title = on ? 'Character art is smooth: press for the pixel look' : 'Character art has the pixel look: press for smooth art';
    }
  }
  function set(next) {
    on = !!next;
    try { localStorage.setItem(KEY, on ? 'smooth' : 'pixel'); } catch (e) { /* private mode: kept until the page closes */ }
    observer.takeRecords();
    fixAll(document);
    syncButtons();
    try { window.dispatchEvent(new CustomEvent('ff-art-change', { detail: { smooth: on } })); } catch (e) { /* old browser */ }
  }

  document.addEventListener('click', function (event) {
    var pick = event.target.closest && event.target.closest('[data-ff-art], [data-ff-art-toggle]');
    if (!pick) return;
    if (pick.hasAttribute('data-ff-art-toggle')) set(!on);
    else set(pick.getAttribute('data-ff-art') === 'smooth');
    var menu = pick.closest('dialog#pb-menu');
    if (menu && menu.open) menu.close();
  });
  function start() { fixAll(document); syncButtons(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.FFArt = { smooth: function () { return on; }, set: set, toggle: function () { set(!on); }, map: map };
}());
