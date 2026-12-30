'use strict';

/* Final Fantasy Arena music (kito's tracks, Dec 26): "Moonwell Sanctuary" loops on character select and
 * kito's battle scene track loops in battle (Dec 29, in place of "Those Who Fight"), and the Dissidia victory fanfare
 * and defeat fanfare loop on the end screen when you win or lose a match (Dec 29). Each starts from the top when its screen opens. Every [data-ff-sound] box on the
 * page (the music row of the sound box on character select and in the battle's Selected Move box; the sounds row below it
 * is sfx.js's) has a mute button and a volume bar, kept in
 * step with each other; the choice is kept in this browser. Browsers only start sound after the player touches the
 * page, so the music starts on the first tap or key. The volume goes through Web Audio where the browser has it,
 * because iPhones ignore an audio element's own volume. */
(() => {
  const KEY = 'ff-arena-music-v1';
  const TRACKS = { select: 'audio/moonwell-sanctuary.mp3', battle: 'audio/battle-scene.mp3', victory: 'audio/victory-fanfare.mp3', defeat: 'audio/defeat-fanfare.mp3' };
  const DEFAULT_VOLUME = 50;

  const settings = { volume: DEFAULT_VOLUME, muted: false };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (Number.isFinite(saved.volume)) settings.volume = Math.max(0, Math.min(100, Math.round(saved.volume)));
    if (typeof saved.muted === 'boolean') settings.muted = saved.muted;
  } catch { /* private mode or a broken value: keep the defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } };

  const players = {};
  for (const [scene, src] of Object.entries(TRACKS)) {
    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'none';
    audio.src = src;
    audio.volume = settings.muted ? 0 : settings.volume / 100;
    players[scene] = audio;
  }

  let scene = 'select';
  let context = null;
  let gain = null;
  let cinematicPlayer = null;
  let started = false; // the player has touched the page, so the browser lets it play
  const silent = () => settings.muted || settings.volume === 0;

  // Web Audio, made on the first touch (browsers only allow it then). Without it, each element's own volume is used.
  function route() {
    if (context) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
      context = new AudioContext();
      gain = context.createGain();
      gain.connect(context.destination);
      for (const audio of Object.values(players)) context.createMediaElementSource(audio).connect(gain);
    } catch { context = null; gain = null; }
  }

  function apply() {
    const level = silent() ? 0 : settings.volume / 100;
    if (gain) gain.gain.value = level;
    for (const [name, audio] of Object.entries(players)) {
      audio.volume = gain ? 1 : level;
      audio.muted = silent();
      if (name !== scene && !audio.paused) audio.pause();
    }
    if (cinematicPlayer) {
      cinematicPlayer.muted = silent();
      cinematicPlayer.volume = gain ? 1 : level;
      players[scene].pause();
      return;
    }
    const current = players[scene];
    if (!started || document.hidden || silent()) { current.pause(); return; }
    if (context && context.state !== 'running') context.resume().catch(() => {});
    if (current.paused) current.play().catch(() => {});
  }

  function draw() {
    for (const box of document.querySelectorAll('[data-ff-sound]')) {
      const button = box.querySelector('.ff-sound-mute');
      const bar = box.querySelector('.ff-sound-volume');
      const label = box.querySelector('.ff-sound-level');
      const off = silent();
      box.classList.toggle('is-muted', off);
      box.style.setProperty('--level', `${off ? 0 : settings.volume}%`);
      if (button) {
        button.setAttribute('aria-pressed', String(off));
        // The music's own button; the sounds have theirs on the row below (sfx.js).
        button.setAttribute('aria-label', off ? 'Turn music on' : 'Mute music');
        button.title = off ? 'Music off: press to turn it on' : 'Music on: press to mute';
      }
      if (bar && document.activeElement !== bar) bar.value = String(settings.volume);
      if (bar) bar.setAttribute('aria-valuetext', off ? `Muted (${settings.volume}%)` : `${settings.volume}%`);
      if (label) label.textContent = off ? 'OFF' : `${settings.volume}%`;
    }
  }

  function update() { save(); draw(); apply(); }

  function start() {
    started = true;
    route();
    apply();
  }

  // app.js calls this when a battle starts ('battle'), when you win or lose it ('victory', 'defeat') and when you go
  // back to character select ('select').
  function play(next) {
    if (!players[next] || next === scene) return;
    // Fetch the victory and defeat music during the battle, so the end screen doesn't wait for it.
    if (next === 'battle') for (const end of ['victory', 'defeat']) if (players[end]) players[end].preload = 'auto';
    players[scene].pause();
    scene = next;
    try { players[scene].currentTime = 0; } catch { /* not loaded yet: it starts at the top anyway */ }
    apply();
  }

  const routed = new WeakSet();
  function cinematic(media) {
    if (context && gain && !routed.has(media)) {
      try { context.createMediaElementSource(media).connect(gain); routed.add(media); } catch { /* fall back to the media volume */ }
    }
    cinematicPlayer = media;
    apply();
    return () => {
      if (cinematicPlayer !== media) return;
      cinematicPlayer = null;
      apply();
    };
  }

  function wire(box) {
    const button = box.querySelector('.ff-sound-mute');
    const bar = box.querySelector('.ff-sound-volume');
    button?.addEventListener('click', () => {
      // Turning it on from 0 brings it back to a level you can hear.
      if (silent()) { settings.muted = false; if (!settings.volume) settings.volume = DEFAULT_VOLUME; }
      else settings.muted = true;
      started = true; route();
      update();
    });
    bar?.addEventListener('input', () => {
      settings.volume = Math.max(0, Math.min(100, Math.round(Number(bar.value) || 0)));
      // Moving the bar turns the music back on.
      if (settings.volume > 0) settings.muted = false;
      started = true; route();
      update();
    });
    bar?.addEventListener('change', draw);
  }

  function init() {
    document.querySelectorAll('[data-ff-sound]').forEach(wire);
    draw();
    // Try again on later gestures if the browser blocked the earlier attempt. The controls handle their own input.
    const first = event => {
      if (event.target instanceof Element && event.target.closest('[data-ff-sound]')) return;
      start();
    };
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend']) document.addEventListener(type, first, { capture: true, passive: true });
    // Pause while the page is hidden (another tab, or the phone's home screen) and carry on when it is back.
    document.addEventListener('visibilitychange', apply);
    // Some browsers allow sound straight away (a site you play often); try it, and fall back to the first touch.
    if (!silent()) players[scene].play().then(() => { started = true; apply(); }, () => {});
  }

  window.FFArenaMusic = { settings, players, play, start, cinematic, refresh: draw, scene: () => scene };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
