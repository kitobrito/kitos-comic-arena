'use strict';

globalThis.ShinobiMatchProtocol = (() => {
  const battleChakra = typeof module === 'object' && module.exports
    ? require('../scripts/battle-chakra') : globalThis.BattleChakra;
  const resolution = typeof module === 'object' && module.exports
    ? require('../scripts/battle-resolution') : globalThis.BattleResolution;
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  const targetRef = target => ({ side: target?.side, slot: target?.slot });

  function encodeTarget(target) {
    if (typeof target === 'string') return target;
    if (Array.isArray(target)) return target.length === 2 ? target.map(targetRef) : null;
    return targetRef(target);
  }

  function targetFor(game, target) {
    const fighter = ref => Number.isInteger(ref?.side) && Number.isInteger(ref?.slot)
      ? game.teams[ref.side]?.[ref.slot] : undefined;
    if (typeof target === 'string') return target;
    if (Array.isArray(target)) return target.length === 2 ? target.map(fighter) : undefined;
    return fighter(target);
  }

  function reserveTurn(game, actions, exchanges = []) {
    const engine = globalThis.ShinobiCombat;
    if (game.winner !== null || !Array.isArray(actions) || actions.length > 3 ||
        !Array.isArray(exchanges) || exchanges.length > 100) return null;
    const side = engine.active(game);
    let pool = { ...game.chakra[side] };
    for (const exchange of exchanges) {
      if (!engine.chakraTypes.includes(exchange?.from) || !engine.chakraTypes.includes(exchange?.to) ||
          exchange.from === exchange.to || pool[exchange.from] < 2) return null;
      pool = battleChakra.projectChakraExchange({
        pool, types: engine.chakraTypes, to: exchange.to, cost: 2, assignments: { [exchange.from]: 2 },
      });
    }
    const reservations = new Map();
    let randomCost = 0;
    for (const action of actions) {
      if (!Number.isInteger(action?.slot) || !Number.isInteger(action?.skill) ||
          action.skill < 0 || action.skill > 3 || reservations.has(action.slot)) return null;
      const unit = game.teams[side][action.slot];
      const target = targetFor(game, action.target);
      if (!unit || !engine.options(game, unit, action.skill, { ignoreCost: true })
        .some(choice => engine.matchesTarget(choice, target))) return null;
      const reservedSpecific = {};
      let requiredRandom = 0;
      for (const type of engine.skillCosts(game, unit, action.skill)) {
        if (type === 'random') requiredRandom++;
        else if (!engine.chakraTypes.includes(type)) return null;
        else reservedSpecific[type] = (reservedSpecific[type] ?? 0) + 1;
      }
      const choosePayment = requiredRandom > 0 && Boolean(engine.skillFor(game, unit, action.skill).usesRandomPayment);
      // A saved match stores a missing color as null (the database can't keep undefined), so treat both the same;
      // otherwise a match reloaded after a server restart could not be replayed.
      const { chakraColor } = action;
      if (chakraColor !== undefined && chakraColor !== null) {
        if (!choosePayment || !engine.chakraTypes.includes(chakraColor)) return null;
        reservedSpecific[chakraColor] = (reservedSpecific[chakraColor] ?? 0) + 1;
        requiredRandom--;
      }
      randomCost += requiredRandom;
      try {
        battleChakra.reserveSkillChakra(pool, engine.chakraTypes, reservedSpecific, randomCost);
      } catch {
        return null;
      }
      reservations.set(action.slot, { reservedSpecific, requiredRandom, choosePayment, chakraColor });
    }
    return { pool, randomCost, reservations };
  }

  function plan(game, actions, exchanges) {
    const reserved = reserveTurn(game, actions, exchanges);
    if (!reserved) return null;
    const paymentSlots = [...reserved.reservations].filter(([, reservation]) => reservation.choosePayment).map(([slot]) => slot);
    return { pool: reserved.pool, randomCost: reserved.randomCost, paymentSlots };
  }

  function apply(game, action) {
    const engine = globalThis.ShinobiCombat;
    return resolution.resolveBattleTurn({
      prepare() {
        if (action?.type !== 'turn') return null;
        const planned = reserveTurn(game, action.moves, action.exchanges);
        if (!planned) return null;
        const assigned = battleChakra.projectRandomChakra(planned.pool, engine.chakraTypes, planned.randomCost, action.random);
        if (!assigned || assigned.remaining !== 0) return null;
        const side = engine.active(game);
        game.chakra[side] = assigned.pool;
        return { side, reservations: planned.reservations };
      },
      resolveSkills({ side, reservations }) {
        const queued = action.moves.map(move => ({ ...move, actorSlot: move.slot }));
        const needsPayment = queued.some(move => engine.skillFor(game, game.teams[side][move.slot], move.skill).usesRandomPayment);
        // Keep the aggregate refund order for existing match logs. Payment-dependent skills reserve
        // each cast’s share in queue order and refund only that share when the cast becomes invalid.
        const unallocatedRandom = needsPayment
          ? Object.fromEntries(engine.chakraTypes.map(type => [type, action.random?.[type] ?? 0]))
          : { ...action.random };
        for (const { action: move, actorSlot } of resolution.queuedSkills(queued, () => game.winner === null)) {
          const unit = game.teams[side][actorSlot];
          const target = targetFor(game, move.target);
          const reservation = reservations.get(actorSlot);
          const assigned = {};
          if (needsPayment) {
            battleChakra.refundReservedChakra(assigned, { requiredRandom: reservation.requiredRandom }, unallocatedRandom);
          }
          const randomPayment = Object.entries(assigned).flatMap(([type, count]) => Array(count).fill(type));
          if (reservation.chakraColor) randomPayment.unshift(reservation.chakraColor);
          if (!engine.cast(game, unit, move.skill, target, { prepaid: true, randomPayment })) {
            battleChakra.refundReservedChakra(game.chakra[side], reservation, needsPayment ? assigned : unallocatedRandom);
            game.log.push(`${unit.fighter.name}'s queued skill could no longer be used.`);
          }
        }
      },
      turnEnd: engine.turnEnd(game),
    });
  }

  const formBeasts = /^\/chars\/(isobu|son-goku|kokuo|saiken|chomei|gyuki)$/;
  function replay(match, legacyTargeting, legacyBeasts = false, legacyClasses = false) {
    const game = globalThis.ShinobiCombat.create(match.teams, random(match.seed));
    if (legacyTargeting) game.legacyTargeting = true;
    if (legacyClasses) game.legacyClassRules = true;
    if (legacyBeasts) for (const unit of game.teams.flat()) if (formBeasts.test(unit.fighter.id)) unit.beastFormUnleashed = true;
    for (const action of match.actions) {
      if (!apply(game, action)) throw new Error('The match could not be synchronized.');
    }
    if (match.forfeit !== null) game.winner = 1 - match.forfeit;
    return game;
  }

  function rebuild(match) {
    try {
      return replay(match, false);
    } catch (error) {
      // A match already under way when invulnerable enemies stopped being targetable may hold a turn that used a
      // skill on one: it replays, and plays on, by the old rule. Server and players rebuild it the same way.
      // A match already under way when Isobu, Son Goku, Kokuo, Saiken, Chomei and Gyuki got The X Unleashed and The X
      // Sealed replays with those beasts holding their own four skills from the start, as they did then.
      // A match already under way when skill classes started deciding how lasting effects behave (Instant, Action,
      // Control, Soulbound) replays, and plays on, by the old rule too.
      for (const [legacyTargeting, legacyBeasts, legacyClasses] of [[false, false, true], [true, false, false], [true, false, true],
        [false, true, false], [false, true, true], [true, true, false], [true, true, true]]) {
        try {
          return replay(match, legacyTargeting, legacyBeasts, legacyClasses);
        } catch {}
      }
      throw error;
    }
  }

  return { apply, rebuild, random, plan, encodeTarget, targetFor };
})();
