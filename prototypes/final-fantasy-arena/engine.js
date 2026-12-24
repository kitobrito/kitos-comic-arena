'use strict';

/* Final Fantasy Arena battle engine.
 *
 * The same rules as the other arenas: two teams of three, 100 health each. The first player starts
 * with 1 aether; every turn after that, the side whose turn it is gains 1 random aether for each living
 * character. Each character can use one skill per turn; the turn's skills are paid for together when
 * the player presses ready (random costs are paid with aether the player picks), then used in order.
 * Effects last a number of turns counted the way the other arenas count them: "1 turn" lasts until
 * the caster's next turn starts. Exchange trades 2 of one aether for 1 of another.
 *
 * Pure logic with no page code, so it runs in the browser (window.FFArenaEngine) and in Node tests.
 */
(function (root, factory) {
  const engine = factory();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else root.FFArenaEngine = engine;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const AETHER = ['strength', 'intelligence', 'vitality', 'wisdom'];
  const COST_TYPES = [...AETHER, 'random'];
  const HARMFUL = new Set(['damage', 'afflict', 'stun']);
  const MAX_HP = 100;
  const EXCHANGE_COST = 2;

  const emptyPool = () => Object.fromEntries(AETHER.map(type => [type, 0]));
  const isHarmful = skill => (skill?.effects || []).some(effect => HARMFUL.has(effect.type));
  const other = side => 1 - side;

  function create({ teams, roster, random = Math.random, firstSide = 0 } = {}) {
    const catalog = new Map((roster || []).map(fighter => [fighter.id, fighter]));
    if (!Array.isArray(teams) || teams.length !== 2 || teams.some(team => !Array.isArray(team) || team.length !== 3 ||
        new Set(team).size !== 3 || team.some(id => !catalog.has(id)))) {
      throw new Error('Each team needs three different characters.');
    }
    const game = {
      turn: 0, firstSide: firstSide ? 1 : 0, winner: null, random, catalog,
      aether: [emptyPool(), emptyPool()], lastGain: [[], []], log: [],
      teams: teams.map((team, side) => team.map((id, slot) => ({
        id, side, slot, fighter: catalog.get(id), hp: MAX_HP, alive: true, statuses: [], readyAt: [0, 0, 0, 0],
      }))),
    };
    gain(game, game.firstSide, 1);
    return game;
  }

  const active = game => (game.firstSide + game.turn) % 2;
  const unitAt = (game, ref) => game.teams[ref?.side]?.[ref?.slot] || null;
  const living = (game, side) => game.teams[side].filter(unit => unit.alive);
  const statusesOf = (game, unit, kind) => unit.statuses.filter(status => status.until > game.turn && (!kind || status.kind === kind));
  const has = (game, unit, kind) => statusesOf(game, unit, kind).length > 0;
  const total = pool => AETHER.reduce((sum, type) => sum + (pool[type] || 0), 0);

  function gain(game, side, count) {
    const gained = [];
    for (let i = 0; i < count; i++) gained.push(AETHER[Math.floor(game.random() * AETHER.length) % AETHER.length]);
    gained.forEach(type => { game.aether[side][type] += 1; });
    game.lastGain[side] = gained;
    return gained;
  }

  /** Can this pool pay these costs? Random costs take whatever is left after the coloured ones. */
  function affordable(pool, costs) {
    const left = { ...pool };
    let random = 0;
    for (const cost of costs) {
      if (cost === 'random') { random += 1; continue; }
      if (!AETHER.includes(cost) || !(left[cost] > 0)) return false;
      left[cost] -= 1;
    }
    return total(left) >= random;
  }

  /** Pick aether for random costs from what's left, taking from the biggest piles first. */
  function autoPayment(pool, costs) {
    const left = { ...pool };
    costs.filter(cost => cost !== 'random').forEach(cost => { left[cost] -= 1; });
    const payment = [];
    let random = costs.filter(cost => cost === 'random').length;
    while (random-- > 0) {
      const type = [...AETHER].sort((a, b) => left[b] - left[a])[0];
      if (!(left[type] > 0)) return null;
      left[type] -= 1;
      payment.push(type);
    }
    return payment;
  }

  /** Who a skill can be used on right now: { mode: 'one' | 'all', candidates }. */
  function targets(game, unit, index) {
    const skill = unit?.fighter.skills[index];
    if (!skill || skill.empty) return { mode: 'one', candidates: [] };
    const enemies = living(game, other(unit.side)).filter(enemy => !isHarmful(skill) || !has(game, enemy, 'invulnerable'));
    const allies = living(game, unit.side);
    switch (skill.target) {
      case 'enemy': return { mode: 'one', candidates: enemies };
      case 'enemies': return { mode: 'all', candidates: enemies };
      case 'ally': return { mode: 'one', candidates: allies };
      case 'allies': return { mode: 'all', candidates: allies };
      default: return { mode: 'all', candidates: unit.alive ? [unit] : [] };
    }
  }

  /** Whether a skill can be picked now, and why not. */
  function usable(game, unit, index, pool = game.aether[unit?.side]) {
    const skill = unit?.fighter.skills[index];
    if (game.winner !== null) return { ok: false, reason: 'The battle is over.' };
    if (!skill) return { ok: false, reason: 'No skill.' };
    if (skill.empty) return { ok: false, reason: 'This skill slot is still empty.' };
    if (unit.side !== active(game)) return { ok: false, reason: 'Not your turn.' };
    if (!unit.alive) return { ok: false, reason: `${unit.fighter.name} is down.` };
    if (has(game, unit, 'stun')) return { ok: false, reason: `${unit.fighter.name} is stunned.` };
    if (unit.readyAt[index] > game.turn) return { ok: false, reason: `On cooldown for ${cooldownLeft(game, unit, index)} more turn(s).` };
    if (!affordable(pool, skill.cost)) return { ok: false, reason: 'Not enough aether.' };
    if (!targets(game, unit, index).candidates.length) return { ok: false, reason: 'No one to use it on.' };
    return { ok: true };
  }

  const cooldownLeft = (game, unit, index) => Math.max(0, Math.ceil((unit.readyAt[index] - game.turn) / 2));
  const planCosts = (game, side, plan) => plan.flatMap(entry => game.teams[side][entry.slot].fighter.skills[entry.skill].cost);

  /** A turn's plan: [{ slot, skill, target: { side, slot } }], one skill per character, all paid together. */
  function checkPlan(game, side, plan) {
    if (side !== active(game) || game.winner !== null) return 'Not your turn.';
    if (!Array.isArray(plan)) return 'Bad plan.';
    const slots = new Set();
    for (const entry of plan) {
      const unit = game.teams[side][entry?.slot];
      if (!unit || slots.has(entry.slot)) return 'Each character can use one skill per turn.';
      slots.add(entry.slot);
      const check = usable(game, unit, entry.skill, game.aether[side]);
      if (!check.ok) return check.reason;
      const { mode, candidates } = targets(game, unit, entry.skill);
      if (mode === 'one' && !candidates.includes(unitAt(game, entry.target))) return 'That target can\'t be chosen.';
    }
    if (!affordable(game.aether[side], planCosts(game, side, plan))) return 'Not enough aether for all of these skills.';
    return null;
  }

  function checkPayment(game, side, plan, payment) {
    const costs = planCosts(game, side, plan);
    const random = costs.filter(cost => cost === 'random').length;
    if (!Array.isArray(payment) || payment.length !== random || payment.some(type => !AETHER.includes(type))) return false;
    return affordable(game.aether[side], [...costs.filter(cost => cost !== 'random'), ...payment]);
  }

  function addStatus(game, source, target, effect, skill, events) {
    const status = {
      kind: effect.type, amount: effect.amount || 0, left: effect.amount || 0,
      until: game.turn + 2 * Math.max(1, effect.turns || 1), casterSide: source.side, casterSlot: source.slot, skillId: skill.id,
      skill: skill.name, icon: skill.icon, source: source.fighter.name, harmful: HARMFUL.has(effect.type),
    };
    target.statuses.push(status);
    events.push({ type: 'status', target: ref(target), kind: status.kind, harmful: status.harmful, skill: skill.name });
    return status;
  }

  const ref = unit => ({ side: unit.side, slot: unit.slot });

  function hurt(game, source, target, amount, skill, events, { piercing = false, affliction = false } = {}) {
    if (!target.alive) return;
    let damage = Math.max(0, amount);
    if (!affliction && !piercing) {
      const reduction = statusesOf(game, target, 'reduce').reduce((sum, status) => sum + status.amount, 0);
      damage = Math.max(0, damage - reduction);
    }
    let absorbed = 0;
    if (!affliction) {
      for (const shield of statusesOf(game, target, 'defense')) {
        const take = Math.min(shield.left, damage);
        shield.left -= take;
        damage -= take;
        absorbed += take;
        if (shield.left <= 0) shield.until = game.turn;
      }
    }
    const before = target.hp;
    target.hp = Math.max(0, target.hp - damage);
    events.push({ type: 'damage', target: ref(target), amount: before - target.hp, hp: target.hp, absorbed, affliction, skill: skill.name });
    game.log.push(`${source.fighter.name}'s ${skill.name} deals ${before - target.hp} damage to ${target.fighter.name}.`);
    if (target.hp <= 0) {
      target.alive = false;
      target.statuses = [];
      events.push({ type: 'death', target: ref(target), killer: ref(source), killerId: source.id, skillId: skill.id });
      game.log.push(`${target.fighter.name} is defeated.`);
    }
  }

  function apply(game, source, target, effect, skill, events) {
    if (!target.alive) return;
    switch (effect.type) {
      case 'damage': hurt(game, source, target, effect.amount, skill, events, { piercing: effect.piercing }); break;
      case 'afflict':
        addStatus(game, source, target, effect, skill, events);
        hurt(game, source, target, effect.amount, skill, events, { affliction: true });
        break;
      case 'heal': {
        const before = target.hp;
        target.hp = Math.min(MAX_HP, target.hp + Math.max(0, effect.amount));
        events.push({ type: 'heal', target: ref(target), amount: target.hp - before, hp: target.hp, skill: skill.name });
        game.log.push(`${source.fighter.name}'s ${skill.name} heals ${target.fighter.name} for ${target.hp - before}.`);
        break;
      }
      case 'defense': case 'reduce': case 'invulnerable': case 'stun':
        addStatus(game, source, target, effect, skill, events);
        game.log.push(`${source.fighter.name}'s ${skill.name} affects ${target.fighter.name}.`);
        break;
      default: break;
    }
  }

  function checkWinner(game) {
    if (game.winner !== null) return;
    const down = [0, 1].map(side => living(game, side).length === 0);
    if (down[0] && down[1]) game.winner = active(game);
    else if (down[0]) game.winner = 1;
    else if (down[1]) game.winner = 0;
  }

  /** Pay for and use a turn's skills, in order. Returns what happened, for the page to animate. */
  function execute(game, plan, payment = []) {
    const side = active(game);
    const problem = checkPlan(game, side, plan);
    if (problem) throw new Error(problem);
    if (!checkPayment(game, side, plan, payment)) throw new Error('Pick aether for every random cost.');
    const pool = game.aether[side];
    planCosts(game, side, plan).filter(cost => cost !== 'random').forEach(cost => { pool[cost] -= 1; });
    payment.forEach(type => { pool[type] -= 1; });
    const events = [];
    for (const entry of plan) {
      if (game.winner !== null) break;
      const unit = game.teams[side][entry.slot];
      const skill = unit.fighter.skills[entry.skill];
      unit.readyAt[entry.skill] = game.turn + 2 * (skill.cooldown + 1);
      if (!unit.alive || has(game, unit, 'stun')) continue;
      const { mode, candidates } = targets(game, unit, entry.skill);
      const hit = mode === 'one' ? candidates.filter(candidate => candidate === unitAt(game, entry.target)) : candidates;
      events.push({ type: 'cast', actor: ref(unit), skill: entry.skill, skillId: skill.id, characterId: unit.id,
        name: skill.name, harmful: isHarmful(skill), targets: hit.map(ref) });
      if (!hit.length) {
        events.push({ type: 'fizzle', actor: ref(unit), name: skill.name });
        game.log.push(`${unit.fighter.name}'s ${skill.name} has no target left.`);
        continue;
      }
      for (const target of hit) for (const effect of skill.effects) apply(game, unit, target, effect, skill, events);
      checkWinner(game);
    }
    return events;
  }

  /** Pass the turn: effects that ran out end, afflictions tick, and the new side gains aether. */
  function endTurn(game) {
    const events = [];
    if (game.winner !== null) return events;
    game.turn += 1;
    const side = active(game);
    for (const team of game.teams) for (const unit of team) {
      for (const status of unit.statuses) {
        if (status.kind === 'afflict' && status.casterSide === side && status.until > game.turn && unit.alive) {
          const source = game.teams[status.casterSide][status.casterSlot] || unit;
          hurt(game, source, unit, status.amount, { name: status.skill, id: status.skillId }, events, { affliction: true });
        }
      }
      unit.statuses = unit.statuses.filter(status => status.until > game.turn);
    }
    checkWinner(game);
    if (game.winner === null) {
      const gained = gain(game, side, living(game, side).length);
      events.push({ type: 'gain', side, types: gained });
    }
    return events;
  }

  function exchange(game, side, from, to) {
    if (side !== active(game) || !AETHER.includes(from) || !AETHER.includes(to) || from === to ||
        game.aether[side][from] < EXCHANGE_COST) return false;
    game.aether[side][from] -= EXCHANGE_COST;
    game.aether[side][to] += 1;
    return true;
  }

  function surrender(game, side) {
    if (game.winner === null) game.winner = other(side);
  }

  /** The practice opponent: guards when hurt, otherwise hits the weakest enemy it can. */
  function botPlan(game, side = active(game)) {
    const plan = [];
    const pool = { ...game.aether[side] };
    const costs = [];
    const tryAdd = (unit, index, target) => {
      const skill = unit.fighter.skills[index];
      if (!usable(game, unit, index, pool).ok || !affordable(game.aether[side], [...costs, ...skill.cost])) return false;
      costs.push(...skill.cost);
      plan.push({ slot: unit.slot, skill: index, target: target ? ref(target) : ref(unit) });
      return true;
    };
    for (const unit of living(game, side)) {
      const skills = unit.fighter.skills.map((skill, index) => ({ skill, index })).filter(({ skill }) => !skill.empty);
      const guard = skills.find(({ skill }) => !isHarmful(skill) && skill.effects.some(effect => effect.type === 'invulnerable'));
      if (unit.hp <= 40 && guard && tryAdd(unit, guard.index)) continue;
      const attacks = skills.filter(({ skill }) => isHarmful(skill));
      for (const { index } of attacks) {
        const { mode, candidates } = targets(game, unit, index);
        if (!candidates.length) continue;
        const target = mode === 'one' ? [...candidates].sort((a, b) => a.hp - b.hp)[0] : null;
        if (tryAdd(unit, index, target)) break;
      }
    }
    return { plan, payment: autoPayment(game.aether[side], costs) || [] };
  }

  return {
    AETHER, COST_TYPES, MAX_HP, EXCHANGE_COST,
    create, active, unitAt, living, statusesOf, has, total, affordable, autoPayment, targets, usable, cooldownLeft,
    planCosts, checkPlan, checkPayment, execute, endTurn, exchange, surrender, botPlan, isHarmful,
  };
}));
