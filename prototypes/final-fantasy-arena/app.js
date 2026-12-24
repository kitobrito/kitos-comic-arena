'use strict';

/* Final Fantasy Arena prototype: character select and battle screens.
 * Rules live in engine.js and characters in roster.js; this file draws them and plays the effects,
 * using the site's shared battle animations (scripts/battle-fx.js) and the aether orbs at the start
 * of each turn (scripts/energy-fx.js). */
(() => {
  const { roster, aether: AETHER_INFO, affinities: AFFINITY_INFO = {} } = window.FFArenaRoster;
  const E = window.FFArenaEngine;
  const NEWS = window.FFArenaNews || [];
  const byId = new Map(roster.map(fighter => [fighter.id, fighter]));
  // The shared aether-orb animation knows the arena's four energy slots by these names.
  const FX_TYPE = { strength: 'bloodline', intelligence: 'ninjutsu', vitality: 'taijutsu', wisdom: 'genjutsu' };
  const TURN_SECONDS = 60;
  const $ = selector => document.querySelector(selector);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const within = (promise, ms) => Promise.race([Promise.resolve(promise).catch(() => {}), wait(ms)]);
  // The shared animations are extras: if one fails, the battle carries on without it.
  const fx = run => { try { return run(); } catch (error) { return null; } };
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'class') node.className = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, '');
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    node.append(...children.flat().filter(child => child != null && child !== false));
    return node;
  };

  // ---- Crystals --------------------------------------------------------------------------------
  function crystal(type) {
    const colour = AETHER_INFO[type]?.colour || '#888';
    const span = el('span', { class: `ff-crystal ff-crystal-${type}`, title: AETHER_INFO[type]?.name || type });
    span.innerHTML = `<svg viewBox="0 0 16 18" aria-hidden="true"><polygon points="8,0.8 15,6 8,17.2 1,6" fill="${colour}" stroke="#0b1145" stroke-width="1.2" stroke-linejoin="round"/>` +
      `<polygon points="8,0.8 15,6 8,7 1,6" fill="#fff" opacity="${type === 'wisdom' ? '.55' : '.38'}"/><polygon points="1,6 8,7 8,17.2" fill="#000" opacity=".18"/>` +
      `<polygon points="5,3.2 8,1.8 8,4.4" fill="#fff" opacity=".8"/>${type === 'random' ? '<polygon points="8,0.8 15,6 8,17.2 1,6" fill="none" stroke="#c9cfe2" stroke-width=".9"/>' : ''}</svg>`;
    return span;
  }
  const costCrystals = costs => costs.length
    ? el('span', { class: 'ff-costs', 'aria-label': costs.map(cost => AETHER_INFO[cost].name).join(', ') }, costs.map(crystal))
    : el('span', { class: 'ff-costs-none' }, 'None');

  function skillMeta(skill) {
    if (skill.empty) return el('div', { class: 'ff-skill-meta' }, el('span', {}, 'Waiting for its real skill.'));
    if (skill.passive) return el('div', { class: 'ff-skill-meta' }, el('span', {}, el('b', {}, 'Passive: '), 'Always on'));
    return el('div', { class: 'ff-skill-meta' },
      el('span', {}, el('b', {}, 'Cost: '), costCrystals(skill.cost)),
      el('span', {}, el('b', {}, 'Cooldown: '), skill.cooldown ? String(skill.cooldown) : 'None'),
      el('span', {}, el('b', {}, 'Classes: '), skill.classes.join(', ') || 'None'));
  }

  // ---- Character select ------------------------------------------------------------------------
  const pick = { selected: roster[0].id, skill: 0, team: [], mode: 'bot' };

  function renderSelect() {
    const fighter = byId.get(pick.selected);
    const inTeam = pick.team.includes(fighter.id);
    const passive = fighter.passive && { ...fighter.passive, passive: true };
    const skill = pick.skill === 'passive' && passive ? passive : fighter.skills[pick.skill] || fighter.skills[0];
    $('#detail').classList.toggle('has-render', Boolean(fighter.render));
    $('#detail').replaceChildren(
      fighter.render ? el('img', { class: 'ff-detail-render', src: fighter.render, alt: fighter.name })
        : el('img', { class: 'ff-detail-face', src: fighter.portrait, alt: fighter.name }),
      el('div', {},
        el('h3', { class: 'ff-detail-name' }, fighter.name),
        el('p', { class: 'ff-detail-job' },
          el('span', {}, `Job: ${fighter.name}`), el('span', {}, `Max Health: ${E.MAX_HP}`),
          fighter.blank ? el('span', { class: 'ff-detail-extra' }, `Main Aether: ${AETHER_INFO[fighter.mainAether].name}`)
            : fighter.unlock ? el('span', { class: 'ff-detail-extra' }, `Unlock: ${fighter.unlock}`) : null),
        el('p', { class: 'ff-detail-text' }, fighter.description),
        fighter.blank ? el('span', { class: 'ff-tag' }, 'BLANK STARTER') : null,
        el('div', { class: 'ff-detail-actions' },
          el('button', { type: 'button', class: 'ff-button', id: 'team-toggle', onclick: () => toggleTeam(fighter.id),
            disabled: !inTeam && pick.team.length >= 3 }, inTeam ? 'Remove from Team' : 'Add to Team'))),
      el('div', { class: 'ff-skillrow', role: 'group', 'aria-label': `${fighter.name}'s skills` },
        fighter.skills.map((entry, index) => el('button', {
          type: 'button', class: 'ff-skill-thumb', 'aria-pressed': String(index === pick.skill), 'aria-label': entry.name,
          onclick: () => { pick.skill = index; renderSelect(); },
        }, el('img', { src: entry.icon, alt: '' }))),
        passive ? el('button', {
          type: 'button', class: 'ff-skill-thumb ff-passive-thumb', 'aria-pressed': String(pick.skill === 'passive'),
          'aria-label': `Passive: ${passive.name}`, onclick: () => { pick.skill = 'passive'; renderSelect(); },
        }, el('img', { src: passive.icon, alt: '' }), el('b', {}, 'P')) : null),
      el('div', { class: 'ff-skill-text' },
        el('h3', {}, skill.passive ? `Passive: ${skill.name}` : skill.name), el('p', {}, skill.description), skillMeta(skill)));

    $('#roster').replaceChildren(...roster.map(entry => el('button', {
      type: 'button', role: 'option', class: `ff-roster-item${pick.team.includes(entry.id) ? ' in-team' : ''}`,
      'aria-selected': String(entry.id === pick.selected), dataset: { id: entry.id },
      onclick: () => { pick.selected = entry.id; pick.skill = 0; renderSelect(); },
      ondblclick: () => { if (!pick.team.includes(entry.id)) toggleTeam(entry.id); },
    }, el('img', { src: entry.portrait, alt: '' }), el('span', {}, entry.name))));

    // Wide screens: the scrolling list in the Select a Character box (face, name, main aether).
    $('#char-list').replaceChildren(...roster.map(entry => el('button', {
      type: 'button', role: 'option', class: `ff-char-item${pick.team.includes(entry.id) ? ' in-team' : ''}`,
      'aria-selected': String(entry.id === pick.selected), dataset: { id: entry.id },
      onclick: () => { pick.selected = entry.id; pick.skill = 0; renderSelect(); },
      ondblclick: () => { if (!pick.team.includes(entry.id)) toggleTeam(entry.id); },
    }, el('img', { src: entry.portrait, alt: '' }), el('span', {}, entry.name), entry.mainAether ? crystal(entry.mainAether) : null)));

    $('#team').replaceChildren(...[0, 1, 2].map(slot => {
      const id = pick.team[slot];
      const member = id && byId.get(id);
      return el('li', { class: `ff-team-slot${member ? ' filled' : ''}` },
        el('button', { type: 'button', 'aria-label': member ? `Remove ${member.name}` : 'Empty team slot',
          onclick: () => { if (member) toggleTeam(id); } },
        member ? el('img', { src: member.portrait, alt: member.name }) : 'EMPTY'));
    }));
    $('#team-status').textContent = pick.team.length === 3 ? 'Your team is ready.' : `Pick ${3 - pick.team.length} more character${pick.team.length === 2 ? '' : 's'}.`;
    $('#start').disabled = pick.team.length !== 3;
    document.querySelectorAll('#modes button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === pick.mode)));
  }

  function toggleTeam(id) {
    if (pick.team.includes(id)) pick.team = pick.team.filter(member => member !== id);
    else if (pick.team.length < 3) pick.team.push(id);
    renderSelect();
  }

  function renderLegend() {
    $('#aether-legend').replaceChildren(...E.AETHER.map(type => el('span', {}, crystal(type), AETHER_INFO[type].name)),
      el('span', {}, crystal('random'), 'Random'));
  }

  // ---- Battle state ----------------------------------------------------------------------------
  const battle = { game: null, mode: 'bot', queue: [], picking: null, busy: false, timer: null, turnEndsAt: 0, names: [] };
  const viewSide = () => (battle.mode === 'bot' ? 0 : E.active(battle.game));
  const humanTurn = () => battle.game && battle.game.winner === null && (battle.mode === 'local' || E.active(battle.game) === 0);
  const unit = ref => E.unitAt(battle.game, ref);
  const cardOf = ref => document.querySelector(`.ff-card[data-side-index="${ref.side}"][data-slot="${ref.slot}"]`);
  const queuedCosts = (exceptSlot = -1) => battle.queue.filter(entry => entry.slot !== exceptSlot)
    .flatMap(entry => E.effectiveSkill(battle.game, battle.game.teams[E.active(battle.game)][entry.slot], entry.skill).cost);

  function startMatch() {
    const others = [...roster].sort(() => Math.random() - 0.5).slice(0, 3).map(fighter => fighter.id);
    battle.mode = pick.mode;
    battle.names = pick.mode === 'bot' ? ['You', 'Computer'] : ['Player 1', 'Player 2'];
    battle.game = E.create({ teams: [pick.team.slice(), others], roster, firstSide: Math.random() < 0.5 ? 0 : 1 });
    battle.queue = []; battle.picking = null; battle.busy = false;
    $('#select').hidden = true;
    $('#battle').hidden = false;
    $('#battle-end').hidden = true;
    window.scrollTo(0, 0);
    renderBattle();
    fx(() => window.BattleFX?.reset?.([...document.querySelectorAll('.ff-card')]));
    fx(() => window.BattleFX?.enter?.([...document.querySelectorAll('.ff-card')]));
    setTimeout(startTurn, 600);
  }

  function backToSelect() {
    stopTimer();
    battle.game = null;
    $('#battle').hidden = true;
    $('#select').hidden = false;
    renderSelect();
  }

  // ---- Battle drawing --------------------------------------------------------------------------
  function hpBox(fighterUnit) {
    const box = el('div', { class: 'ff-hp' }, el('span', {}, 'HP'), el('b', {}, `${fighterUnit.hp}/${E.MAX_HP}`),
      el('div', { class: 'ff-gauge' }, el('i', { style: `width:${fighterUnit.hp}%` })));
    box.classList.toggle('low', fighterUnit.hp <= 50 && fighterUnit.hp > 25);
    box.classList.toggle('danger', fighterUnit.hp <= 25);
    return box;
  }
  function setHp(ref, hp) {
    const card = cardOf(ref);
    if (!card) return;
    const box = card.querySelector('.ff-hp');
    box.querySelector('b').textContent = `${hp}/${E.MAX_HP}`;
    box.querySelector('.ff-gauge > i').style.width = `${hp}%`;
    box.classList.toggle('low', hp <= 50 && hp > 25);
    box.classList.toggle('danger', hp <= 25);
  }

  function card(fighterUnit, targetable) {
    const game = battle.game;
    return el('button', {
      type: 'button',
      class: `ff-card character-card${fighterUnit.alive ? '' : ' is-dead'}${targetable ? ' is-targetable' : ''}${E.has(game, fighterUnit, 'stun') ? ' is-stunned' : ''}`,
      dataset: { characterId: fighterUnit.id, sideIndex: String(fighterUnit.side), slot: String(fighterUnit.slot) },
      'aria-label': `${fighterUnit.fighter.name}, ${fighterUnit.hp} health${targetable ? ', can be targeted' : ''}`,
      onclick: () => clickCard(fighterUnit),
    }, el('img', { class: 'character-face', src: fighterUnit.fighter.portrait, alt: '' }),
    el('span', { class: 'ff-card-name' }, fighterUnit.fighter.name), passiveBadge(fighterUnit), hpBox(fighterUnit));
  }

  // Combo points and the Black Mage's affinity, shown under the name.
  function passiveBadge(fighterUnit) {
    const passive = fighterUnit.fighter.passive;
    if (!passive || !fighterUnit.alive) return null;
    if (passive.comboMax) {
      return el('span', { class: 'ff-badge ff-combo', dataset: { combo: String(fighterUnit.combo) }, title: passive.name },
        'COMBO ', ...Array.from({ length: passive.comboMax }, (_, i) => el('i', { class: i < fighterUnit.combo ? 'on' : '' })));
    }
    if (fighterUnit.affinity) {
      const affinity = AFFINITY_INFO[fighterUnit.affinity] || { name: fighterUnit.affinity, colour: '#fff' };
      return el('span', { class: 'ff-badge ff-affinity', style: `--affinity:${affinity.colour}`, title: passive.name }, affinity.name.toUpperCase());
    }
    return null;
  }

  const STATUS_TEXT = {
    invulnerable: () => 'Invulnerable: harmful skills can\'t target them.',
    stun: () => 'Stunned: can\'t use skills.',
    defense: status => `Has ${status.left} destructible defense.`,
    reduce: status => `Takes ${status.amount} less damage.`,
    afflict: status => `Takes ${status.amount} affliction damage each turn.`,
    mode: status => `${status.label || status.skill} is active.`,
    channel: status => `Takes ${status.amount} damage each turn from ${status.source}.`,
    chain: status => `The lightning will chain to an enemy it hasn't struck yet each turn.`,
    sleep: status => `Asleep: stunned, and the next skill that damages them deals ${status.bonus} more. Any damage wakes them.`,
  };
  function effects(fighterUnit) {
    const game = battle.game;
    return el('div', { class: 'ff-effects' }, E.statusesOf(game, fighterUnit).map(status => {
      const left = Math.max(1, Math.ceil((status.until - game.turn) / 2));
      const show = () => info(el('h3', {}, status.skill), el('p', {}, STATUS_TEXT[status.kind]?.(status) || status.kind),
        el('p', { class: 'ff-hint' }, `From ${status.source}. ${left} turn${left === 1 ? '' : 's'} left.`));
      return el('button', { type: 'button', class: `ff-effect${status.harmful ? ' harmful' : ''}`, 'aria-label': `${status.skill}: ${status.kind}`,
        onclick: show, onmouseenter: show }, el('img', { src: status.icon, alt: '' }), el('b', {}, String(left)));
    }));
  }

  function renderBattle() {
    const game = battle.game;
    if (!game) return;
    const me = viewSide();
    const them = 1 - me;
    const turn = E.active(game);
    const mine = humanTurn() && turn === me;
    const candidates = new Set();
    if (battle.picking && mine) {
      E.targets(game, game.teams[me][battle.picking.slot], battle.picking.skill).candidates.forEach(target => candidates.add(target));
    }
    const playerPanel = (side, right) => {
      const name = battle.names[side];
      return [el('div', { class: 'ff-player-badge' }, name[0]),
        el('div', {}, el('h2', {}, name), el('p', {}, game.winner === null ? (turn === side ? 'TAKING THEIR TURN' : 'WAITING') : (game.winner === side ? 'WINNER' : 'DEFEATED')))];
    };
    $('#player-left').replaceChildren(...playerPanel(me));
    $('#player-right').replaceChildren(...playerPanel(them, true));
    $('#player-left').classList.toggle('is-turn', turn === me && game.winner === null);
    $('#player-right').classList.toggle('is-turn', turn === them && game.winner === null);

    // Aether: what's left after the skills already picked this turn.
    const pool = { ...game.aether[me] };
    let randomReserved = 0;
    if (turn === me) for (const cost of queuedCosts()) { if (cost === 'random') randomReserved += 1; else pool[cost] -= 1; }
    $('#aether-bar').replaceChildren(...E.AETHER.map(type => el('span', {
      class: `ff-aether-count chakra-item${pool[type] < game.aether[me][type] ? ' is-reserved' : ''}`,
      dataset: { energyCounter: FX_TYPE[type], aether: type }, title: AETHER_INFO[type].name,
    }, el('span', { class: 'chakra-box' }, crystal(type)), el('b', {}, String(pool[type])))),
    el('span', { class: 'ff-aether-total' }, `TOTAL ${E.total(pool)}${randomReserved ? ` · ${randomReserved} RANDOM` : ''}`));

    const rows = [me, them].map(side => game.teams[side].map(fighterUnit => {
      const targetable = candidates.has(fighterUnit);
      if (side === them) return el('div', { class: 'ff-panel ff-row' }, effects(fighterUnit), card(fighterUnit, targetable));
      const queued = battle.queue.find(entry => entry.slot === fighterUnit.slot);
      const queuedSkill = queued && fighterUnit.fighter.skills[queued.skill];
      return el('div', { class: 'ff-panel ff-row' },
        card(fighterUnit, targetable),
        el('button', { type: 'button', class: `ff-queued${queued ? ' filled' : ''}`, 'aria-label': queued ? `Cancel ${queuedSkill.name}` : 'No skill picked',
          onclick: () => { if (queued) { battle.queue = battle.queue.filter(entry => entry !== queued); renderBattle(); } } },
        queued ? el('img', { src: queuedSkill.icon, alt: '' }) : null),
        el('div', { class: 'ff-skills' }, fighterUnit.fighter.skills.map((skill, index) => {
          const pool2 = game.aether[me];
          const check = mine ? E.usable(game, fighterUnit, index) : { ok: false };
          const live = E.effectiveSkill(game, fighterUnit, index);
          const affordableNow = check.ok && E.affordable(pool2, [...queuedCosts(fighterUnit.slot), ...live.cost]);
          const cooldown = E.cooldownLeft(game, fighterUnit, index);
          return el('button', {
            type: 'button', class: `ff-skill${affordableNow ? '' : ' is-off'}${E.affinityMatch(fighterUnit, skill) ? ' is-boosted' : ''}${live !== skill ? ' is-changed' : ''}`, 'aria-label': skill.name,
            'aria-pressed': String(Boolean(battle.picking && battle.picking.slot === fighterUnit.slot && battle.picking.skill === index)),
            onclick: () => clickSkill(fighterUnit, index), onmouseenter: () => showSkill(fighterUnit, index),
          }, el('img', { src: skill.icon, alt: '' }), cooldown && fighterUnit.alive ? el('span', { class: 'ff-cd' }, String(cooldown)) : null);
        })),
        effects(fighterUnit));
    }));
    $('#side-left').replaceChildren(...rows[0]);
    $('#side-right').replaceChildren(...rows[1]);
    $('#ready').disabled = !mine || battle.busy;
    $('#open-exchange').disabled = !mine || battle.busy;
    $('#surrender').disabled = game.winner !== null || battle.busy || !humanTurn();
  }

  function info(...children) { $('#info').replaceChildren(...children); }
  function defaultInfo() {
    if (!battle.game) return;
    if (!humanTurn()) return info(el('h3', {}, `${battle.names[E.active(battle.game)]}'s turn`), el('p', { class: 'ff-hint' }, 'Waiting for their move.'));
    info(el('h3', {}, `${battle.names[E.active(battle.game)]}, it's your turn`),
      el('p', { class: 'ff-hint' }, 'Pick a skill, then pick who to use it on. Press when ready to use them all and end your turn.'));
  }
  function showSkill(fighterUnit, index) {
    const skill = fighterUnit.fighter.skills[index];
    const live = battle.game ? E.effectiveSkill(battle.game, fighterUnit, index) : skill;
    const notes = [];
    if (live !== skill) notes.push(`Right now it costs ${live.cost.length ? live.cost.map(cost => AETHER_INFO[cost].name).join(' + ') : 'nothing'}${live.hits > 1 ? ` and casts ${live.hits} times` : ''}.`);
    if (battle.game && E.affinityMatch(fighterUnit, skill)) {
      notes.push(`It matches the ${AFFINITY_INFO[fighterUnit.affinity]?.name || fighterUnit.affinity} affinity: ${fighterUnit.fighter.passive.affinityBonus} more damage this turn.`);
    }
    info(el('h3', {}, `${fighterUnit.fighter.name}: ${skill.name}`), el('p', {}, skill.description), skillMeta(live),
      ...notes.map(note => el('p', { class: 'ff-hint ff-now' }, note)));
  }
  function showPassive(fighterUnit) {
    const passive = fighterUnit.fighter.passive;
    if (!passive) return;
    const now = passive.comboMax ? `${fighterUnit.combo} of ${passive.comboMax} combo points stored.`
      : fighterUnit.affinity ? `Current affinity: ${AFFINITY_INFO[fighterUnit.affinity]?.name || fighterUnit.affinity}.` : '';
    info(el('h3', {}, `${fighterUnit.fighter.name}: Passive: ${passive.name}`), el('p', {}, passive.description), now ? el('p', { class: 'ff-hint ff-now' }, now) : null);
  }

  // ---- Picking skills and targets ----------------------------------------------------------------
  function clickSkill(fighterUnit, index) {
    const game = battle.game;
    showSkill(fighterUnit, index);
    if (!humanTurn() || battle.busy || fighterUnit.side !== E.active(game)) return;
    if (battle.picking && battle.picking.slot === fighterUnit.slot && battle.picking.skill === index) {
      battle.picking = null;
      return renderBattle();
    }
    const skill = E.effectiveSkill(game, fighterUnit, index);
    const check = E.usable(game, fighterUnit, index);
    if (!check.ok || !E.affordable(game.aether[fighterUnit.side], [...queuedCosts(fighterUnit.slot), ...skill.cost])) {
      $('#info').append(el('p', { class: 'ff-hint' }, check.ok ? 'Not enough aether left this turn.' : check.reason));
      return;
    }
    battle.queue = battle.queue.filter(entry => entry.slot !== fighterUnit.slot);
    battle.picking = { slot: fighterUnit.slot, skill: index };
    renderBattle();
    $('#info').append(el('p', { class: 'ff-hint' }, E.targets(game, fighterUnit, index).mode === 'all'
      ? 'Click any highlighted character to use it.' : 'Click a highlighted character to target them.'));
  }

  function clickCard(fighterUnit) {
    const game = battle.game;
    if (battle.picking && humanTurn()) {
      const actor = game.teams[E.active(game)][battle.picking.slot];
      const { candidates } = E.targets(game, actor, battle.picking.skill);
      if (candidates.includes(fighterUnit)) {
        battle.queue.push({ slot: battle.picking.slot, skill: battle.picking.skill, target: { side: fighterUnit.side, slot: fighterUnit.slot } });
        battle.picking = null;
        renderBattle();
        defaultInfo();
        return;
      }
    }
    if (fighterUnit.fighter.passive && fighterUnit.alive) return showPassive(fighterUnit);
    info(el('h3', {}, fighterUnit.fighter.name), el('p', {}, fighterUnit.fighter.description),
      el('p', { class: 'ff-hint' }, `${fighterUnit.hp}/${E.MAX_HP} health${fighterUnit.alive ? '' : ' · defeated'}`));
  }

  // ---- Turns -----------------------------------------------------------------------------------
  function startTimer(seconds = TURN_SECONDS, onExpire) {
    stopTimer();
    battle.turnEndsAt = performance.now() + seconds * 1000;
    const fill = $('#timer-fill');
    const tick = () => {
      const left = Math.max(0, battle.turnEndsAt - performance.now());
      fill.style.width = `${(left / (seconds * 1000)) * 100}%`;
      if (left <= 0) { stopTimer(); onExpire?.(); return; }
      battle.timer = requestAnimationFrame(tick);
    };
    battle.timer = requestAnimationFrame(tick);
  }
  function stopTimer() { if (battle.timer) cancelAnimationFrame(battle.timer); battle.timer = null; }

  async function startTurn() {
    const game = battle.game;
    if (!game || game.winner !== null) return;
    const side = E.active(game);
    if (battle.mode === 'bot' && side === 1) return botTurn();
    if (battle.mode === 'local') {
      $('#handoff-title').textContent = `${battle.names[side]}'s turn`;
      await new Promise(resolve => {
        const dialog = $('#handoff');
        $('#handoff-ok').onclick = () => { dialog.close(); resolve(); };
        dialog.showModal();
      });
    }
    battle.busy = false;
    renderBattle();
    defaultInfo();
    fx(() => window.EnergyFX?.play({ gains: game.lastGain[side].map(type => FX_TYPE[type]), losses: [] }));
    startTimer(TURN_SECONDS, () => autoReady());
  }

  async function botTurn() {
    battle.busy = true;
    renderBattle();
    defaultInfo();
    startTimer(1.4);
    await wait(1400);
    const { plan, payment } = E.botPlan(battle.game);
    await finishTurn(plan, payment);
  }

  function autoReady() {
    const game = battle.game;
    if (!game || battle.busy || !humanTurn()) return;
    if (E.checkPlan(game, E.active(game), battle.queue)) battle.queue = [];
    const payment = E.autoPayment(game.aether[E.active(game)], E.planCosts(game, E.active(game), battle.queue)) || [];
    if ($('#turn-confirmation').open) $('#turn-confirmation').close();
    finishTurn(battle.queue, payment);
  }

  function pressReady() {
    const game = battle.game;
    if (!game || battle.busy || !humanTurn()) return;
    battle.picking = null;
    const side = E.active(game);
    const problem = E.checkPlan(game, side, battle.queue);
    if (problem) { info(el('h3', {}, 'Can\'t end the turn yet'), el('p', {}, problem)); return; }
    const costs = E.planCosts(game, side, battle.queue);
    const random = costs.filter(cost => cost === 'random').length;
    if (!random) return finishTurn(battle.queue, []);
    openPayment(costs, random);
  }

  function openPayment(costs, random) {
    const game = battle.game;
    const side = E.active(game);
    const left = { ...game.aether[side] };
    costs.filter(cost => cost !== 'random').forEach(cost => { left[cost] -= 1; });
    const chosen = Object.fromEntries(E.AETHER.map(type => [type, 0]));
    (E.autoPayment(game.aether[side], costs) || []).forEach(type => { chosen[type] += 1; });
    const dialog = $('#turn-confirmation');
    const draw = () => {
      const picked = E.AETHER.reduce((sum, type) => sum + chosen[type], 0);
      $('#pay-note').textContent = `Pick ${random} aether for your random cost${random === 1 ? '' : 's'}. ${picked}/${random} picked.`;
      $('#pay-rows').replaceChildren(...E.AETHER.map(type => el('div', { class: 'ff-pay-row' },
        crystal(type), el('span', {}, `${AETHER_INFO[type].name} (${left[type] - chosen[type]} left)`),
        el('button', { type: 'button', 'aria-label': `Less ${AETHER_INFO[type].name}`, disabled: chosen[type] === 0, onclick: () => { chosen[type] -= 1; draw(); } }, '−'),
        el('output', {}, String(chosen[type])),
        el('button', { type: 'button', 'aria-label': `More ${AETHER_INFO[type].name}`, disabled: chosen[type] >= left[type] || picked >= random, onclick: () => { chosen[type] += 1; draw(); } }, '+'))));
      $('#pay-ok').disabled = picked !== random;
    };
    $('#pay-ok').onclick = () => {
      const payment = E.AETHER.flatMap(type => Array(chosen[type]).fill(type));
      dialog.close();
      finishTurn(battle.queue, payment);
    };
    $('#pay-cancel').onclick = () => dialog.close();
    draw();
    dialog.showModal();
  }

  async function finishTurn(plan, payment) {
    const game = battle.game;
    battle.busy = true;
    battle.picking = null;
    stopTimer();
    renderBattle();
    let events = [];
    try { events = E.execute(game, plan, payment); } catch (error) { events = []; }
    battle.queue = [];
    await playEvents(events);
    if (game.winner === null) await playEvents(E.endTurn(game));
    if (battle.game !== game) return;
    renderBattle();
    if (game.winner !== null) return endMatch();
    startTurn();
  }

  // ---- Effects ---------------------------------------------------------------------------------
  function number(ref, text, kind = '') {
    const face = cardOf(ref)?.querySelector('.character-face');
    const box = face?.getBoundingClientRect();
    if (!box || !box.width) return;
    const tag = el('span', { class: `ff-number ${kind}`, 'aria-hidden': 'true' }, text);
    tag.style.left = `${box.left + box.width / 2}px`;
    tag.style.top = `${box.top + box.height * 0.45}px`;
    document.body.append(tag);
    const animation = tag.animate?.([
      { transform: 'translateY(0) scale(.6)', opacity: 0 },
      { transform: 'translateY(-34px) scale(1.15)', opacity: 1, offset: 0.25 },
      { transform: 'translateY(-8px) scale(1)', opacity: 1, offset: 0.45 },
      { transform: 'translateY(-16px)', opacity: 1, offset: 0.6 },
      { transform: 'translateY(-10px)', opacity: 1, offset: 0.85 },
      { transform: 'translateY(-22px)', opacity: 0 },
    ], { duration: 1100, easing: 'ease-out' });
    if (animation) animation.finished.catch(() => {}).then(() => tag.remove());
    else setTimeout(() => tag.remove(), 1100);
  }

  // Sprites from the shared effect library, picked by what a skill does (a kit can set skill.fx).
  function fxProfile(skill) {
    if (skill.fx) return skill.fx;
    const types = new Set(skill.effects.map(effect => effect.type));
    if (types.has('heal')) return { delivery: 'support', impact: 'fantasy-spells/spell_heal_001' };
    if (types.has('invulnerable') || types.has('defense') || types.has('reduce')) return { delivery: 'self', impact: 'fantasy-spells/spell_defense_up_001' };
    if (types.has('stun')) return { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', travel: 'impacts/directional_impact_001', impact: 'lightning/lightning_burst_001' };
    if (skill.classes.includes('Energy') || skill.classes.includes('Ranged')) {
      return { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', travel: 'impacts/directional_impact_001', impact: 'magic-bursts/round_light_burst_001' };
    }
    return { delivery: 'melee', impact: 'impacts/directional_impact_003' };
  }

  async function playEvents(events) {
    const game = battle.game;
    for (const event of events) {
      if (battle.game !== game) return;
      switch (event.type) {
        case 'cast': {
          const actor = unit(event.actor);
          const skill = actor.fighter.skills.find(entry => entry.id === event.skillId) || actor.fighter.skills[event.skill];
          info(el('h3', {}, event.chained ? `${skill.name} chains to another enemy` : `${actor.fighter.name} uses ${skill.name}`),
            el('p', {}, skill.description));
          $('#announce').textContent = `${actor.fighter.name} uses ${skill.name}.`;
          await within(fx(() => window.BattleFX?.cast({
            actor: cardOf(event.actor), targets: event.targets.map(cardOf), characterId: event.characterId,
            skillId: event.skillId, fallbackProfile: fxProfile(skill),
          })), 1600);
          break;
        }
        case 'damage':
          setHp(event.target, event.hp);
          number(event.target, String(event.amount));
          if (event.amount) fx(() => window.BattleFX?.recoil(cardOf(event.target), -event.amount, { affliction: event.affliction }));
          await wait(260);
          break;
        case 'heal':
          setHp(event.target, event.hp);
          number(event.target, String(event.amount), 'heal');
          if (event.amount) fx(() => window.BattleFX?.recoil(cardOf(event.target), event.amount));
          await wait(260);
          break;
        case 'status':
          fx(() => window.BattleFX?.status(cardOf(event.target), event.harmful));
          await wait(180);
          break;
        case 'combo': {
          const badge = cardOf(event.target)?.querySelector('.ff-combo');
          badge?.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('on', i < event.combo));
          if (badge) badge.dataset.combo = String(event.combo);
          break;
        }
        case 'wake':
          number(event.target, 'AWAKE', 'small');
          break;
        case 'fizzle':
          number(event.actor, 'MISS', 'small');
          await wait(300);
          break;
        case 'death': {
          const target = cardOf(event.target);
          await within(fx(() => window.BattleFX?.death(target, { killerId: event.killerId, skillId: event.skillId })), 2600);
          target?.classList.add('is-dead');
          break;
        }
        default: break;
      }
    }
    renderBattle();
  }

  function endMatch() {
    const game = battle.game;
    stopTimer();
    battle.busy = true;
    renderBattle();
    const winners = [...document.querySelectorAll(`.ff-card[data-side-index="${game.winner}"]`)];
    const losers = [...document.querySelectorAll(`.ff-card[data-side-index="${1 - game.winner}"]`)];
    fx(() => window.BattleFX?.victory(winners));
    fx(() => window.BattleFX?.defeat(losers));
    const won = battle.mode === 'bot' ? game.winner === 0 : true;
    $('#end-title').textContent = battle.mode === 'bot' ? (won ? 'VICTORY' : 'DEFEAT') : `${battle.names[game.winner].toUpperCase()} WINS`;
    $('#end-message').textContent = battle.mode === 'bot'
      ? (won ? 'Your party stands victorious.' : 'Your party has fallen.')
      : `${battle.names[game.winner]} takes the battle.`;
    $('.ff-end-panel').classList.toggle('won', won);
    setTimeout(() => { $('#battle-end').hidden = false; $('#end-continue').focus(); }, 900);
  }

  // ---- Exchange, log, surrender, news ----------------------------------------------------------
  function openExchange() {
    const game = battle.game;
    if (!humanTurn() || battle.busy) return;
    const side = E.active(game);
    const options = () => E.AETHER.map(type => el('option', { value: type }, `${AETHER_INFO[type].name} (${game.aether[side][type]})`));
    const fill = () => {
      const from = $('#exchange-from').value || 'strength';
      const to = $('#exchange-to').value || 'wisdom';
      $('#exchange-from').replaceChildren(...options()); $('#exchange-from').value = from;
      $('#exchange-to').replaceChildren(...options()); $('#exchange-to').value = to;
    };
    $('#exchange-status').textContent = '';
    fill();
    $('#exchange-ok').onclick = () => {
      const from = $('#exchange-from').value;
      const to = $('#exchange-to').value;
      if (!E.exchange(game, side, from, to)) {
        $('#exchange-status').textContent = from === to ? 'Pick two different aether.' : `You need 2 ${AETHER_INFO[from].name}.`;
        return;
      }
      // Drop picked skills that can no longer be paid for.
      while (battle.queue.length && E.checkPlan(game, side, battle.queue)) battle.queue.pop();
      $('#exchange-status').textContent = `Traded 2 ${AETHER_INFO[from].name} for 1 ${AETHER_INFO[to].name}.`;
      fill();
      renderBattle();
    };
    $('#exchange-close').onclick = () => $('#exchange-dialog').close();
    $('#exchange-dialog').showModal();
  }

  // A character's kit in a news post, laid out like the character select shows it.
  function kitCard(id) {
    const fighter = byId.get(id);
    if (!fighter) return null;
    const entries = [...(fighter.passive ? [{ ...fighter.passive, passive: true }] : []), ...fighter.skills];
    return el('section', { class: 'ff-news-kit' },
      fighter.render ? el('img', { class: 'ff-news-render', src: fighter.render, alt: fighter.name }) : null,
      el('div', { class: 'ff-news-kit-head' }, el('img', { src: fighter.portrait, alt: '' }),
        el('div', {}, el('h4', {}, fighter.name), el('p', {}, fighter.description))),
      entries.map(skill => el('div', { class: 'ff-news-skill' }, el('img', { src: skill.icon, alt: '' }),
        el('div', {}, el('h5', {}, skill.passive ? `Passive: ${skill.name}` : skill.name), el('p', {}, skill.description), skillMeta(skill)))));
  }

  function renderNews() {
    $('#news-body').replaceChildren(...NEWS.map(post => el('article', {},
      el('h3', {}, post.title), el('time', { datetime: post.date }, new Date(`${post.date}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })),
      post.image ? el('img', { src: post.image.src, alt: post.image.alt }) : null,
      post.paragraphs.map(text => el('p', {}, text)),
      (post.characters || []).map(kitCard))));
  }

  // ---- Wiring ----------------------------------------------------------------------------------
  function init() {
    renderLegend();
    renderSelect();
    renderNews();
    $('#start').addEventListener('click', startMatch);
    document.querySelectorAll('#modes button').forEach(button => button.addEventListener('click', () => { pick.mode = button.dataset.mode; renderSelect(); }));
    $('#ready').addEventListener('click', pressReady);
    $('#open-exchange').addEventListener('click', openExchange);
    $('#open-log').addEventListener('click', () => {
      $('#battle-log').replaceChildren(...(battle.game?.log || []).slice().reverse().map(line => el('li', {}, line)));
      $('#log-dialog').showModal();
    });
    $('#surrender').addEventListener('click', () => { if (battle.game && humanTurn() && !battle.busy) $('#surrender-confirm').showModal(); });
    $('#surrender-ok').addEventListener('click', () => {
      $('#surrender-confirm').close();
      E.surrender(battle.game, battle.mode === 'bot' ? 0 : E.active(battle.game));
      endMatch();
    });
    $('#surrender-cancel').addEventListener('click', () => $('#surrender-confirm').close());
    $('#end-continue').addEventListener('click', backToSelect);
    $('#open-news').addEventListener('click', () => $('#news-dialog').showModal());
    document.querySelectorAll('dialog [data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && battle.picking) { battle.picking = null; renderBattle(); }
    });
    fx(() => window.BattleFX?.ready?.());
  }

  window.FFArena = { battle, pick, startMatch, renderBattle };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
