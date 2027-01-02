'use strict';

/* Final Fantasy Arena: status effect names over a character's head (kito, Dec 26).
 *
 * "If you are stunned or affected with a status effect by a character, can you have the name of that effect pop up
 * over the head of your character and linger there until the effect subsides."
 *
 * Which effects count: the harmful ones an enemy put on the character that change what they can do or what happens to
 * them, like stun, sleep, silence, afflictions and bleeding. Plain repeating hits (a Channeled attack, Swarm of Bats'
 * drain) are the attacker's move, not a condition, so they get no name. Helpful effects never show here. An effect
 * the character is ignoring shows nothing; one that is paused (its user is stunned) shows faded.
 *
 * Kept apart from app.js so any battle layout can use it: give `render` an element that sits over the character's
 * head and call it whenever the battle redraws. Nothing here knows about the battlefield's own markup.
 */
(function (root, factory) {
  const labels = factory();
  if (typeof module === 'object' && module.exports) module.exports = labels;
  else root.FFArenaEffectLabels = labels;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const SHORT = { Physical: 'Phys', Magical: 'Mag', Mental: 'Ment', Affliction: 'Aff', Tactical: 'Tac' };
  // Each status kind's name over the head, most important first (the order they stack in).
  const NAMES = {
    aimedArrow: () => 'Targeted', iceDelay: () => 'Delayed', paralyzed: () => 'Paralyzed',
    soraMark: status => status.mode === 'keyhole' ? 'Keyhole Mark' : ['upward', 'rising'].includes(status.mode) ? '' : 'Marked',
    rangerMark: () => 'Ranger’s Mark', boomerangMark: () => 'Marked', ricochet: () => 'Ricochet',
    // Sleep is a stun with extra damage on top, so it reads as one (kito, Dec 26: "Change to Stunned").
    sleep: () => 'Stunned',
    // Nuclear Strike (Warmech, kito Dec 30) stuns only Physical and Tactical skills: "Phys/Tac Stun".
    stun: status => (status.against?.length ? `${status.against.map(name => SHORT[name] || name).join('/')} Stun`
      : status.only === 'harmful' ? 'Harmful Stun' : status.only === 'helpful' ? 'Helpful Stun' : 'Stunned'),
    silence: () => 'Silenced',
    slow: () => 'Slowed',
    // Kraken (kito, Dec 28: "Make sure to show Blinded text on the characters when they are blinded").
    blind: () => 'Blinded',
    expose: () => 'Exposed',
    mark: () => 'Marked',
    freeze: () => 'Paralyzed',
    tax: () => 'Costs Up',
    afflict: () => 'Afflicted',
    bleed: () => 'Bleeding',
    healBlock: () => 'Healing Blocked',
    ignore: status => status.what === 'helpful' ? 'Helpful Effects Blocked' : null,
    damageDown: () => 'Damage Down',
    vulnerable: () => 'Rotting Earth',
    soak: () => 'Soaked',
    // Knight (kito, Dec 29): Sword Lunge.
    taunt: () => 'Taunted',
    garlandChain: () => 'Chained',
    garlandBlaze: () => 'Taunted',
    noInvulnerability: () => 'Invulnerability Blocked',
    // Black Wizard (kito, Dec 29): QUAKE and ZAP!.
    fracture: () => 'Fractured',
    electrify: () => 'Electrified',
    // Warmech (kito, Dec 30): War Missiles and Nuclear Strike lock on to them.
    timedHit: () => 'Locked On',
    // Red Wizard (kito, Dec 30): his Arcane Resonance stacks on them. kito: "add a little blue flame next to the resonance
    // text that adds a 2nd blue flame at 2 resonance and then explodes the entire text bar and flames at 3": "Resonance"
    // with one little pixel flame per stack (the effect box shows "2/3"). The blast at 3 is app.js's (Scene.resonanceTag).
    resonance: status => (status.stacks > 0 ? { text: 'Resonance', flames: status.stacks } : null),
    channel: status => status.classes?.includes('Affliction') ? 'Afflicted' : status.endless ? 'Coiled' : null,
  };
  // Helpful effects with a name over the head (kito, Dec 29: "for being in stealth make sure to put it above the ninja's
  // head"). Stealth comes first, so it's the name that shows while she has it.
  const HELPFUL_NAMES = {
    barraging: () => 'Barrage',
    stealth: () => 'Stealth',
    fog: () => 'Fog',
  };
  const ORDER = [...Object.keys(HELPFUL_NAMES), ...Object.keys(NAMES)];
  // How many names stand over one head at once; past that the last place takes turns through the rest.
  // One: the battlefield's top row has no room for a second line. A layout with more room can pass `max`.
  const MAX_SHOWN = 1;

  /**
   * The names to show over a character, in order, one per name (two afflictions show "Afflicted" once).
   * `engine` is FFArenaEngine; `viewer` is the side looking at the screen (Invisible effects stay hidden from the
   * other team, as in the effect boxes). `alive` lets a layout that replays a turn say the character is still standing
   * until the hit that finishes them has shown. Each label: { key, text, kind, halted, source, skill }.
   */
  function labelsFor(engine, game, unit, viewer = null, alive = unit?.alive) {
    if (!game || !unit || !alive) return [];
    const shown = new Map();
    const list = engine.effectsOn(game, unit, viewer)
      .filter(status => (status.harmful && status.casterSide !== unit.side && NAMES[status.kind] && !status.ignored) ||
        (!status.harmful && HELPFUL_NAMES[status.kind]))
      .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    for (const status of list) {
      const named = (status.harmful ? NAMES : HELPFUL_NAMES)[status.kind](status);
      if (!named) continue;
      // A name can carry little flames after it (the Red Wizard's Resonance): its key changes with their number.
      const text = typeof named === 'string' ? named : named.text;
      const flames = typeof named === 'string' ? 0 : named.flames || 0;
      const key = flames ? `${text} ${flames}` : text;
      const old = shown.get(key);
      // The same name twice (two afflictions): it only fades when every one of them is paused.
      if (old) { old.halted = old.halted && Boolean(status.halted); continue; }
      shown.set(key, { key, text, kind: status.kind, halted: Boolean(status.halted), source: status.source, skill: status.skill, ...(flames ? { flames } : {}) });
    }
    // A full stun already says everything a stun on only harmful or only helpful skills would.
    if (shown.has('Stunned')) { for (const key of [...shown.keys()]) if (key.endsWith(' Stun')) shown.delete(key); }
    return [...shown.values()];
  }

  // Over-full holders take turns: every CYCLE_MS the last slot moves on to the next name (one timer for all of them).
  const CYCLE_MS = 1800;
  const cycling = new Set();
  let timer = null;
  function tickCycles() {
    for (const holder of cycling) {
      const state = holder.ffTagCycle;
      if (!holder.isConnected || !state) { cycling.delete(holder); continue; }
      state.index = (state.index + 1) % state.labels.length;
      draw(holder, state);
    }
    if (!cycling.size) { clearInterval(timer); timer = null; }
  }

  function tagNode(doc, label, current) {
    let node = current.get(label.key);
    if (!node) {
      node = doc.createElement('span');
      node.className = 'ff-tag is-new';
      node.dataset.key = label.key;
      node.append(label.text);
      for (let i = 0; i < (label.flames || 0); i++) {
        const flame = doc.createElement('i');
        flame.className = 'ff-tag-flame';
        flame.style.setProperty('--n', String(i));
        node.append(flame);
      }
      // Only its own pop counts (a flame's light-up inside it ends sooner and bubbles up).
      const popped = event => { if (event.target === node) { node.classList.remove('is-new'); node.removeEventListener('animationend', popped); } };
      node.addEventListener('animationend', popped);
    }
    node.dataset.kind = label.kind;
    node.classList.toggle('is-halted', label.halted);
    node.title = `${label.skill} (from ${label.source})${label.halted ? ', paused' : ''}`;
    return node;
  }

  function draw(holder, state) {
    const doc = holder.ownerDocument;
    const current = new Map([...holder.querySelectorAll('.ff-tag[data-key]')].map(node => [node.dataset.key, node]));
    const nodes = state.fixed.map(label => {
      const node = tagNode(doc, label, current);
      node.classList.remove('ff-tag-cycle');
      node.querySelector('small')?.remove();
      return node;
    });
    if (state.labels.length) {
      // The turn-taking slot: its name and which of how many it is ("2/3").
      const label = state.labels[state.index];
      const node = tagNode(doc, label, current);
      node.classList.add('ff-tag-cycle');
      let count = node.querySelector('small');
      if (!count) { count = doc.createElement('small'); node.append(count); }
      count.textContent = `${state.index + 1}/${state.labels.length}`;
      nodes.push(node);
    }
    holder.replaceChildren(...nodes);
  }

  /**
   * Draws `labels` into `holder` (any element over the character's head). Names already there stay put; new ones
   * pop in. Up to `max` names show at once; with more, the first `max - 1` stay and the last place takes turns
   * through the rest, marked "1/3", "2/3"... (with the usual one name, they all take turns, most important first). `only` (a Set of status
   * kinds or names) adds just those to the names already shown, so a name can appear the moment its effect lands in
   * the turn's replay rather than when the whole turn has been worked out.
   */
  function render(holder, labels, { only = null, max = MAX_SHOWN } = {}) {
    if (!holder) return;
    const shownKeys = new Set([...holder.querySelectorAll('.ff-tag[data-key]')].map(node => node.dataset.key));
    const old = holder.ffTagCycle;
    (old?.labels || []).forEach(label => shownKeys.add(label.key));
    const wanted = only ? labels.filter(label => shownKeys.has(label.key) || only.has(label.key) || only.has(label.kind)) : labels;
    const room = Math.max(1, max);
    const fixed = wanted.length > room ? wanted.slice(0, room - 1) : wanted;
    const turns = wanted.length > room ? wanted.slice(room - 1) : [];
    // Keep the name that's showing in the turn-taking slot if it's still there, so a redraw doesn't jump.
    const showing = old?.labels[old.index]?.key;
    const index = Math.max(0, turns.findIndex(label => label.key === showing));
    const state = { fixed, labels: turns, index };
    holder.ffTagCycle = turns.length ? state : null;
    draw(holder, state);
    holder.setAttribute('aria-label', wanted.map(label => label.text).join(', '));
    if (turns.length) {
      cycling.add(holder);
      if (!timer) timer = setInterval(tickCycles, CYCLE_MS);
    } else cycling.delete(holder);
  }

  return { NAMES, HELPFUL_NAMES, ORDER, MAX_SHOWN, CYCLE_MS, labelsFor, render };
}));
