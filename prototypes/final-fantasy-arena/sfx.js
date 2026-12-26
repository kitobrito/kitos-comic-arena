'use strict';

/* Final Fantasy Arena UI sounds (kito's Final Fantasy I sound pack, Dec 26). They follow the music's mute button and
 * volume bar (music.js), so one setting covers both. Each sound is a file in audio/sfx/, named for what it does; the
 * pack's own label for it is beside it below, so any of them can be swapped for another file from the pack.
 *
 * Most presses are worked out here from the button pressed (a tap is the cursor sound, CANCEL the cancel sound, and so
 * on). app.js asks for the ones only it knows about, like a skill you can't use or a team that's full, by calling
 * FFArenaSfx.play(name). One press plays one sound: when several ask at once, the most specific wins. */
(() => {
  const SOUNDS = {
    // name:            [file,                    loudness, rank]   pack label (file in the pack)
    cursor:             ['cursor',                0.55, 1],         // cursor (000_se00)
    windowOpen:         ['window-open',           0.6,  2],         // window opens (000_se07)
    windowClose:        ['window-close',          0.6,  2],         // window closes (000_se09)
    confirm:            ['confirm',               0.55, 3],         // decide (000_se01)
    cancel:             ['cancel',                0.55, 3],         // cancel (000_se08)
    deny:               ['deny',                  0.6,  4],         // can't select (000_se02)
    addToTeam:          ['add-to-team',           0.7,  4],         // equip (000_se10)
    removeFromTeam:     ['remove-from-team',      0.7,  4],         // unequip (000_se11)
    exchange:           ['exchange',              0.7,  4],         // cash register (002_se00)
    surrender:          ['surrender',             0.75, 4],         // party runs away (108_se00)
    battleStart:        ['battle-start',          0.7,  5],         // encounter (000_se05)
    yourTurn:           ['your-turn',             0.5,  5],         // "!" (000_se24)
    victory:            ['victory',               0.8,  5],         // crystal shines (004_se04)
    defeat:             ['defeat',                0.75, 5],         // character falls (108_se28)
    missionComplete:    ['mission-complete',      0.8,  5],         // item get (000_se04)
  };
  const FOLDER = 'audio/sfx/';
  const VERSION = 1;

  const music = () => window.FFArenaMusic?.settings || { volume: 50, muted: false };
  const silent = () => { const s = music(); return Boolean(s.muted) || !s.volume; };

  // Web Audio plays short sounds straight away. Made at once (it waits, quiet, until the first touch) so the sounds
  // are ready by the time anyone presses anything.
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  let context = null;
  try { context = AudioContext ? new AudioContext() : null; } catch { context = null; }
  const buffers = {};
  const fallback = {}; // without Web Audio: plain audio elements
  for (const [name, [file]] of Object.entries(SOUNDS)) {
    const src = `${FOLDER}${file}.mp3?v=${VERSION}`;
    if (context) {
      fetch(src).then(response => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status))))
        .then(bytes => new Promise((resolve, reject) => context.decodeAudioData(bytes, resolve, reject)))
        .then(buffer => { buffers[name] = buffer; }, () => {});
    } else {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = src;
      fallback[name] = audio;
    }
  }

  const played = {}; // when each sound last played (ms), so two at once don't stack
  let lastAt = 0;
  const history = []; // the last sounds played, newest last (for checking the page)

  function playNow(name) {
    const sound = SOUNDS[name];
    if (!sound || silent()) return;
    const level = Math.min(1, (music().volume / 100) * sound[1]);
    const now = performance.now();
    // The "your turn" ping waits out the battle start sound instead of playing on top of it.
    if (name === 'yourTurn' && now - (played.battleStart || -1e9) < 2600) return;
    played[name] = now;
    lastAt = now;
    history.push(name); if (history.length > 30) history.shift();
    if (context) {
      if (context.state !== 'running') context.resume().catch(() => {});
      const buffer = buffers[name];
      if (!buffer) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = level;
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
    } else if (fallback[name]) {
      const audio = fallback[name].cloneNode();
      audio.volume = level;
      audio.play().catch(() => {});
    }
  }

  // Everything asked for during one press is gathered, and the most specific sound plays once the press is handled.
  let pending = null;
  function request(name, delay = 0) {
    if (!SOUNDS[name]) return;
    if (delay > 0) { setTimeout(() => request(name), delay); return; }
    const rank = SOUNDS[name][2];
    if (!pending) { pending = { name, rank }; setTimeout(flush, 0); }
    else if (rank >= pending.rank) pending = { name, rank };
  }
  function flush() {
    const next = pending;
    pending = null;
    if (next) playNow(next.name);
  }

  // ---- Which sound a press makes ------------------------------------------------------------------
  const CONFIRM = '#start, #ready, #pb-confirm, #pay-ok, #exchange-ok, #surrender-ok, #handoff-ok, #end-continue';
  const CANCEL = '#queue-cancel, #pay-cancel, #surrender-cancel, .pb-recent-back, .ff-queued.filled, .pb-slot.is-queued';
  const CLOSE = 'dialog [data-close], #exchange-close';
  const PRESSABLE = 'button, [role="button"], [role="option"], [tabindex], .ff-card';

  function soundFor(target) {
    if (!(target instanceof Element)) return null;
    const pressed = target.closest(PRESSABLE);
    if (!pressed) return null;
    // Links leave the page before a sound could play; the music box makes its own (below).
    if (pressed.closest('a[href]')) return null;
    if (pressed.closest('[data-ff-sound]')) return pressed.matches('.ff-sound-mute') ? 'cursor' : null;
    if (pressed.matches(CONFIRM)) return 'confirm';
    if (pressed.matches(CANCEL)) return 'cancel';
    if (pressed.matches(CLOSE)) return 'windowClose';
    return 'cursor';
  }

  function init() {
    // Every press: the sound for that button (a more specific one from app.js can take its place).
    document.addEventListener('click', event => {
      const name = soundFor(event.target);
      if (name) request(name);
    }, { capture: true });
    // A button that's greyed out can't be pressed: it gets the "can't do that" sound.
    document.addEventListener('pointerdown', event => {
      const button = event.target instanceof Element && event.target.closest('button:disabled');
      if (button && !button.closest('[data-ff-sound]')) request('deny');
    }, { capture: true });
    // Moving the volume bar plays a tap at the new level, so you can hear how loud it is.
    document.addEventListener('change', event => {
      if (event.target instanceof Element && event.target.matches('[data-ff-sound] .ff-sound-volume')) request('cursor');
    });
    // The first touch lets the browser play sound.
    const wake = () => { if (context && context.state !== 'running') context.resume().catch(() => {}); };
    for (const type of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(type, wake, { capture: true, passive: true });
    // Windows (Missions, News, the battle menu, Surrender? and the others) make a sound when they open and close.
    // Closing by a button that already made its sound (OK, CANCEL, CLOSE) doesn't add another.
    for (const dialog of document.querySelectorAll('dialog')) {
      dialog.addEventListener('close', () => { if (!pending && performance.now() - lastAt > 300) request('windowClose'); });
    }
  }

  if (window.HTMLDialogElement?.prototype?.showModal) {
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () {
      if (!this.open) request('windowOpen');
      return showModal.apply(this, arguments);
    };
  }

  window.FFArenaSfx = { play: request, sounds: SOUNDS, history, loaded: () => Object.keys(context ? buffers : fallback) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
