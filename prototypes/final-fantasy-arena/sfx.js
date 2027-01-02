'use strict';

/* Final Fantasy Arena UI sounds (kito's Final Fantasy I sound pack, Dec 26). They have their own mute button and volume
 * bar, the sounds row ([data-ff-sfx]) under the music's in each sound box, so the music can be off with the sounds on
 * and the other way round (kito, Dec 26: "Split them"). The choice is kept in this browser. Each sound is a file in audio/sfx/, named for what it does; the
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

  // Skill sounds (kito, Dec 26: "add sounds to the skills it has in the pack"). Each skill plays a sound from the pack
  // as it's used; the files in audio/sfx/skills are named for the pack's label. A skill not listed here (a character
  // from the Character Maker, say) plays the sound for its damage class.
  const SKILL_FOLDER = 'audio/sfx/skills/';
  const SKILL_SOUNDS = {
    'viking-bloodlust': 'big-hit',
    'viking-thors-hammer': 'thundara',
    'viking-axe-throw': 'small-slash',
    'viking-berserker-rage': 'strength-up',
    'ranger-aimed-arrow': 'hit',
    'ranger-barrage': 'big-hit',
    'ranger-mark': 'strength-up',
    'ranger-roll': 'haste',
    'sora-upward-slash': 'hit',
    'sora-rising-thrust': 'hit',
    'sora-downward-slash': 'big-hit',
    'sora-ragnarok': 'big-hit',
    'sora-fire': 'fira',
    'sora-thunder': 'thundara',
    'sora-blizzard': 'blizzara',
    'sora-sealing-the-keyhole': 'big-hit',
    'barrett-wallace-gatling-gun': 'rapid-hits',
    'barrett-wallace-catastrophe': 'big-hit',
    'barrett-wallace-steelskin': 'shield-guard',
    'barrett-wallace-lifesaver': 'big-hit',
    'warrior-sword-slash': 'big-slash',            // big slash (100_se09)
    'warrior-sword-stab': 'stab',                  // stab and strike (107_se09)
    'warrior-dual-wield-mode': 'equip',            // equip (000_se10)
    'warrior-sword-parry': 'shield-guard',         // shield guard (108_se04)
    'monk-punch': 'hit',                           // medium hit (100_se04)
    'monk-strong-uppercut': 'big-hit',             // big hit (100_se05)
    'monk-flurry-of-punches': 'rapid-hits',        // rapid hits (100_se17)
    'monk-evasive-dodge': 'cloak-guard',           // cloak guard (108_se11)
    'thief-dagger-stab': 'knife-slash',            // knife slash (100_se07)
    'thief-pickpocket': 'item-get',                // item get (000_se04)
    'thief-mug': 'item-get',                       // Mug: Pickpocket's sound (kito: same as Pickpocket)
    'thief-gloves': 'equip',                       // equip (000_se10)
    'thief-backflip': 'run-away',                  // running away (200_se09)
    'red-mage-sword-slice': 'small-slash',         // small slash (100_se08)
    'red-mage-fira': 'fira',                       // Fira (105_se01)
    'red-mage-thundera': 'thundara',               // Thundara (105_se04)
    'red-mage-blizzard': 'blizzara',               // Blizzara (105_se07), as it hits the whole team
    'red-mage-cure': 'cure',                       // Cure (103_se00)
    'red-mage-temper': 'strength-up',              // Temper (106_se03)
    'red-mage-haste': 'haste',                     // Haste (106_se05)
    'white-mage-silence': 'silence',               // Silence (104_se07)
    'white-mage-regen': 'heal',                    // Heal, the party heal (103_se04)
    'white-mage-life': 'life',                     // Life (103_se11)
    'white-mage-blink': 'blink',                   // Blink (104_se05)
    'black-mage-fire': 'fire',                     // Fire (105_se00)
    'black-mage-ice': 'blizzard',                  // Blizzard (105_se06)
    'black-mage-thunder': 'thunder',               // Thunder (105_se03)
    'black-mage-sleep': 'sleep',                   // Sleep (105_se09)
    'vampire-lord-vampire-claw': 'big-claw',       // big claw (107_se03)
    'vampire-lord-gaze': 'paralyzing-gaze',        // paralyzing gaze (107_se14)
    'vampire-lord-vampire-bite': 'fang',           // fang (107_se04)
    'vampire-lord-flee': 'enemy-runs-away',        // enemy runs away (108_se02)
    'tiamat-tempest-breath': 'mind-blast',
    'tiamat-voltaic-fangs': 'thundara',
    'tiamat-venomous-breath': 'poison-gas',
    'tiamat-arcane-carapace': 'shield-guard',
    'tiamat-sixfold-instinct': 'big-claw',
    'lich-drain': 'black-magic',                  // black magic chant (100_se00)
    'lich-decay': 'poison-gas',                   // poison gas damage (107_se25)
    'lich-deathfrost': 'blizzara',                // Blizzara (105_se07)
    'lich-stop-time': 'paralyzing-gaze',          // paralyzing gaze (107_se14)
    'lich-rotting-earth': 'poison-gas',           // poison gas damage (107_se25)
    'marlith-sword-slash': 'big-slash',           // big slash (100_se09)
    'marlith-coil': 'rapid-hits',                 // rapid hits (100_se17), the squeeze
    'marlith-flame-sword': 'fira',                // Fira (105_se01)
    'marlith-slither-away': 'run-away',           // running away (200_se09)
    'marlith-wrath-of-a-snake': 'strength-up',    // Temper (106_se03), as a sword stack lands
    'kraken-tentacle-slam': 'big-hit',            // big hit (100_se05)
    'kraken-waterga': 'blizzara',                 // Blizzara (105_se07), a wave over the whole team
    'kraken-tentacle-counter': 'shield-guard',    // shield guard (108_se04)
    'kraken-ink-defense': 'cloak-guard',          // cloak guard (108_se11)
    'kraken-ink-supremacy': 'poison-gas',         // poison gas (107_se25), as the ink lands
    'vampire-lord-swarm-of-bats': 'bats',          // turning into bats (023_se00), first 3 seconds
    'ninja-katana': 'big-slash',                  // big slash (100_se09)
    'ninja-shuriken': 'knife-slash',              // knife slash (100_se07), the stars flying
    'ninja-fukiya': 'poison-gas',                 // poison gas damage (107_se25), the poison dart
    'ninja-caltrops': 'stab',                     // stab and strike (107_se09), spikes on the ground
    'ninja-metsubushi': 'fire',                   // Fire (105_se00), the eggshell bursting into embers
    'ninja-kaginawa': 'run-away',                 // running away (200_se09), up the rope
    'ninja-smoke-bomb': 'cloak-guard',            // cloak guard (108_se11), into the smoke
    'master-reflecting-strike': 'big-hit',        // big hit (100_se05), the palm strike
    'master-awakening-breath': 'strength-up',     // strength up, the blue aura rising
    'master-retaliatory-strikes': 'shield-guard', // shield guard, the barrier of palms
    'master-evasion-guard': 'cloak-guard',        // cloak guard (108_se11), turning the blow aside
    'knight-sword-lunge': 'big-slash',            // big slash (100_se09), the lunge
    'knight-shield-slam': 'big-hit',              // big hit (100_se05), the shield bash
    'knight-shield-throw': 'knife-slash',         // knife slash (100_se07), the shield spinning through the air
    'knight-shield-guard': 'shield-guard',        // shield guard (108_se04), the dome
    'soldier-of-light-wave': 'white-magic',
    'soldier-of-light-shield': 'shield-guard',
    'soldier-of-light-barrier': 'white-magic',
    'soldier-of-light-ultimate': 'cloak-guard',
    'black-wizard-qake': 'big-hit',               // big hit (100_se05), the ground splitting
    'black-wizard-zap': 'thundara',               // Thundara, the lightning ball
    'black-wizard-bane': 'poison-gas',            // poison gas (107_se25), the cloud
    'astos-bolt': 'thundara',
    'astos-slow': 'paralyzing-gaze',
    'astos-fog': 'poison-gas',
    'astos-reaper': 'knife-slash',
    'black-wizard-nuke': 'fira',                  // Fira, the blast
    'white-wizard-focused-holy': 'silence',       // the White Mage's Silence (104_se07), the orb of holy light
    'white-wizard-guardian-spirit': 'life',       // Life (103_se11), the angel appearing
    'white-wizard-holy': 'heal',                  // Heal (103_se04), the holy nova
    'white-wizard-protera': 'shield-guard',       // shield guard (108_se04), the barrier
    'warmech-war-missiles': 'knife-slash',        // knife slash (100_se07), the missiles streaking away
    'warmech-war-lasers': 'thundara',             // Thundara, the twin lasers crackling
    'warmech-nuclear-strike': 'big-hit',          // big hit (100_se05), the launch
    'warmech-war-booster-blowback': 'fira',       // Fira (105_se01), the boosters' blast
    'warmech-regenerator': 'heal',                // Heal (103_se04), his self repair
    'red-wizard-powerful-fire': 'fira',           // Fira (105_se01), the blue fireball
    'red-wizard-thunder-bolt': 'thundara',        // Thundara, the black and white lightning
    'red-wizard-dualcast': 'black-magic',         // black magic chant (100_se00), the fire beam
    'red-wizard-reflect': 'shield-guard',         // shield guard (108_se04), the mirror
    'red-wizard-arcane-resonance': 'mind-blast',  // the soulflame blast at 3 stacks
  };
  const CLASS_SOUNDS = {
    Physical: 'small-hit',                         // small hit (100_se03)
    Magical: 'black-magic',                        // black magic chant (100_se00)
    Affliction: 'poison-gas',                      // poison gas damage (107_se25)
    Mental: 'mind-blast',                          // mind blast (107_se24)
    Tactical: 'white-magic',                       // white magic chant (100_se01)
  };
  const SKILL_LOUDNESS = 0.7;

  // The sounds' own setting. Someone who had muted everything before the split starts with the sounds muted too.
  const KEY = 'ff-arena-sfx-v1';
  const DEFAULT_VOLUME = 50;
  const settings = { volume: DEFAULT_VOLUME, muted: false };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem('ff-arena-music-v1') || '{}');
    if (Number.isFinite(saved.volume)) settings.volume = Math.max(0, Math.min(100, Math.round(saved.volume)));
    if (typeof saved.muted === 'boolean') settings.muted = saved.muted;
  } catch { /* private mode or a broken value: keep the defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } };
  const silent = () => settings.muted || !settings.volume;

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
    const level = Math.min(1, (settings.volume / 100) * sound[1]);
    const now = performance.now();
    // The "your turn" ping waits out the battle start sound instead of playing on top of it.
    if (name === 'yourTurn' && now - (played.battleStart || -1e9) < 2600) return;
    played[name] = now;
    lastAt = now;
    history.push(name); if (history.length > 30) history.shift();
    if (context) playBuffer(buffers[name], level);
    else if (fallback[name]) playElement(fallback[name], level);
  }
  function playBuffer(buffer, level) {
    if (context.state !== 'running') context.resume().catch(() => {});
    if (!buffer) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = level;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.start();
  }
  function playElement(audio, level) {
    const copy = audio.cloneNode();
    copy.volume = level;
    copy.play().catch(() => {});
  }

  // ---- Skill sounds -----------------------------------------------------------------------------------
  // Existing matches can retain retired fighters or older versions of their skills.
  const LEGACY_SKILL_SOUNDS = {
    'tiamat-hydra-strike': 'big-claw',
    'tiamat-tri-attack': 'thundara',
    'tiamat-poison-gas': 'poison-gas',
    'tiamat-magic-resistance': 'shield-guard',
    'tiamat-wind-crystal': 'mind-blast',
  };
  const ENCOUNTER_SKILL_SOUNDS = {
    'piscodemon-beam': 'black-magic', 'piscodemon-tentacle': 'big-claw', 'piscodemon-slam': 'big-hit',
    'piscodemon-shield': 'shield-guard', 'piscodemon-mending': 'heal',
  };
  const skillFile = skill => ENCOUNTER_SKILL_SOUNDS[skill?.id] || SKILL_SOUNDS[skill?.id] || LEGACY_SKILL_SOUNDS[skill?.id]
    || CLASS_SOUNDS[(skill?.classes || []).find(name => CLASS_SOUNDS[name])] || CLASS_SOUNDS.Physical;
  const skillSounds = {}; // file -> decoded sound, or an audio element without Web Audio
  const skillLoads = {};
  function loadSkillFile(file) {
    if (!skillLoads[file]) {
      const src = `${SKILL_FOLDER}${file}.mp3?v=${VERSION}`;
      if (context) {
        skillLoads[file] = fetch(src).then(response => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status))))
          .then(bytes => new Promise((resolve, reject) => context.decodeAudioData(bytes, resolve, reject)))
          .then(buffer => { skillSounds[file] = buffer; return buffer; }, () => null);
      } else {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.src = src;
        skillSounds[file] = audio;
        skillLoads[file] = Promise.resolve(audio);
      }
    }
    return skillLoads[file];
  }
  // app.js loads the sounds of the skills in a battle when it starts, so the first use plays straight away.
  function loadSkills(skills) { for (const skill of skills || []) if (!skill.cinematic) loadSkillFile(skillFile(skill)); }
  // A skill being used: its sound plays now (or as soon as it has loaded, if that's quick).
  function playSkill(skill) {
    if (!skill || silent()) return;
    if (skill.cinematic) return;
    const file = skillFile(skill);
    const asked = performance.now();
    const go = sound => {
      if (!sound || silent() || performance.now() - asked > 600) return;
      const level = Math.min(1, (settings.volume / 100) * SKILL_LOUDNESS);
      history.push(`skill:${file}`); if (history.length > 30) history.shift();
      if (context) playBuffer(sound, level); else playElement(sound, level);
    };
    if (skillSounds[file]) go(skillSounds[file]); else loadSkillFile(file).then(go);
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
  const CANCEL = '#queue-cancel, #pay-cancel, #surrender-cancel, .pb-recent-back, .ff-queued.filled, .pb-slot.is-queued, .pb-slot.is-pending, .cl-icon.is-pending, .cl-queued.is-filled, .pb-effect-cancel';
  const CLOSE = 'dialog [data-close], #exchange-close';
  const PRESSABLE = 'button, [role="button"], [role="option"], [tabindex], .ff-card';

  function soundFor(target) {
    if (!(target instanceof Element)) return null;
    const pressed = target.closest(PRESSABLE);
    if (!pressed) return null;
    // Links leave the page before a sound could play; the music box makes its own (below).
    if (pressed.closest('a[href]')) return null;
    // The sound box: a mute button taps (so turning the sounds on lets you hear them); the bars make their own (below).
    if (pressed.closest('.ff-sound')) return pressed.matches('.ff-sound-mute') ? 'cursor' : null;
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
      if (button && !button.closest('.ff-sound')) request('deny');
    }, { capture: true });
    // The sounds row in each sound box: its mute button and volume bar, kept in step with each other.
    document.querySelectorAll('[data-ff-sfx]').forEach(wire);
    draw();
    // The first touch lets the browser play sound.
    const wake = () => { if (context && context.state !== 'running') context.resume().catch(() => {}); };
    for (const type of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(type, wake, { capture: true, passive: true });
    // Windows (Missions, News, the battle menu, Surrender? and the others) make a sound when they open and close.
    // Closing by a button that already made its sound (OK, CANCEL, CLOSE) doesn't add another.
    for (const dialog of document.querySelectorAll('dialog')) {
      dialog.addEventListener('close', () => { if (!pending && performance.now() - lastAt > 300) request('windowClose'); });
    }
  }

  // ---- The sounds' mute button and volume bar ------------------------------------------------------------
  function draw() {
    for (const row of document.querySelectorAll('[data-ff-sfx]')) {
      const button = row.querySelector('.ff-sound-mute');
      const bar = row.querySelector('.ff-sound-volume');
      const label = row.querySelector('.ff-sound-level');
      const off = silent();
      row.classList.toggle('is-muted', off);
      row.style.setProperty('--level', `${off ? 0 : settings.volume}%`);
      if (button) {
        button.setAttribute('aria-pressed', String(off));
        button.setAttribute('aria-label', off ? 'Turn sounds on' : 'Mute sounds');
        button.title = off ? 'Sounds off: press to turn them on' : 'Sounds on: press to mute';
      }
      if (bar && document.activeElement !== bar) bar.value = String(settings.volume);
      if (bar) bar.setAttribute('aria-valuetext', off ? `Muted (${settings.volume}%)` : `${settings.volume}%`);
      if (label) label.textContent = off ? 'OFF' : `${settings.volume}%`;
    }
  }
  function wire(row) {
    const button = row.querySelector('.ff-sound-mute');
    const bar = row.querySelector('.ff-sound-volume');
    button?.addEventListener('click', () => {
      // Turning them on from 0 brings them back to a level you can hear.
      if (silent()) { settings.muted = false; if (!settings.volume) settings.volume = DEFAULT_VOLUME; }
      else settings.muted = true;
      save(); draw();
    });
    bar?.addEventListener('input', () => {
      settings.volume = Math.max(0, Math.min(100, Math.round(Number(bar.value) || 0)));
      if (settings.volume > 0) settings.muted = false; // moving the bar turns the sounds back on
      save(); draw();
    });
    // Letting go of the bar plays a tap at the new level, so you can hear how loud it is.
    bar?.addEventListener('change', () => { draw(); request('cursor'); });
  }

  if (window.HTMLDialogElement?.prototype?.showModal) {
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () {
      if (!this.open) request('windowOpen');
      return showModal.apply(this, arguments);
    };
  }

  window.FFArenaSfx = { play: request, sounds: SOUNDS, history, settings, refresh: draw, skill: playSkill, loadSkills, skillFile, loaded: () => Object.keys(context ? buffers : fallback) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
