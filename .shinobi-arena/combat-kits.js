'use strict';

globalThis.buildShinobiStarterKits = ({
  apply, disrupt, effect, effectAction, guard, harm, heal, living, mark, marked, tick,
}) => {
  const targets = [
    ['enemy', 'enemy', 'self', 'self'],
    ['enemy', 'ally', 'self', 'self'],
    ['enemy', 'enemy', 'enemy', 'self'],
    ['enemy', 'all enemies', 'enemy', 'self'],
    ['enemy', 'enemy', 'all allies', 'self'],
    ['enemy', 'all enemies', 'self', 'self'],
    ['enemy', 'all enemies', 'all enemies', 'self'],
  ];

  const kit = [
    [
      effectAction([{ type: 'damage', amount: (g, u) => effect(g, u, 'clones') ? 30 : 20 }]),
      effectAction([{ type: 'damage', amount: 45 }, { type: 'stun', classes: 'all', rounds: 1 }]),
      effectAction([{ type: 'status', scope: 'self', status: 'clones', rounds: 5 }]),
      guard,
    ], [
      effectAction([
        { type: 'damage', amount: (g, u) => effect(g, u, 'inner') ? 30 : 20 },
        { type: 'stun', classes: ['physical', 'mental'], rounds: 1 },
      ]),
      effectAction([{ type: 'heal', amount: (g, u) => effect(g, u, 'inner') ? 30 : 20 }]),
      effectAction([
        { type: 'status', scope: 'self', status: 'inner', rounds: 4 },
        { type: 'status', scope: 'self', status: 'immunity', rounds: 4 },
      ]),
      guard,
    ], [
      effectAction([{ type: 'damage', amount: (g, u, t) => effect(g, u, 'sharingan') === t ? 45 : 30 }]),
      effectAction([{
        type: 'damage', damageType: 'piercing', amount: (g, u, t) => effect(g, u, 'sharingan') === t ? 55 : 40,
      }]),
      effectAction([{ type: 'status', scope: 'self', status: 'sharingan', rounds: 4, value: (_g, _u, t) => t }]),
      guard,
    ], [
      effectAction([{ type: 'damage', amount: (g, u, t) => marked(g, t, u, 'air') ? 40 : 30 }]),
      (g, u, list) => {
        const hit = () => list.forEach(t => harm(g, u, t, marked(g, t, u, 'air') ? 25 : 15));
        hit();
        tick(g, u, 3, hit);
        apply(g, u, 'hardGuard', 6, 10);
        u.effects.wolf = { from: g.turn + 6, until: g.turn + 11, value: true };
      },
      effectAction([{ type: 'mark', status: 'air', rounds: 3 }]),
      guard,
    ], [
      (g, u, t) => {
        heal(g, u, harm(g, u, t, marked(g, t, u, 'female') ? 25 : 20, 'affliction'));
        disrupt(g, t, ['taijutsu', 'genjutsu'], u, true);
      },
      effectAction([{ type: 'mark', status: 'female', rounds: 3 }]),
      effectAction([{ type: 'defense', amount: 25 }]),
      guard,
    ], [
      effectAction([
        { type: 'damage', amount: (g, u, t) => marked(g, t, u, 'palms') ? 25 : 15 },
        { type: 'disrupt', chakra: ['taijutsu', 'ninjutsu'], when: (g, u) => effect(g, u, 'vision') },
        { type: 'mark', status: 'palms', rounds: Infinity },
      ]),
      (g, u, list) => {
        const hit = () => list.forEach(t => harm(g, u, t,
          10 + (effect(g, u, 'vision') ? 5 : 0) + (marked(g, t, u, 'palms') ? 10 : 0), 'piercing'));
        hit();
        tick(g, u, 2, hit);
        living(g, u.side).forEach(ally => apply(g, ally, 'hardGuard', 2, 10));
      },
      effectAction([
        { type: 'status', scope: 'self', status: 'vision', rounds: 6 },
        { type: 'status', scope: 'self', status: 'visionGuard', rounds: 3 },
      ]),
      guard,
    ], [
      effectAction([{ type: 'mark', status: 'plan', rounds: 5 }]),
      (g, u, list) => list.forEach(t => {
        harm(g, u, t, 15);
        const rounds = marked(g, t, u, 'plan') ? 2 : 1;
        apply(g, t, 'exposed', rounds, true, true);
        if (rounds === 2) tick(g, u, 2, () => harm(g, u, t, 15));
      }),
      effectAction([{
        type: 'stun', classes: 'non-mental', rounds: (g, u, t) => marked(g, t, u, 'plan') ? 2 : 1,
      }]),
      guard,
    ],
  ];

  const rules = [
    {
      awakens: true,
      damageReduction: (g, u) => u.awakened && effect(g, u, 'clones') ? 10 : 0,
      skillName: (u, index) => index === 3 && u.awakened ? 'Kyuubi’s Presence' : undefined,
      selectionClasses: (u, index) => index === 3 && u.awakened ? 'mental' : undefined,
      allowsSkill: (g, u, index) => index !== 1 || Boolean(effect(g, u, 'clones')),
      endTurn: (g, u) => { if (u.awakened) heal(g, u, 5); },
    },
    {},
    {
      awakens: true,
      damageReduction: (_g, u) => u.awakened ? 10 : 0,
      allowsSkill: (g, u, index) => index !== 1 || Boolean(effect(g, u, 'sharingan')),
      sharinganTarget: (g, u, target) => effect(g, u, 'sharingan') === target,
    },
    {
      adjustCost(g, u, index, costs) {
        if (index === 0 && effect(g, u, 'wolf') && g.turn >= u.effects.wolf.from) {
          costs.splice(costs.indexOf('random'), 1);
        }
        return costs;
      },
      singleUseMarks: { 2: 'air' },
    },
    { singleUseMarks: { 1: 'female' } },
    {},
    { singleUseMarks: { 0: 'plan' } },
  ];

  return kit.map((actions, fighter) => ({
    ...rules[fighter],
    moves: actions.map((action, slot) => ({ action, target: targets[fighter][slot] })),
  }));
};

globalThis.buildShinobiKits = ({
  transform, dealsDamage, apply, bodyMoves, chakraTypes, chakraIcons, copyMoves, damageFlags, defeat, disrupt, effect, effectAction, gainChakra, guard, harm,
  delayedDamage, heal, later, living, mark, marked, rift, accelerateRift, stun, tick, putReadySkillsOnCooldown, withStatusContext,
}) => {
  const move = (target, action, rules = {}) => ({ target, action, ...rules });
  const enemy = (action, rules) => move('enemy', action, rules);
  const enemies = (action, rules) => move('all enemies', action, rules);
  const self = (action, rules) => move('self', action, rules);
  const block = self(guard);
  // A character can hold only one tailed beast per match (The Fox, Shukaku, Matatabi or any other beast Sealed).
  const holdsTailedBeast = t => Boolean(t.kyuubi || t.shukakuHost || t.matatabiHost || t.beastHost);
  // The tailed beasts themselves can't become jinchuuriki: no beast is ever sealed inside another beast.
  const tailedBeasts = new Set(['shukaku', 'matatabi', 'isobu', 'son-goku', 'kokuo', 'saiken', 'chomei', 'gyuki', 'kurama']
    .map(slug => '/chars/' + slug));
  const canHostBeast = (u, t) => t !== u && t.hp > 0 && !holdsTailedBeast(t) && !tailedBeasts.has(t.fighter?.id);
  // Isobu, Son Goku, Kokuo, Saiken, Chomei and Gyuki: like Shukaku and Matatabi, each starts with only The X Unleashed
  // (free) and The X Sealed (1 random). Unleashed brings out the beast's own four skills (catalog 2 to 5, so each is
  // shifted by 2) and a lasting perk, and stun effects on it last 1 less turn. Sealed kills the beast for good and
  // seals it in an ally (one beast per character), who gets destructible defense, 1 extra random chakra every turn and
  // a lasting perk (combat.js reads the host's rules through `beastHost`). Each perk set can hold damageReduction
  // (unpierceable), dodgeChance (Evasion), beforeTurn and afterCast.
  // Son Goku: a new harmful skill deals 5 affliction damage to its target, once per skill.
  const sonGokuBurn = name => (g, u, { harmful, targets } = {}) => {
    if (!harmful || !u.hp) return;
    const target = (targets ?? []).find(t => t?.hp && t.side !== u.side);
    if (target) strikeAs(g, u, name, 0, 'affliction, instant', () => hit(g, u, target, 5, 'affliction'));
  };
  const beastPerks = {
    '/chars/isobu': { name: 'Isobu', defense: 70, sealed: {}, unleashed: { damageReduction: 15 },
      sealedLines: [], unleashedLines: ['15 points of unpierceable damage reduction.'] },
    '/chars/son-goku': { name: 'Son Goku', defense: 50,
      sealed: { afterCast: sonGokuBurn('The Son Goku Sealed') }, unleashed: { afterCast: sonGokuBurn('The Son Goku Unleashed') },
      sealedLines: ['New harmful skills deal 5 affliction damage to their target once.'],
      unleashedLines: ['New harmful skills deal 5 affliction damage to their target once.'] },
    '/chars/kokuo': { name: 'Kokuo', defense: 50,
      sealed: { beforeTurn: (g, u) => heal(g, u, 5) }, unleashed: { beforeTurn: (g, u) => heal(g, u, 5) },
      sealedLines: ['Heals 5 health every turn.'], unleashedLines: ['Heals 5 health every turn.'] },
    '/chars/saiken': { name: 'Saiken', defense: 50, sealed: { damageReduction: 10 }, unleashed: { damageReduction: 10 },
      sealedLines: ['10 points of unpierceable damage reduction.'], unleashedLines: ['10 points of unpierceable damage reduction.'] },
    '/chars/chomei': { name: 'Chomei', defense: 40, sealed: { dodgeChance: .15 }, unleashed: { dodgeChance: .2 },
      sealedLines: ['15% Evasion.'], unleashedLines: ['20% Evasion.'] },
    '/chars/gyuki': { name: 'Gyuki', defense: 55,
      sealed: { beforeTurn: (_g, u) => { u.shields += 5; } }, unleashed: { damageReduction: 10 },
      sealedLines: ['Gains 5 points of destructible defense every turn.'], unleashedLines: ['10 points of unpierceable damage reduction.'] },
  };
  function beastForms(id, kit) {
    const { name, defense, sealed: hostPerk, unleashed: ownPerk, sealedLines, unleashedLines } = beastPerks[id];
    const silenced = g => Boolean(g.context?.noEffects);
    const out = u => Boolean(u.beastFormUnleashed);
    // The Unleashed perk is its own note, so a test can check the beast's skills without it.
    const perk = u => Boolean(u.beastFormPerk);
    // The beast's own skills keep their slot and point 2 further along the catalog (so do their own replacements).
    const shift = (m, slot) => m && { ...m, catalogIndex: (m.catalogIndex ?? slot) + 2,
      ...(m.replace ? { replace: (g, u) => shift(m.replace(g, u), slot) ?? null } : {}) };
    const swap = (base, alternate) => ({ ...base, replace: (g, u) => out(u) ? (alternate.replace?.(g, u) ?? alternate) : null });
    const locked = self(() => {}, { allow: () => false });
    const sealed = move('ally', (g, u, t) => {
      if (silenced(g)) return;
      t.beastHost = id;
      t.shields += defense;
      apply(g, t, 'beastSealed', Infinity);
      if (t.effects.beastSealed) t.effects.beastSealed.lines =
        [`${name} is sealed in this character.`, '1 extra random chakra every turn.', ...sealedLines];
      u.noRevive = true;
      g.log.push(`${u.fighter.name} was sealed inside ${t.fighter.name}.`);
      defeat(g, u);
    }, { validTarget: (_g, u, t) => canHostBeast(u, t) });
    const unleash = self((g, u) => {
      if (silenced(g)) return;
      u.beastFormUnleashed = true;
      u.beastFormPerk = true;
      u.beastUnleashed = true;
      apply(g, u, 'beastFormUnleashed', Infinity);
      if (u.effects.beastFormUnleashed) u.effects.beastFormUnleashed.lines = ['Stun effects last 1 less turn.', ...unleashedLines];
      g.log.push(`${u.fighter.name} joined the battlefield.`);
    });
    const own = Object.fromEntries(Object.keys(kit).filter(key => !/^\d+$/.test(key)).map(key => [key, kit[key]]));
    const either = (a, b) => 1 - (1 - a) * (1 - b);
    return Object.assign([
      swap(unleash, shift(kit[0], 0)),
      swap(sealed, shift(kit[1], 1)),
      swap(locked, shift(kit[2], 2)),
      swap(locked, shift(kit[3], 3)),
    ], own, {
      slots: (_g, u) => out(u) ? 4 : 2,
      damageReduction: (g, u) => (own.damageReduction?.(g, u) ?? 0) + (perk(u) ? ownPerk.damageReduction ?? 0 : 0),
      dodgeChance: (g, u) => either(own.dodgeChance?.(g, u) ?? 0, perk(u) ? ownPerk.dodgeChance ?? 0 : 0),
      beforeTurn(g, u) {
        own.beforeTurn?.(g, u);
        if (perk(u) && u.hp) ownPerk.beforeTurn?.(g, u);
      },
      afterCast(g, u, info) {
        own.afterCast?.(g, u, info);
        if (perk(u)) ownPerk.afterCast?.(g, u, info);
      },
      // The X Sealed, on the host (combat.js calls these for a character whose `beastHost` is this beast).
      hostBeforeTurn(g, host) {
        gainChakra(g, host.side);
        if (host.hp) hostPerk.beforeTurn?.(g, host);
      },
      hostDamageReduction: () => hostPerk.damageReduction ?? 0,
      hostDodgeChance: () => hostPerk.dodgeChance ?? 0,
      hostAfterCast: (g, host, info) => hostPerk.afterCast?.(g, host, info),
    });
  }
  // Edo Tensei Pakura's scorch orbs: orb n heals 5n, and for 1 turn enemies who use a new non-mental skill on
  // her take that much affliction damage. Costs are on the skills (Orb (1) is free).
  const scorchBurn = (g, u, amount) => trap(g, u, u, 1, (game, source, _t, classes) => {
    if (!classes.includes('mental') && source.side !== u.side) hit(game, u, source, amount, 'affliction');
    return false;
  });
  // The heal and the 1-turn burn of Orb Conjuration (n); Incinerate also applies them for the orb Pakura is on.
  const scorchOrbEffects = (g, u, n) => {
    heal(g, u, 5 * n);
    scorchBurn(g, u, 5 * n);
  };
  const scorchOrb = (g, u, n) => {
    u.scorchOrbs = n;
    apply(g, u, 'scorchOrbs', Infinity, n);
    scorchOrbEffects(g, u, n);
  };
  const scorchOrbMoves = Object.fromEntries([2, 3, 4].map(n => [n, self((g, u) => scorchOrb(g, u, n), { catalogIndex: n + 2 })]));
  const steamingBlast = enemies((g, u, targets) => {
    targets.forEach(t => hit(g, u, t, 25, 'affliction'));
    heal(g, u, 25);
    scorchBurn(g, u, 25);
  }, { catalogIndex: 7 });
  const guyPower = (g, u) => effect(g, u, 'guySeventhGate') ? 10 : effect(g, u, 'guySixthGate') ? 5 : 0;
  const nunchukuProtection = {
    type: 'status', scope: 'self', status: 'nunchukuDefense', rounds: 1,
    value: (g, u) => ({ reflect: Boolean(guyPower(g, u)) }),
  };
  const peacockHit = effectAction([
    { type: 'damage', amount: (g, u) => 15 + guyPower(g, u) },
    { type: 'damage', amount: 10, damageType: 'affliction' },
  ]);
  const morningPeacock = enemies((g, u, targets) => {
    // Its cooldown has its own slot so Hurricane's cooldown can't block it, but it still carries onto Hurricane.
    u.cooldown[1] = Math.max(u.cooldown[1] ?? 0, u.cooldown[6] ?? 0);
    targets.forEach(t => peacockHit(g, u, t));
  }, { catalogIndex: 6, cooldownSlot: 6 });
  const activateSeventhGate = effectAction([
    { type: 'status', scope: 'self', status: 'guySeventhGate', rounds: 3 },
  ]);
  // The Isobu/Kokuo (etc.) Unleashed shares slot 0 with the beast's first own skill, so it doesn't count as using it.
  const last = (g, u, index) => u.history.some(entry => entry.turn === g.turn - 2 && entry.index === index &&
    !(u.beastFormPerk && /^The .+ Unleashed$/.test(entry.name ?? '')));
  const hit = (g, u, t, damage, type) => harm(g, u, t, damage, type);
  const available = (g, u, t) => t.hp && !damageFlags(g, u, t).blocked && !effect(g, t, 'immunity');
  const allEnemies = (g, u) => {
    if (g.context?.source === u && g.context.hiashiReflectedTargets) {
      return g.context.hiashiReflectedTargets.filter(target => target.hp);
    }
    const enemies = living(g, 1 - u.side);
    const targets = g.context?.source === u ? g.context.tauntTargets : null;
    return targets ? enemies.filter(enemy => targets.has(enemy)) : enemies;
  };
  const repeat = (g, u, rounds, action, canContinue, removable) => {
    const context = g.context;
    const targets = new Set();
    if (context) {
      const before = context.repeatingTargets;
      context.repeatingTargets = targets;
      try { action(); } finally { context.repeatingTargets = before; }
    } else action();
    tick(g, u, rounds, action, canContinue, removable, targets);
  };
  const when = (g, u, name, offset, length, value = true) => {
    u.effects[name] = { from: g.turn + offset * 2, until: g.turn + (offset + length) * 2 - 1,
      value, displayOrigin: skillOrigin(g) };
  };
  const window = (g, u, name) => g.turn >= (u.effects[name]?.from ?? Infinity) && effect(g, u, name);
  const minusRandom = costs => {
    const index = costs.lastIndexOf('random');
    return index < 0 ? costs : costs.filter((_, position) => position !== index);
  };
  const count = (t, u, key) => t.counters.get(u)?.[key] ?? 0;
  const setCount = (t, u, key, value) => t.counters.set(u, { ...t.counters.get(u), [key]: value });
  // The skill `owner` is casting right now, for status icons of effects that fire later (traps, cast watchers).
  const skillOrigin = (g, owner = g.context?.source) => {
    const context = g.statusContext?.source === owner ? g.statusContext : g.context;
    if (!owner || context?.source !== owner || !Number.isInteger(context.index)) return null;
    return { source: owner, index: context.index, name: context.name };
  };
  const displayWhile = (g, owner, target, active, until = Infinity, from = g.turn) => {
    const origin = skillOrigin(g, owner);
    if (origin) (target.displayEffects ??= new Map()).set(`${owner.side}:${owner.slot}:${origin.index}`, { origin, active, until, from });
  };
  const displayNextTurn = (g, unit) => displayWhile(g, unit, unit, () => true, g.turn + 3, g.turn + 2);
  const trap = (g, owner, target, rounds, run, rules = {}) => {
    if (rules.counter && effect(g, owner, 'shortCounters')) rounds--;
    if (rounds <= 0) return;
    // Remember which skill set the trap, so effects it puts on whoever springs it show under that skill's icon.
    target.traps.push({ owner, until: g.turn + rounds * 2 - 1, run, spent: false, origin: skillOrigin(g, owner), ...rules });
  };
  // A status the opponent cannot see (no icon on the fighter).
  const hidden = (g, unit, key, rounds, value = true, harmful = false) => {
    apply(g, unit, key, rounds, value, harmful);
    if (unit.effects[key]?.until === g.turn + rounds * 2 - 1) delete unit.effects[key].origin;
  };
  const minusType = (costs, type) => {
    const index = costs.indexOf(type);
    return index < 0 ? costs : costs.filter((_, position) => position !== index);
  };
  // Runs `run` the first time each turn that `target` uses a new skill, for `rounds` turns. Cannot be cleansed.
  const watchCasts = (g, u, target, rounds, run, active = () => true) => {
    let lastTurn = null;
    (target.castWatchers ??= []).push({
      origin: skillOrigin(g, u),
      until: g.turn + rounds * 2 - 1,
      active: () => u.hp > 0 && target.hp > 0 && active(g, target),
      run(game, caster) {
        if (lastTurn === game.turn) return;
        lastTurn = game.turn;
        run(game, caster);
      },
    });
  };
  // Damage Uchiha Itachi deals outside his own turn (counters, reactions), credited to the right skill.
  const strikeAs = (g, u, name, index, classes, action) => itachiStrike(g, u, name, index, classes, action);
  const itachiStrike = (g, u, name, index, classes, action) => {
    const context = g.context;
    g.context = { source: u, classes, name, index, delayed: true };
    try { action(); } finally { g.context = context; }
  };

  // ---- Fukasaku (S) and Shima (S) ----
  const sagePartner = (g, u) => living(g, u.side).find(ally => ally !== u && ally.fighter.id === u.fighter.pair);
  // Removes every helpful skill on a fighter: helpful statuses, destructible defense and damage reduction.
  const removeHelpful = (g, t) => {
    // Kurama Chakra Share: enemy removals don't work on this character.
    if (effect(g, t, 'kuramaShare') && g.context?.source && g.context.source.side !== t.side) {
      g.log.push(`${t.fighter.name}'s helpful skills could not be removed.`);
      return;
    }
    for (const [key, entry] of Object.entries(t.effects)) {
      if (entry?.origin && !entry.origin.harmful && entry.until >= g.turn) delete t.effects[key];
    }
    t.shields = 0;
    t.modifiers = t.modifiers.filter(entry => !(entry.reduction > 0));
    g.log.push(`${t.fighter.name}'s helpful skills were removed.`);
  };
  // Song of the Frogs: 25 affliction and 1 random chakra removed each turn for 2 turns. `already` is the damage the
  // merged Frog Song / Frog Chant dealt this turn, so the first turn still totals 25.
  const songOfTheFrogs = (g, u, t, already = 0) => {
    const context = g.context;
    g.context = { ...context, name: 'Song of the Frogs', index: 4, classes: 'affliction, ranged, instant.' };
    try {
      apply(g, t, 'songOfTheFrogs', 2, true, true);
      const recurring = { target: t, type: 'affliction', transferable: true };
      let first = true;
      repeat(g, u, 2, () => {
        const target = recurring.target;
        hit(g, u, target, first ? Math.max(0, 25 - already) : 25, 'affliction');
        first = false;
        if (target.hp) disrupt(g, target, chakraTypes, u);
      }, undefined, recurring);
    } finally { g.context = context; }
  };
  // Frog Song (Fukasaku) and Frog Chant (Shima): 10 affliction for 2 turns. When the partner sang on the same enemy
  // this same turn, the two songs merge into one Song of the Frogs.
  const frogDuet = (g, u, t) => {
    const partner = sagePartner(g, u);
    const note = partner?.frogNote;
    if (note && note.turn === g.turn && note.target === t && !note.merged) {
      note.merged = true;
      g.ticks = g.ticks.filter(entry => entry.removable !== note.recurring);
      delete t.effects.frogSong;
      g.log.push('Frog Song and Frog Chant became Song of the Frogs!');
      songOfTheFrogs(g, u, t, note.dealt);
      return;
    }
    const recurring = { target: t, type: 'affliction', transferable: true };
    const entry = { turn: g.turn, target: t, recurring, dealt: 0, merged: false };
    u.frogNote = entry;
    apply(g, t, 'frogSong', 2, true, true);
    let first = true;
    repeat(g, u, 2, () => {
      const dealt = hit(g, u, recurring.target, 10, 'affliction');
      if (first) entry.dealt = dealt || 0;
      first = false;
    }, undefined, recurring);
  };
  // Toad Confrontation Chant: targets the enemy team for 2 turns. If the Sage is stunned or defeated at any point
  // during those 2 turns the chant is cancelled; otherwise, once the 2 turns are over, every targetable enemy gets
  // `statuses` for 2 turns.
  const toadConfrontation = statuses => (g, u, targets) => {
    apply(g, u, 'toadConfrontationChant', 2);
    for (const t of targets) if (available(g, u, t)) apply(g, t, 'toadConfrontationTarget', 2, true, true);
    const chant = { cancelled: false };
    const interrupted = () => !u.hp || Boolean(effect(g, u, 'stun')?.length);
    const cancel = () => {
      if (chant.cancelled) return;
      chant.cancelled = true;
      delete u.effects.toadConfrontationChant;
      for (const t of allEnemies(g, u)) delete t.effects.toadConfrontationTarget;
      g.log.push(`${u.fighter.name}'s Toad Confrontation Chant was cancelled.`);
    };
    // Watch every turn of the chant (including the enemy's) for a stun or defeat.
    for (let step = 1; step <= 4; step++) {
      g.ticks.push({ turn: g.turn + step, source: u, context: g.context, ignoresStun: true, resolveWhileDefeated: true,
        shouldContinue: () => !chant.cancelled, action: () => { if (interrupted()) cancel(); } });
    }
    const takeHold = later(g, u, 2, () => {
      for (const t of allEnemies(g, u)) {
        delete t.effects.toadConfrontationTarget;
        if (!available(g, u, t)) continue;
        for (const status of statuses) apply(g, t, status, 2, true, true);
      }
      g.log.push(`${u.fighter.name}'s Toad Confrontation Chant took hold.`);
    });
    takeHold.shouldContinue = () => !chant.cancelled && !interrupted();
  };
  // Sage Chakra Replenishment / Toad Chakra Replenishment: heal 10; with the partner's on the same turn, both heal
  // 10 more and the team gains 1 random chakra (once).
  const chakraReplenishment = (g, u) => {
    const partner = sagePartner(g, u);
    const note = partner?.replenishNote;
    if (note && note.turn === g.turn && !note.merged) {
      note.merged = true;
      heal(g, u, 20);
      heal(g, partner, 10);
      gainChakra(g, u.side);
      g.log.push('Fukasaku and Shima replenished their chakra together.');
      return;
    }
    heal(g, u, 10);
    u.replenishNote = { turn: g.turn, merged: false };
  };

  // White Snake Orochimaru (S). Neurotoxin: stacks on an enemy (from any White Snake Orochimaru (S)). Every third stack
  // stuns that enemy's non-mental skills for 1 turn (their next turn).
  const toxicBlood = 4;
  const asOrochimaru = (g, u, run) => {
    const previous = g.context;
    g.context = { ...previous, source: u, index: toxicBlood, name: 'Toxic Blood', delayed: true };
    try { run(); } finally { g.context = previous; }
  };
  const addNeurotoxin = (g, u, t, stacks) => {
    if (!t.hp) return;
    asOrochimaru(g, u, () => {
      for (let added = 0; added < stacks && t.hp; added++) {
        t.neurotoxin = (t.neurotoxin ?? 0) + 1;
        apply(g, t, 'neurotoxin', Infinity, t.neurotoxin, true);
        g.log.push(`${t.fighter.name} has ${t.neurotoxin} Neurotoxin stack${t.neurotoxin === 1 ? '' : 's'}.`);
        // On their own turn the stun has to last into their next one.
        if (t.neurotoxin % 3 === 0) stun(g, t, 'non-mental', g.turn % 2 === t.side ? 2 : 1, true);
      }
    });
  };
  const neurotoxin = t => t.neurotoxin ?? 0;
  // Living Corpse Reanimation: drains one enemy for 3 turns; if it kills them, Orochimaru takes over their body
  // and this skill slot becomes one of their skills, picked at random each of his turns.
  const livingCorpseSlot = 2;
  const rollStolenSkill = (g, u) => {
    const choices = u.stolenBody ? bodyMoves(g, u.stolenBody) : [];
    u.stolenMove = choices.length ? choices[Math.floor(g.random() * choices.length)] : null;
  };
  const takeBody = (g, u, t) => {
    if (u.stolenBody || t.hp) return;
    u.stolenBody = t;
    u.cooldown[livingCorpseSlot] = 0;
    g.log.push(`${u.fighter.name} took over ${t.fighter.name}'s body.`);
    rollStolenSkill(g, u);
  };
  const livingCorpse = (g, u, t) => {
    const ritual = { target: t, over: false };
    u.livingCorpse = ritual;
    apply(g, u, 'livingCorpseReanimation', 3);
    if (available(g, u, t)) apply(g, t, 'supportStun', 3, true, true);
    const end = () => {
      if (ritual.over) return;
      ritual.over = true;
      if (u.livingCorpse === ritual) {
        delete u.effects.livingCorpseReanimation;
        if (t.effects.supportStun?.origin?.name === 'Living Corpse Reanimation') delete t.effects.supportStun;
      }
    };
    const drain = () => {
      if (!available(g, u, t)) return;
      const stolen = hit(g, u, t, 15, 'affliction');
      if (stolen) heal(g, u, stolen);
      if (!t.hp) { takeBody(g, u, t); end(); return; }
      addNeurotoxin(g, u, t, 1);
    };
    // Control: it ends if Orochimaru is stunned or defeated, or the target is defeated.
    const going = () => {
      const on = !ritual.over && u.livingCorpse === ritual && u.hp > 0 && t.hp > 0 && !effect(g, u, 'stun')?.length;
      if (!on) end();
      return on;
    };
    repeat(g, u, 3, drain, going);
    // Watch every turn (the enemy's too) so a stun at any point ends it, and tidy up when the 3 turns are over.
    for (let step = 1; step <= 6; step++) {
      g.ticks.push({ turn: g.turn + step, source: u, context: g.context, ignoresStun: true, resolveWhileDefeated: true,
        shouldContinue: () => !ritual.over, action: () => { if (step === 6) end(); else going(); } });
    }
  };
  // Edo Tensei Rinnegan Madara (S). Heaven Concealed lands at the end of the 10th turn of its mark; The Second
  // Meteor makes the mark (and the skill's cooldown) end 1 turn sooner each time he uses a new skill meanwhile.
  // Edo Tensei Sharingan Madara (S).
  const deadAllies = (g, u) => g.teams[u.side].filter(ally => ally !== u && !ally.hp).length;
  // One Shinobi Army grows by 5 each time one of his allies dies (twice at most), and stays grown.
  const armyGrowth = (g, u) => {
    u.armyFallen = Math.min(2, Math.max(u.armyFallen ?? 0, deadAllies(g, u)));
    return u.armyFallen;
  };
  // One Shinobi Army's hit on the enemy team: piercing while Spinning Staff Smash is active.
  const armyStrike = (g, u) => {
    const damage = 10 + 5 * armyGrowth(g, u);
    const type = effect(g, u, 'staffSmash') ? 'piercing' : 'normal';
    living(g, 1 - u.side).forEach(t => hit(g, u, t, damage, type));
  };
  const battlefieldAssassinate = enemy((g, u, t) => {
    const dead = deadAllies(g, u);
    const landed = available(g, u, t);
    hit(g, u, t, 25 + 5 * dead);
    if (landed && t.hp && t.hp <= 10 + 10 * dead && !effect(g, t, 'survival')) {
      g.log.push(`${t.fighter.name} was executed.`);
      defeat(g, t);
    }
  }, { catalogIndex: 4 });
  // Battlefield Genjutsu: the enemy can't target Madara until they use 2 new skills on his allies, or both die.
  const battlefieldGenjutsu = enemy((g, u, t) => {
    if (!available(g, u, t)) return;
    mark(g, t, u, 'battlefieldGenjutsu', Infinity);
    if (!marked(g, t, u, 'battlefieldGenjutsu')) return;
    const entry = { target: u, uses: 0 };
    entry.active = game => {
      const on = u.hp > 0 && t.hp > 0 && entry.uses < 2 && marked(game, t, u, 'battlefieldGenjutsu') &&
        living(game, u.side).some(ally => ally !== u);
      if (!on) {
        const marks = t.marks.get(u);
        if (marks) delete marks.battlefieldGenjutsu;
        t.statusMarks?.delete(`${u.side}:${u.slot}:battlefieldGenjutsu`);
      }
      return on;
    };
    (t.cannotTarget ??= []).push(entry);
    (t.castWatchers ??= []).push({
      origin: skillOrigin(g, u),
      until: Infinity,
      active: () => entry.active(g),
      run(game, _caster, { target }) {
        const allies = living(game, u.side).filter(ally => ally !== u);
        if (target === 'all enemies' ? allies.length : allies.includes(target)) entry.uses++;
        entry.active(game);
      },
    });
  }, { validTarget: (g, u, t) => !t.cannotTarget?.some(entry => entry.target === u && entry.active(g)) });

  const heavenConcealedSlot = 2;
  const scheduleMeteor = (g, u, meteor) => {
    const token = {};
    meteor.token = token;
    const mark = meteor.target.effects.heavenConcealed;
    if (mark) mark.until = meteor.due;
    g.ticks.push({ turn: meteor.due, source: u, context: meteor.context, ignoresStun: true, resolveWhileDefeated: true,
      shouldContinue: () => meteor.token === token && u.meteor === meteor,
      action: () => {
        u.meteor = null;
        const t = meteor.target;
        delete t.effects.heavenConcealed;
        if (!t.hp) return;
        hit(g, u, t, 65, 'piercingIgnoresGuard');
        if (t.hp) stun(g, t, 'all', 1, true);
      } });
  };
  const heavenConcealed = enemy((g, u, t) => {
    apply(g, t, 'heavenConcealed', 10, true, true);
    if (!t.effects.heavenConcealed) return; // fully immune (e.g. a shield against every effect)
    // End of the 10th turn, counting this one: just before the enemy's following turn.
    u.meteor = { target: t, due: g.turn + 10 * 2 - 1, context: g.context };
    u.meteorStarted = g.turn;
    scheduleMeteor(g, u, u.meteor);
  });
  const secondMeteor = (g, u) => {
    const meteor = u.meteor;
    if (!meteor || u.meteorStarted === g.turn) return;
    // The mark ends 1 turn sooner (at the latest, at the end of this turn), and so does the cooldown.
    meteor.due = Math.max(g.turn + 1, meteor.due - 2);
    scheduleMeteor(g, u, meteor);
    if (u.cooldown[heavenConcealedSlot] > g.turn) u.cooldown[heavenConcealedSlot] -= 2;
    g.log.push(`${u.fighter.name}'s meteor draws closer.`);
  };
  // Eight-Headed Serpent (S).
  const serpentId = '/chars/eight-headed-serpent-(s)';
  const orochimaruSId = '/chars/orochimaru-(s)';
  const serpentBack = (_g, u) => Boolean(u.serpentReturned);
  const orochimaruSAlive = (g, u) => living(g, u.side).some(ally => ally.fighter.id === orochimaruSId);
  const stealRandomChakra = (g, u, t) => disrupt(g, t, chakraTypes, u, true);
  // Runs at the end of the Serpent's `turns`-th turn of a skill (before the enemy's next turn), not at the start of
  // its following turn.
  const atEndOfTurn = (g, u, turns, action) => {
    const entry = { turn: g.turn + turns * 2 - 1, source: u, action, shouldContinue: () => true, context: g.context };
    g.ticks.push(entry);
    return entry;
  };
  const giantSerpentRegeneration = self((g, u) => {
    const regenerate = () => {
      if (!u.hp) return;
      const before = u.hp;
      const blocked = effect(g, u, 'healBlock') || effect(g, u, 'friendlyGuard') || u.mangekyo;
      heal(g, u, 15);
      // Healing past 100 health becomes permanent destructible defense.
      const over = before + 15 - (u.hpCap ?? 100);
      if (!blocked && over > 0) u.shields += Math.min(15, over);
    };
    repeat(g, u, 3, regenerate, () => u.hp > 0);
    const chakra = atEndOfTurn(g, u, 3, () => gainChakra(g, u.side));
    chakra.shouldContinue = () => u.hp > 0;
  }, { catalogIndex: 4 });
  const resurrectedKusanagi = enemy((g, u, t) => {
    const targetable = available(g, u, t);
    if (targetable) destroyDestructibleDefense(g, t);
    if (targetable) disrupt(g, t, chakraTypes, u);
    hit(g, u, t, 40);
  }, { catalogIndex: 5, allow: serpentBack });
  const valentine = enemy((g, u, t) => hit(g, u, t, marked(g, t, u, 'heart') ? 30 : 25),
    { catalogIndex: 4, overrideCooldown: true });
  // Rock Lee: each active High Speed Taijutsu adds 10 damage to Front Lotus and Drop Kick.
  const highSpeedStacks = (g, u) => u.modifiers.filter(entry => entry.lotus && entry.until >= g.turn).length;
  // 5th Gate Rock Lee: Final Lotus replaces Bandage Wrap Catch for one turn; it keeps Bandage's
  // 2-turn cooldown on that slot after use.
  const gateFinalLotus = enemy((g, u, t) => {
    hit(g, u, t, 80);
    u.cooldown[2] = g.turn + 6;
  }, { catalogIndex: 4, overrideCooldown: true, validTarget: (_g, u, t) => u.bandageCatchTarget === t });
  // Passive: Muscle Destruction. 5% of current HP per skill, +5% for each consecutive turn Lee uses a skill;
  // never below 1 HP.
  const muscleDestruction = (g, u) => {
    const consecutive = u.history.some(entry => entry.turn === g.turn - 2);
    u.muscleStacks = consecutive ? (u.muscleStacks ?? 0) + 1 : 1;
    const damage = Math.round(u.hp * 0.05 * u.muscleStacks);
    if (damage <= 0 || u.hp <= 1) return;
    const before = u.hp;
    u.hp = Math.max(1, u.hp - damage);
    g.log.push(`${u.fighter.name} took ${before - u.hp} affliction damage from Muscle Destruction.`);
  };
  // Twin Dragons Might Guy. Dragon's Bite, Wings and Claws each add damage to Twin Dragons Nunchaku while active.
  const nunchakuBonus = (g, u) => (effect(g, u, 'biteNunchaku') || 0) + (effect(g, u, 'wingsNunchaku') || 0) +
    (effect(g, u, 'clawsNunchaku') || 0);
  // Passive: Twin Dragons Nunchaku. After every skill Guy strikes two random enemies for 5 damage. If both strikes
  // land on the same enemy, his active cooldowns drop by 1 turn and he gains 5 permanent destructible defense.
  const twinDragonsNunchaku = (g, u) => {
    const enemies = allEnemies(g, u);
    if (!u.hp || !enemies.length) return;
    const strikes = [0, 1].map(() => enemies[Math.floor(g.random() * enemies.length)]);
    const combo = strikes[0] === strikes[1] && available(g, u, strikes[0]);
    const damage = 5 + nunchakuBonus(g, u);
    const context = g.context;
    g.context = { ...context, classes: 'physical, instant.', name: 'Twin Dragons Nunchaku', index: 4 };
    for (const target of strikes) hit(g, u, target, damage);
    g.context = context;
    if (!combo || !u.hp) return;
    // Dragon's Wings (slot 1): its cooldown cannot be lowered.
    u.cooldown = u.cooldown.map((until, slot) => slot !== 1 && until > g.turn ? Math.max(g.turn, until - 2) : until);
    u.shields += 5;
    g.log.push(`${u.fighter.name}'s Twin Dragons Nunchaku struck the same enemy twice.`);
  };
  const zakuCut = (g, u, t) => {
    hit(g, u, t, 25);
    when(g, u, 'extremeCutter', 1, 1);
    if (g.turn % 2 !== u.side) {
      u.effects.extremeCutter.from--;
      u.effects.extremeCutter.until--;
    }
  };
  const changedDamage = (g, unit, rounds, reduction) =>
    unit.modifiers.push({ until: g.turn + rounds * 2 - 1,
      reduction: Math.max(0, reduction - (effect(g, unit, 'surveillance') ? 15 : 0)), origin: skillOrigin(g) });
  const afflictionOverTime = (g, u, t, rounds, damage, steal = false) => {
    const recurring = { target: t, type: 'affliction', transferable: true };
    repeat(g, u, rounds, () => {
      const dealt = hit(g, u, recurring.target, damage, 'affliction');
      if (steal) heal(g, u, dealt);
    }, undefined, recurring);
  };
  const delayedGuard = (g, u, key, delay, duration, defense) => {
    when(g, u, key, delay, duration);
    tick(g, u, delay + 1, () => { u.shields += defense; });
  };
  const chainShred = enemy((g, u, t) => {
    hit(g, u, t, 45, 'piercing');
    stun(g, t, 'non-mental', 1);
  }, { catalogIndex: 4, overrideCooldown: true, validTarget: (g, u, t) => marked(g, t, u, 'chain') });
  const youngKakashiStrike = damage => enemy((g, u, t) => {
    const targetable = available(g, u, t);
    hit(g, u, t, damage, 'piercing');
    if (targetable) apply(g, t, 'weakness', 1, 5, true);
    when(g, u, 'power', 1, 1, 10);
    if (effect(g, u, 'copyStun')) stun(g, t, 'all', 1);
  });
  const hanabiStrike = (blockedClass, response) => enemy((g, u, t) => {
    hit(g, u, t, 20);
    tick(g, u, 2, () => hit(g, u, t, 10));
    if (available(g, u, t)) trap(g, u, t, 1, (game, _source, target, classes) => {
      if (classes.includes(blockedClass)) return false;
      response(game, u, target);
    }, { outgoing: true });
  }, { cost: (g, u, costs) => effect(g, u, 'survival') ? ['random'] : costs });
  const oboroAmbush = (g, u, t) => {
    if (available(g, u, t)) stun(g, t, ['physical', 'mental'], 1);
    hit(g, u, t, 20);
  };
  const shieldAlly = (g, ally) => apply(g, ally, 'absoluteGuard', 1);
  const cleanseAffliction = (game, target) => {
    target.nanoInfections?.clear();
    game.ticks = game.ticks.filter(entry => {
      if (entry.removable?.target !== target || entry.removable.type !== 'affliction') return true;
      entry.removable.onRemove?.();
      return false;
    });
    for (const [owner, marks] of target.marks) {
      if (owner.side !== target.side) {
        delete marks.curseSeal;
        delete marks.amaterasu;
      }
    }
    for (const enemy of living(game, 1 - target.side)) {
      if (enemy.pinned === target) enemy.pinned = null;
      if (enemy.parasite === target) enemy.parasite = null;
    }
    delete target.effects.noInvulnerability;
  };
  const nanoDamage = [8, 4, 2, 1];
  const hasBeetleArmorReduction = u => u.modifiers.some(modifier => modifier.edoBeetleArmor);
  const infections = (target, owner) => target.nanoInfections?.get(owner) ?? [];
  const spreadable = stack => stack.tier < nanoDamage.length - 1;
  function upgradeNanoTier(g, owner, target, tier) {
    if (tier <= 0 || target.side === owner.side) return;
    const stacks = infections(target, owner);
    const matching = stacks.filter(stack => stack.tier === tier);
    if (matching.length < 4 || stacks.filter(stack => stack.tier === tier - 1).length >= 4) return;
    target.nanoInfections.set(owner, stacks.filter(stack => stack.tier !== tier));
    addNanoInfection(g, owner, target, tier - 1, Math.max(...matching.map(stack => stack.remaining)));
  }
  function addNanoInfection(g, owner, target, tier, remaining = 5) {
    const existing = infections(target, owner);
    if (!target.hp || effect(g, target, 'immunity') || g.context?.noEffects ||
        existing.filter(stack => stack.tier === tier).length >= 4) return;
    const stack = { tier, remaining };
    const appliedTurn = g.turn;
    (target.nanoInfections ??= new Map()).set(owner, [...existing, stack]);
    g.recurring.push({
      source: owner, persistsAfterDefeat: true,
      active: () => target.hp > 0 && stack.remaining > 0 && infections(target, owner).includes(stack),
      run: () => {
        if (g.turn === appliedTurn) return;
        hit(g, owner, target, nanoDamage[stack.tier], 'affliction');
        if (--stack.remaining === 0) {
          // A cleanse can remove the whole infection record before the last tick.
          (target.nanoInfections ??= new Map()).set(owner, infections(target, owner).filter(entry => entry !== stack));
          upgradeNanoTier(g, owner, target, stack.tier + 1);
        }
      },
    });
    upgradeNanoTier(g, owner, target, tier);
  }
  function spreadNanoInfection(g, owner, source, targets) {
    const stack = infections(source, owner).find(spreadable);
    if (stack) for (const target of targets) addNanoInfection(g, owner, target, stack.tier + 1, stack.remaining);
  }
  const dragonFire = enemy((g, u, target) => {
    for (const victim of allEnemies(g, u)) {
      afflictionOverTime(g, u, victim, 2, victim === target ? 10 : 5);
      apply(g, victim, 'afflictionFragile', 2, true, true);
    }
  }, { catalogIndex: 4, overrideCooldown: true, allow: (_g, u) => Boolean(u.pinned?.hp) });
  const lifeTransfer = move('ally', (g, u, t) => {
    heal(g, t, 25);
    hit(g, u, u, 25, 'affliction');
  }, { catalogIndex: 4, overrideCooldown: true });
  const constrict = enemy((g, u, t) => {
    if (available(g, u, t)) stun(g, t, 'all', 1);
    tick(g, u, 2, () => hit(g, u, t, 30));
  }, { catalogIndex: 4 });
  const flameBullet = enemies((g, u, targets) => targets.forEach(t => afflictionOverTime(g, u, t, 2, 15)),
    { catalogIndex: 4 });
  const execution = (damage, threshold) => enemy((g, u, t) => {
    const dealt = hit(g, u, t, damage, 'piercing');
    if (dealt && t.hp && t.hp <= threshold && !effect(g, t, 'survival')) defeat(g, t);
  });
  const barrier = (g, t, points, rounds) => {
    (t.barriers ??= []).push({ points: Math.max(0, points - (effect(g, t, 'surveillance') ? 15 : 0)),
      until: g.turn + rounds * 2 - 1, origin: skillOrigin(g) });
  };
  const stickyAcid = enemies((g, u, targets) => {
    targets.forEach(t => hit(g, u, t, 15, 'affliction'));
    living(g, u.side).forEach(ally => heal(g, ally, 15));
  }, { catalogIndex: 5 });
  // Drunken Lee's Unpredictable Assault (also cast by Lee’n Back): 20 damage, +5 damage for the rest of the battle,
  // and a dodge chance for 1 turn (25%, +5% for each Sippin’ on Gin and Juice). The +5 bonuses are drunkBonus (harm).
  const drunkenAssault = (g, u, t) => {
    hit(g, u, t, 20);
    u.drunkBonus = (u.drunkBonus ?? 0) + 5;
    apply(g, u, 'drunkDodge', 1, .25 + (u.drunkDodgeBonus ?? 0));
  };
  // Runs `run` with Drunken Lee's status icons credited to one of his own skills.
  const asDrunkenSkill = (g, u, index, name, run) => {
    const before = g.statusContext;
    g.statusContext = { source: u, index, name };
    try { run(); } finally { if (before) g.statusContext = before; else delete g.statusContext; }
  };
  // Lee’n Back: Lee or one ally gets 100% dodge chance for 1 turn (invisible); the effect remembers Lee, who casts
  // Unpredictable Assault on whoever's skill it dodges. The dodge itself is in combat.js (leenBack/leenBackCounter).
  const leenBack = (g, u, t = u) => asDrunkenSkill(g, u, 2, 'Lee’n Back', () => hidden(g, t, 'leenBack', 1, u));
  // Drunken Frenzy: 3 turns of ignoring stuns, aiming Unpredictable Assault, and damage to Lee spread over 2 turns.
  const drunkenFrenzy = (g, u) => asDrunkenSkill(g, u, 4, 'Drunken Frenzy', () => {
    apply(g, u, 'drunkenFrenzy', 3);
    apply(g, u, 'stunImmune', 3);
  });
  const tigerBomb = enemy((g, u, t) => { hit(g, u, t, 45); guard(g, u); }, { catalogIndex: 4 });
  const darkVoid = enemy((g, u, t) => {
    stun(g, t, 'all', 2, true);
    apply(g, t, 'absoluteGuard', 2);
    tick(g, u, 3, () => { if (!effect(g, t, 'absoluteGuard')) hit(g, u, t, 55, 'ignoresGuard'); },
      () => !effect(g, t, 'absoluteGuard'));
  }, { catalogIndex: 4, overrideCooldown: true });
  const recurring = (g, u, isActive, run, status) => g.recurring.push({ source: u, active: isActive, run, status });
  const sandPrison = (g, u, t) => {
    const prison = { active: true };
    hit(g, u, t, 10);
    recurring(g, u, () => prison.active && t.hp, () => hit(g, u, t, 10));
    trap(g, u, t, Infinity, game => {
      prison.active = false;
      apply(game, t, 'poisonFragile', 1, 5, true);
    }, { outgoing: true, cancelAction: true });
  };
  const driller = enemy((g, u, t) => hit(g, u, t, effect(g, u, 'trueAwake') ? 90 : 45, 'piercing'),
    { catalogIndex: 4, overrideCooldown: true });
  const trueAwake = self((g, u) => when(g, u, 'trueAwake', 1, 1),
    { catalogIndex: 5, overrideCooldown: true, cost: (g, u, base) => last(g, u, 2) ? [] : base });
  const amaterasu = (g, u, t, damage) => {
    hit(g, u, t, damage, 'affliction');
    if (marked(g, t, u, 'amaterasu') || !t.hp) return;
    mark(g, t, u, 'amaterasu', Infinity);
    recurring(g, u, () => t.hp && marked(g, t, u, 'amaterasu'), () => hit(g, u, t, 10, 'affliction'));
  };
  const rageStack = (g, u) => {
    u.rageStack = (u.rageStack ?? 0) + 1;
    if (u.rageStack < 4) return;
    u.rageStack = 0;
    cleanseAffliction(g, u);
    for (const key of ['stun', 'exposed', 'weakness', 'harmTax', 'skillTax', 'genjutsuTax']) delete u.effects[key];
    apply(g, u, 'threeTails', 3);
    apply(g, u, 'stunImmune', 3);
  };
  const tailSmash = enemy((g, u, t) => {
    hit(g, u, t, 40, 'piercingIgnoresGuard');
    stun(g, t, 'non-mental', 1, true);
    hit(g, u, u, 5, 'affliction');
  }, { catalogIndex: 6 });
  const tailShockwave = enemies((g, u, targets) => {
    apply(g, u, 'immunity', 1);
    later(g, u, 1, () => targets.forEach(t => hit(g, u, t, 20, 'affliction')));
  }, { catalogIndex: 7 });
  const empoweredRasengan = enemy((g, u, t) => {
    hit(g, u, t, 25);
    if (available(g, u, t)) stun(g, t, 'non-mental', 1);
    rageStack(g, u);
  }, { catalogIndex: 4, overrideCooldown: true });
  const inkBird = enemy((g, u, t) => {
    hit(g, u, t, 25);
    if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
  }, { catalogIndex: 4, overrideCooldown: true });
  const garouga = enemy((g, u, t) => {
    hit(g, u, t, 30, 'piercing');
    allEnemies(g, u).filter(enemy => enemy !== t).forEach(enemy => {
      if (available(g, u, enemy)) apply(g, enemy, 'harmStun', 1, true, true);
    });
  }, { catalogIndex: 4, overrideCooldown: true });
  const beetleBlast = (g, u, t) => {
    const count = t.beetles?.get(u) ?? 0;
    if (!count || !u.hp || !t.hp) return;
    t.beetles.delete(u);
    hit(g, u, t, count * 30, 'affliction');
  };
  const infestation = (g, u, t) => {
    t.beetles ??= new Map();
    t.beetles.set(u, (t.beetles.get(u) ?? 0) + 1);
    later(g, u, 3, () => beetleBlast(g, u, t));
  };
  const consumption = enemy((g, u, t) => {
    disrupt(g, t, chakraTypes, u, true);
    if (marked(g, t, u, 'swarmInk')) hit(g, u, t, 5, 'affliction');
  }, { catalogIndex: 4, overrideCooldown: true, validTarget: (g, u, t) => marked(g, t, u, 'swarmInk') });
  const chouzaBarrier = enemy((g, u, t) => apply(g, t, 'chouzaBarrier', 3, u, true),
    { catalogIndex: 4, cooldownSlot: 4 });
  const sewing = (g, u, t, damage) => {
    if (available(g, u, t)) {
      stun(g, t, 'non-mental', 1);
      mark(g, t, u, 'sewing', 2);
    }
    hit(g, u, t, damage);
    when(g, u, 'sewHold', 1, 1);
  };
  const sewingHold = enemy((g, u, t) => sewing(g, u, t, 20), {
    catalogIndex: 4, overrideCooldown: true, validTarget: (g, u, t) => marked(g, t, u, 'sewing'),
  });
  const finalExplosion = enemy((g, u, t) => hit(g, u, t, 100), {
    catalogIndex: 5, validTarget: (g, u, t) => marked(g, t, u, 'sewing') && marked(g, t, u, 'analysis') &&
      Boolean(effect(g, u, 'tacticsReady')),
  });
  const megaPalm = (g, u, t) => {
    if (available(g, u, t)) apply(g, t, 'harmTax', 1, true, true);
    hit(g, u, t, 30);
  };
  const spikedGuard = (g, u, t) => trap(g, u, t, 1, (game, source, _target, classes) => {
    if (classes.includes('mental')) return false;
    const previous = game.context;
    game.context = { source: u, classes: 'physical melee' };
    hit(game, u, source, 10, 'piercing');
    game.context = previous;
    return true;
  }, { counter: true });
  const explosiveWave = enemies((g, u, targets) => {
    targets.forEach(t => {
      hit(g, u, t, 10, 'affliction');
      for (let round = 1; round <= 3; round++) later(g, u, round, () => hit(g, u, t, 5, 'affliction'), [t]);
    });
  }, { catalogIndex: 4, overrideCooldown: true });
  const finalPunch = enemy((g, u, t) => {
    hit(g, u, t, 50, 'piercing');
    hit(g, u, u, 5, 'affliction');
  }, { catalogIndex: 4, overrideCooldown: true });
  const fierySpirit = self((g, u) => {
    g.chakra[u.side].taijutsu++;
    heal(g, u, 10 + 10 * Math.floor((100 - u.hp) / 25));
  }, { catalogIndex: 5 });
  const lightningFang = (damage, stunKey) => (g, u, t) => {
    const hasMark = marked(g, t, u, 'lightningShadowClone');
    const canApply = available(g, u, t) && !g.context?.noEffects && !g.context?.convert &&
      !effect(g, t, 'perfectSusanoo') && !effect(g, t, 'tenTailsShield');
    hit(g, u, t, damage + (hasMark ? 10 : 0), 'piercing');
    if (!canApply) return;
    if (hasMark) {
      if (t.marks.get(u)) delete t.marks.get(u).lightningShadowClone;
      stun(g, t, 'all', 1);
    } else if (!effect(g, t, 'stunImmune') && !effect(g, t, 'chirikuRage') && !effect(g, t, 'guySeventhGate')) {
      apply(g, t, stunKey, 1, true, true);
    }
  };
  const lightningFangHelpful = enemy(lightningFang(20, 'supportStun'), {
    cost: (_g, _u, costs) => minusRandom(costs),
  });
  const spaceTimeAmputation = enemy((g, u, t) => {
    const canApply = available(g, u, t);
    hit(g, u, t, 35, 'piercing');
    if (canApply) apply(g, t, 'delayCast', 1, 1, true);
  }, { catalogIndex: 4, cannotReflect: true });
  const spaceTimeDefense = enemy((g, u, t) => {
    if (available(g, u, t)) hidden(g, t, 'spaceTimeDefense', 1, true, true);
  }, { catalogIndex: 5 });
  const lightningBeastFang = enemy(lightningFang(30, 'harmStun'), {
    replace: (g, u) => effect(g, u, 'kakashiMangekyou') ? spaceTimeAmputation : u.kakashiFangHelpful ? lightningFangHelpful : null,
  });
  const asakuujaku = enemy((g, u, t) => {
    if (available(g, u, t)) stun(g, t, 'all', 1);
    hit(g, u, t, 15, 'piercing');
    hit(g, u, t, 10, 'affliction');
  }, { catalogIndex: 4, overrideCooldown: true });
  const igniteAsh = enemies((g, u, targets) => {
    for (const t of targets) {
      const stacks = count(t, u, 'ashPile');
      if (stacks) hit(g, u, t, 10 * stacks, 'affliction');
      setCount(t, u, 'ashPile', 0);
      delete t.effects.ashCloud;
    }
    delete u.effects.igniteAsh;
  }, { catalogIndex: 4, overrideCooldown: true });
  const takedown = (name, opposite) => (g, u, t) => {
    if (marked(g, t, u, opposite)) hit(g, u, t, 65);
    if (t.hp) mark(g, t, u, name, 3);
  };
  const annihilate = enemy(takedown('annihilate', 'devastate'), { catalogIndex: 4, overrideCooldown: true });
  const fierceBite = enemy((g, u, t) => {
    mark(g, t, u, 'fierceBite', 1);
    hit(g, u, t, 25, 'ignoresGuard');
  }, { catalogIndex: 4, overrideCooldown: true });
  const dispersion = enemies((g, u, targets) => targets.filter(t => !marked(g, t, u, 'masterShadow')).forEach(t => {
    if (available(g, u, t)) stun(g, t, 'non-mental', 1);
    hit(g, u, t, 20);
  }), { catalogIndex: 4, overrideCooldown: true });
  const sealingBarrier = enemy((g, u, t) => { hit(g, u, t, 25); guard(g, u); },
    { catalogIndex: 4, overrideCooldown: true });
  const venomBeetle = (g, u, t) => {
    if (!t.hp) return;
    setCount(t, u, 'venom', count(t, u, 'venom') + 1);
    hit(g, u, t, 5, 'affliction');
    recurring(g, u, () => t.hp && count(t, u, 'venom') > 0, () => hit(g, u, t, 5, 'affliction'));
  };
  const poisonArmor = (g, u, key, points) => {
    const layer = { points, until: Infinity, onBreak: source => {
      if (source.side !== u.side) venomBeetle(g, u, source);
    } };
    (u.barriers ??= []).push(layer);
    u[key] = layer;
  };
  const borrowedKoto = enemy((g, u, t) => trap(g, u, t, 2, (game, _source, target, _classes, { harmful, skill }) => {
    if (!harmful) return false;
    const copied = game.context?.move;
    if (copied) u.effects.kotoCopy = {
      until: game.turn + 4,
      value: { ...copied, allow: undefined, validTarget: undefined, copiedSkill: skill, cost: () => [], overrideCooldown: true },
    };
    apply(game, target, 'harmStun', 2, true, true);
    return true;
  }, { outgoing: true, counter: true }), { catalogIndex: 5, overrideCooldown: true });
  const reverseSeal = enemies((g, u, targets) => {
    targets.forEach(t => hit(g, u, t, 20, 'affliction'));
    hit(g, u, u, 10, 'affliction');
  }, { catalogIndex: 6 });
  const lifeReincarnation = move('ally', (g, u, t) => {
    t.hp = Math.min(100, (t.hp || 0) + u.hp);
    t.reincarnated = true;
    displayWhile(g, u, t, () => t.reincarnated);
    defeat(g, u);
  }, { catalogIndex: 4, overrideCooldown: true, allowDefeated: true, validTarget: (_g, u, t) => u !== t });
  const finishingKnife = enemy((g, u, t) => hit(g, u, t, 20, 'piercing'),
    { catalogIndex: 4, overrideCooldown: true });
  const salamander = move('ally', (g, _u, t) => apply(g, t, 'hardGuard', 1, 20),
    { catalogIndex: 5, overrideCooldown: true });
  const fanInterception = move('ally', (g, _u, t) => {
    changedDamage(g, t, 1, 15);
    apply(g, t, 'survival', 1);
  }, { catalogIndex: 4 });
  const attackBoost = (g, u, key, base, boost) => {
    const damage = effect(g, u, key) ? base + boost : base;
    when(g, u, key, 1, 3);
    return damage;
  };
  // Hyuuga Neji's palms. The next 64-Palms hit deals 2 doubled once per use; it is shown on Neji's status icon.
  const palmsName = '8-Trigrams 64-Palms';
  const showPalms = (g, u) => {
    u.effects.palmsPower = { until: Infinity, value: u.palmsUsed ?? 0,
      origin: { side: u.side, slot: u.slot, index: 1, name: u.palms128 ? '8-Trigrams 128-Palms' : palmsName, harmful: false },
      lines: [u.palms128 ? "'8-Trigrams 128-Palms' is ready." : `Next '${palmsName}' deals ${2 ** ((u.palmsUsed ?? 0) + 1)} piercing damage.`] };
  };
  const palmStrike = (g, u, t) => {
    const used = (u.palmsUsed ?? 0) + 1;
    const canDrain = available(g, u, t);
    hit(g, u, t, 2 ** used, 'piercing');
    if (used % 2 === 0 && canDrain && t.hp) disrupt(g, t, chakraTypes, u);
    u.palmsUsed = used;
    if (used >= 5) u.palms128 = true;
    showPalms(g, u);
  };
  // 8-Trigrams 128-Palms: 32 piercing damage for 2 turns; the second hit stops the enemy adding chakra for 3 turns.
  // On an enemy in 8-Trigrams Circle both hits land at once.
  const palms128 = enemy((g, u, t) => {
    u.palms128 = false;
    u.palmsUsed = 0;
    showPalms(g, u);
    let hits = 0;
    const strike = () => {
      hits++;
      const canLock = available(g, u, t);
      hit(g, u, t, 32, 'piercing');
      if (hits === 2 && canLock && t.hp) apply(g, t, 'noChakraGain', 3, true, true);
    };
    if (marked(g, t, u, 'trigramsCircle')) {
      strike();
      strike();
    } else repeat(g, u, 2, strike);
  }, { catalogIndex: 4 });
  // Rotation keeps 2 uses. The skill's cooldown slot always holds when the next use is ready (0 while one is).
  const rotationCharge = (g, u) => {
    const charges = u.rotationCharges ??= [0, 0];
    const ready = charges.findIndex(turn => turn <= g.turn);
    charges[ready < 0 ? 0 : ready] = u.cooldown[3];
    u.cooldown[3] = charges.some(turn => turn <= g.turn + 1) ? 0 : Math.min(...charges);
  };

  // Tenten's Weapon Scroll: each volley throws 2 different weapons (drawn by their odds) at every living enemy.
  // An enemy gains at most one 'Twin Rising Dragons Trap' stack per turn from it, however many weapons hit, and a
  // status icon lists the weapons that hit them this turn.
  const tentenWeapons = [
    { name: 'Shuriken', odds: .30, strike: (g, u, t) => hit(g, u, t, 4) },
    { name: 'Kunai', odds: .25, strike: (g, u, t) => hit(g, u, t, 5) },
    { name: 'Sword', odds: .15, strike: (g, u, t) => hit(g, u, t, g.random() < .35 ? 16 : 6) },
    { name: 'Hooked Sword', odds: .15, strike: (g, u, t) => {
      const dealt = hit(g, u, t, 6);
      if (dealt && t.hp) afflictionOverTime(g, u, t, 2, 4);
      return dealt;
    } },
    { name: 'Scythe', odds: .10, strike: (g, u, t) => hit(g, u, t, 13, 'piercing') },
    { name: 'Mace', odds: .05, strike: (g, u, t) => {
      if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
      return hit(g, u, t, 18);
    } },
  ];
  // Draws `amount` different weapons, each by its odds among the weapons not drawn yet.
  const drawWeapons = (g, amount) => {
    const pool = [...tentenWeapons];
    const drawn = [];
    while (drawn.length < amount && pool.length) {
      let roll = g.random() * pool.reduce((total, weapon) => total + weapon.odds, 0);
      const index = pool.findIndex(weapon => (roll -= weapon.odds) < 0);
      drawn.push(...pool.splice(index < 0 ? pool.length - 1 : index, 1));
    }
    return drawn;
  };
  const arsenalName = 'Weapon Scroll: Endless Arsenal';
  const noteWeaponHit = (g, u, t, weapon) => {
    const previous = t.effects.arsenalHits;
    const list = previous && previous.turn === g.turn && previous.origin?.side === u.side &&
      previous.origin?.slot === u.slot ? previous.value : [];
    list.push(weapon);
    const counts = new Map();
    for (const name of list) counts.set(name, (counts.get(name) ?? 0) + 1);
    const names = [...counts].map(([name, times]) => times > 1 ? `${name} x${times}` : name);
    t.effects.arsenalHits = { until: g.turn + 1, turn: g.turn, value: list,
      origin: { side: u.side, slot: u.slot, index: 0, name: arsenalName, harmful: true },
      lines: [`Hit this turn by: ${names.join(', ')}.`] };
    showTrapStacks(t, u);
  };
  // The same icon shows how many 'Twin Rising Dragons Trap' stacks Tenten has on them right now.
  const showTrapStacks = (t, u) => {
    const hits = t.effects.arsenalHits;
    if (!hits || hits.origin?.side !== u.side || hits.origin?.slot !== u.slot) return;
    hits.lines = [hits.lines[0], `Twin Rising Dragons Trap stacks: ${count(t, u, 'dragons')}.`];
  };
  // Throws `amount` different weapons at one enemy; true when any of them dealt damage.
  const throwWeapons = (g, u, target, amount) => {
    let damaged = false;
    for (const weapon of drawWeapons(g, amount)) {
      if (!u.hp || !target.hp) break;
      if (weapon.strike(g, u, target)) {
        damaged = true;
        noteWeaponHit(g, u, target, weapon.name);
      }
    }
    return damaged;
  };
  // Only one weapon a turn adds a trap stack, even when several of Tenten's skills hit the same enemy.
  const stackOncePerTurn = (g, u, target) => {
    const stacked = u.arsenalStackTurn ??= new Map();
    if (stacked.get(target) === g.turn) return;
    stacked.set(target, g.turn);
    setCount(target, u, 'dragons', count(target, u, 'dragons') + 1);
    displayWhile(g, u, target, () => u.hp > 0 && count(target, u, 'dragons') > 0);
    showTrapStacks(target, u);
  };
  const weaponVolley = (g, u, amount = 2) => {
    for (const target of allEnemies(g, u)) {
      if (throwWeapons(g, u, target, amount)) stackOncePerTurn(g, u, target);
    }
  };
  // Full Release: 1 weapon at each of 3 random enemies (the same enemy can be picked more than once).
  const scatterWeapons = (g, u) => {
    for (let throwNumber = 0; throwNumber < 3 && u.hp; throwNumber++) {
      const targets = living(g, 1 - u.side);
      if (!targets.length) return;
      const target = targets[Math.min(targets.length - 1, Math.floor(g.random() * targets.length))];
      if (throwWeapons(g, u, target, 1)) stackOncePerTurn(g, u, target);
    }
  };
  // Endless Arsenal and Single Volley throw 1 weapon each, plus 1 for every Full Release she has used (no cap).
  const arsenalWeapons = u => 1 + (u.arsenalBonus ?? 0);
  const singleVolley = enemies((g, u) => weaponVolley(g, u, arsenalWeapons(u)), { catalogIndex: 4 });
  const finalKenjutsu = enemy((g, u, t) => {
    const damage = hit(g, u, t, 35, 'piercingIgnoresGuard');
    if (damage && t.hp && t.hp <= 5 && !effect(g, t, 'survival')) defeat(g, t);
  }, { catalogIndex: 4, overrideCooldown: true, validTarget: (g, u, t) => u.lastHit?.get(t) === g.turn - 2 });
  const cleanseHarmful = (g, target) => {
    cleanseAffliction(g, target);
    for (const key of ['stun', 'weakness', 'exposed', 'ignoreHelpful', 'friendlyGuard', 'harmStun', 'supportStun',
      'stunSkillBlock', 'halfPower', 'harmTax', 'skillTax', 'genjutsuTax', 'forcedTarget', 'blind', 'delayCast', 'classWeakness',
      'classTax', 'supportTax', 'stunShortened', 'granite', 'daruiSoulNullification', 'gyukiSilence',
      'rangedExposure', 'poisonFragile']) delete target.effects[key];
    target.traps = target.traps.filter(entry => entry.owner.side === target.side);
    for (const [source] of target.marks) if (source.side !== target.side) target.marks.delete(source);
  };
  // Ohnoki: is he stunned in a way that stops Skyscraper (a Chakra, Ranged, Control harmful skill)?
  const skyscraperStunned = (g, u) => {
    if (!u.hp) return true;
    if (effect(g, u, 'stunImmune')) return false;
    if (effect(g, u, 'harmStun')) return true;
    const classes = ['chakra', 'ranged', 'control'];
    return (effect(g, u, 'stun') ?? []).some(type => type === 'all' ||
      (type.startsWith('non-') ? !classes.includes(type.slice(4)) : classes.includes(type)));
  };
  // Kisame (S): Samehada Ravage replaces 1000 Hungry Sharks once the sharks are out.
  const samehadaRavage = enemy((g, u, t) => {
    hit(g, u, t, 25, 'piercing');
    if (available(g, u, t)) disrupt(g, t, ['bloodline', 'ninjutsu'], u);
  }, { catalogIndex: 4 });
  // Shark Form Kisame (S) helpers.
  const holdsFighter = value => Boolean(value && typeof value === 'object' && 'fighter' in value);
  const samehadaSteal = (g, u, t) => heal(g, u, hit(g, u, t, 5, 'affliction'));
  const asPassive = (g, u, index, run) => {
    const saved = g.context;
    g.context = { source: u, classes: '', name: u.fighter.skills[index].name, index };
    try { run(); } finally { g.context = saved; }
  };
  // Shark Form Kisame: Predator Hunting picks a perfectly random living enemy, even an invulnerable one,
  // marks them for 2 turns and steals 15 health each turn for 3 turns; Kisame ignores stuns.
  const predatorHunting = self((g, u) => {
    const enemies = allEnemies(g, u);
    if (!enemies.length) return;
    const prey = enemies[Math.floor(g.random() * enemies.length)];
    mark(g, prey, u, 'samehadaFusion', 2);
    repeat(g, u, 3, () => { if (prey.hp && u.hp) heal(g, u, hit(g, u, prey, 15, 'affliction')); });
    apply(g, u, 'stunImmune', 3);
  }, { catalogIndex: 5 });
  // Steals the newest helpful skill's effects (or all of them) from an enemy.
  const stealHelpful = (g, u, t, all) => {
    const groups = new Map();
    for (const [key, entry] of Object.entries(t.effects)) {
      if (!entry?.origin || entry.origin.harmful || entry.until < g.turn || holdsFighter(entry.value)) continue;
      const id = `${entry.origin.side}:${entry.origin.slot}:${entry.origin.index}`;
      groups.set(id, [...(groups.get(id) ?? []), key]);
    }
    const keys = all ? [...groups.values()].flat() : [...groups.values()].at(-1) ?? [];
    for (const key of keys) {
      u.effects[key] = { ...t.effects[key] };
      delete t.effects[key];
    }
    if (all || !keys.length) {
      u.shields += t.shields;
      t.shields = 0;
    }
    if (all) {
      u.modifiers.push(...t.modifiers.filter(entry => entry.until >= g.turn));
      t.modifiers = [];
    }
  };
  // Removes every harmful effect from a fighter; returns the ones that can be passed on.
  const clearHarmful = (g, t) => {
    const moved = [];
    for (const [key, entry] of Object.entries(t.effects)) {
      if (!entry?.origin?.harmful || entry.until < g.turn) continue;
      if (!holdsFighter(entry.value)) moved.push([key, entry.value]);
      delete t.effects[key];
    }
    cleanseHarmful(g, t);
    return moved;
  };
  const goofyMine = 'goofyLandMines';
  const takeGoofyHarmfulEffect = (g, u) => {
    const status = Object.entries(u.effects).find(([key, entry]) => entry?.origin?.harmful && effect(g, u, key));
    if (status) {
      const [key, entry] = status;
      delete u.effects[key];
      return t => apply(g, t, key, (entry.until - g.turn + 1) / 2, entry.value, true);
    }
    const recurring = g.ticks.find(entry => entry.removable?.target === u && entry.removable.transferable)?.removable;
    if (recurring) {
      const ticks = g.ticks.filter(entry => entry.removable === recurring);
      g.ticks = g.ticks.filter(entry => entry.removable !== recurring);
      return t => {
        recurring.target = t;
        g.ticks.push(...ticks);
      };
    }
    for (const [source, marks] of u.marks) {
      if (source.side === u.side) continue;
      const name = Object.keys(marks).find(key => key !== goofyMine && marked(g, u, source, key));
      if (!name) continue;
      const duration = (marks[name] - g.turn + 1) / 2;
      delete marks[name];
      return t => mark(g, t, source, name, duration);
    }
  };
  const hasGoofyMine = (g, u, t) => marked(g, t, u, goofyMine);
  const goofyHiding = (g, u) => {
    apply(g, u, 'goofyUnderground', 1);
    if (!effect(g, u, 'goofyUnderground')) return;
    when(g, u, 'goofyWack', 1, 1);
    strikeAs(g, u, 'Explosive Land Mines', 4, 'chakra ranged instant', () => {
      for (const t of allEnemies(g, u)) {
        const stacks = hasGoofyMine(g, u, t) ? count(t, u, goofyMine) : 0;
        mark(g, t, u, goofyMine, Infinity);
        if (!hasGoofyMine(g, u, t)) continue;
        setCount(t, u, goofyMine, stacks + 1);
        if (count(t, u, 'goofyMineWatcher')) continue;
        setCount(t, u, 'goofyMineWatcher', 1);
        watchCasts(g, u, t, Infinity, (game, caster) => {
          if (!hasGoofyMine(game, u, caster)) return;
          const remaining = count(caster, u, goofyMine) - 1;
          setCount(caster, u, goofyMine, remaining);
          if (!remaining) delete caster.marks.get(u)[goofyMine];
          strikeAs(game, u, 'Explosive Land Mines', 4, 'chakra ranged instant',
            () => hit(game, u, caster, 5, 'piercingIgnoresGuard'));
        });
      }
    });
  };
  const goofyWack = enemy((g, u, t) => {
    u.goofyLastWack = { target: t, turn: g.turn };
    if (available(g, u, t)) {
      stun(g, t, 'all', 1);
      apply(g, t, 'goofyWackExposure', 1, true, true);
    }
    goofyHiding(g, u);
  }, { catalogIndex: 5, overrideCooldown: true,
    validTarget: (g, u, t) => !(u.goofyLastWack?.target === t && u.goofyLastWack.turn === g.turn - 2) });
  const susanooDamage = (target, amount) => amount + (target.hp <= 40 ? 10 : 0);
  const mountainCutter = enemies((g, u, targets) => targets.forEach(target =>
    hit(g, u, target, susanooDamage(target, 25), 'piercingIgnoresGuard')),
  { catalogIndex: 5, overrideCooldown: true, cannotReflect: true });
  function buildSusanooDefense(g, u, amount) {
    if (!u.hp) return;
    const barriers = u.barriers ??= [];
    let armor = barriers.find(barrier => barrier.perfectSusanoo);
    if (!armor) {
      armor = { points: 0, until: Infinity, perfectSusanoo: true, contributions: [] };
      barriers.push(armor);
    }
    const crossesThreshold = armor.points < 50 && armor.points + amount >= 50;
    armor.contributions.push({ points: amount, origin: skillOrigin(g, u) });
    armor.points += amount;
    if (crossesThreshold && !effect(g, u, 'perfectSusanoo')) {
      cleanseHarmful(g, u);
      credited(g, { source: u, index: 4, name: 'Passive: Perfect Susanoo' }, () => apply(g, u, 'perfectSusanoo', 4));
    }
  }
  const replaceWithMountainCutter = { replace: (g, u) => effect(g, u, 'perfectSusanoo') ? mountainCutter : null };
  const blackLightningPanthers = enemy((g, u, t) => {
    hit(g, u, t, 30, 'piercing');
    if (available(g, u, t)) apply(g, t, 'daruiSoulNullification', 1, true, true);
    later(g, u, 1, () => {
      const others = allEnemies(g, u).filter(enemy => enemy !== t);
      const distance = Math.min(...others.map(enemy => Math.abs(enemy.slot - t.slot)));
      others.filter(enemy => Math.abs(enemy.slot - t.slot) === distance)
        .forEach(enemy => hit(g, u, enemy, 15, 'piercing'));
    }).ignoresStun = true;
  }, { catalogIndex: 5, overrideCooldown: true });
  function destroyDestructibleDefense(g, target) {
    target.shields = 0;
    target.barriers = [];
    if (effect(g, target, 'jacket')?.points) {
      delete target.effects.jacket;
      delete target.effects.immunity;
    }
  }
  const lightningCloakActive = (_g, u) => Boolean(u.allianceLightningCloak);
  const lightningStraight = enemy((g, u, t) => hit(g, u, t, 25), { catalogIndex: 4 });
  const rebuildStoneGolem = defense => self((_g, u) => { u.stoneGolem = defense; });
  const rebuildSmallGolem = rebuildStoneGolem(25);
  // Dust Release: Reconstruction (catalog skill 5): Skyscraper becomes this for Ohnoki's next 2 turns. It keeps its
  // own cooldown, apart from Skyscraper's.
  const dustReconstruction = self((g, u) => {
    heal(g, u, 20);
    u.stoneGolem = Math.max(u.stoneGolem ?? 0, 25);
    cleanseHarmful(g, u);
    delete u.effects.ohnokiReconstruction;
  }, { catalogIndex: 5, cooldownSlot: 5 });
  // Ohnoki's Guardian: rebuilding the golem with it also cuts Guardian's cooldown by 2 turns.
  const rebuildGuardianGolem = self((g, u) => {
    u.stoneGolem = 35;
    u.cooldown[1] = Math.max(g.turn, u.cooldown[1] - 4);
  });
  const cinders = (g, u, t) => {
    if (t.hp > 60 || !t.hp) return;
    for (let round = 1; round <= 2; round++) later(g, u, round, () => hit(g, u, t, 5, 'affliction'), [t]);
  };
  const aoSeal = (g, u) => trap(g, u, u, 1, (_game, _source, _target, classes) => !classes.includes('mental'), { counter: true });
  const strider = (g, u, t, damage) => {
    t.shields = 0;
    t.barriers = [];
    t.modifiers = [];
    for (const key of ['jacket', 'hardGuard', 'clones', 'visionGuard', 'halfGuard']) delete t.effects[key];
    hit(g, u, t, damage, 'piercing');
  };
  const windRasengan = (damage, count) => enemy((g, u, t) => {
    hit(g, u, t, damage, 'piercing');
    if (!u.windClones) return;
    u.windClones = Math.max(0, u.windClones - 2);
    for (const enemy of allEnemies(g, u)) {
      if (!available(g, u, enemy)) continue;
      apply(g, enemy, 'weakness', 1, (effect(g, enemy, 'weakness') || 0) + 5 * count, true);
      later(g, u, 1, () => hit(g, u, enemy, 10 * count, 'piercing'));
    }
  });
  const gatherKyuubi = self((g, u) => {
    u.shields += 10;
    u.bombGathers = (u.bombGathers ?? 0) + 1;
    displayWhile(g, u, u, () => u.bombGathers > 0);
  }, { catalogIndex: 4, overrideCooldown: true, allow: (_g, u) => (u.bombGathers ?? 0) < 3 });
  const katon = enemy((g, u, t) => {
    hit(g, u, t, 20 + (t.oilOwners?.has(u) ? 10 : 0), 'affliction');
    u.readyKaton = false;
  }, { catalogIndex: 4, overrideCooldown: true });
  const sageShuriken = enemy((g, u, t) => {
    t.shields = 0;
    t.barriers = [];
    delete t.effects.jacket;
    hit(g, u, t, 50, 'piercingIgnoresGuard');
  }, { catalogIndex: 4, overrideCooldown: true });
  const sageBarrage = enemy((g, u, t) => {
    later(g, u, 1, () => hit(g, u, t, 30));
    trap(g, u, u, 1, () => true, { counter: true });
    delete u.effects.sageBarrage;
  }, { catalogIndex: 5, overrideCooldown: true });
  const extensiveKusanagi = (g, u, t) => {
    if (available(g, u, t)) stun(g, t, 'non-mental', 1);
    if (marked(g, t, u, 'extensiveKusanagi')) return;
    mark(g, t, u, 'extensiveKusanagi', 3);
    afflictionOverTime(g, u, t, 3, 10, true);
  };
  const snakeHorde = (g, u, t) => {
    if (available(g, u, t)) apply(g, t, 'stunShortened', 1, 1, true);
    hit(g, u, t, 20, 'affliction');
    if (t.hp) trap(g, u, t, 1, (game, _source, target) => {
      const name = 'Wave of Swords';
      const classes = 'affliction, instant, ranged.';
      const catalogIndex = u.fighter.skills.findIndex(skill => skill.name === name);
      const index = catalogIndex >= 0 ? catalogIndex : game.statusContext?.index ?? 1;
      const origin = { source: u, index, name };
      withStatusContext(game, origin, () => strikeAs(game, u, name, index, classes, () => {
        game.log.push(`${u.fighter.name} used ${name} on ${target.fighter.name}.`);
        game.battleCasts.push({ side: u.side, slot: u.slot, classes, targets: [{ side: target.side, slot: target.slot }] });
        apply(game, target, 'healBlock', 3, true, true);
        afflictionOverTime(game, u, target, 3, 5);
      }));
      return true;
    }, { outgoing: true });
  };
  const lightningBonus = u => {
    const bonus = 10 * (u.lightningStacks ?? 0);
    u.lightningStacks = 0;
    return bonus;
  };
  const lightningWave = (main, splash, type) => (g, u, target) => {
    const bonus = lightningBonus(u);
    allEnemies(g, u).forEach(t => hit(g, u, t, (t === target ? main : splash) + bonus, type));
    apply(g, u, 'afflictionGuard', 1);
  };
  const lightningBlade = (damage, weakness) => (g, u, t) => {
    if (available(g, u, t)) {
      apply(g, t, 'weakness', 1, weakness, true);
      apply(g, t, 'cooldownFreeze', 1, true, true);
    }
    hit(g, u, t, damage + lightningBonus(u), 'piercing');
  };
  const removeDefense = t => {
    if (t.susanoo?.points) return;
    t.shields = 0;
    t.barriers = [];
    delete t.effects.jacket;
  };
  const stripGuards = t => {
    removeDefense(t);
    t.modifiers = [];
    for (const key of ['hardGuard', 'halfGuard', 'clones', 'inner', 'visionGuard']) delete t.effects[key];
  };
  const susanooSharingan = self((g, u) => {
    u.susanooMangekyo = true; u.cooldown[2] = 0;
    displayWhile(g, u, u, () => u.susanooMangekyo && u.susanoo?.points > 0);
  },
    { catalogIndex: 4, overrideCooldown: true, allow: (_g, u) => !u.susanooMangekyo });
  const dustImplode = enemy((g, u, t) => {
    stripGuards(t);
    for (const key of ['invulnerable', 'absoluteGuard', 'classGuard', 'nonMentalGuard', 'nonAfflictionGuard', 'nonPhysicalGuard',
      'whirlwindGuard', 'immunity', 'reflectTo']) delete t.effects[key];
    t.traps = t.traps.filter(entry => entry.owner.side !== t.side);
    hit(g, u, t, 40, 'ignoresGuard');
  }, { catalogIndex: 4, overrideCooldown: true, validTarget: (g, u, t) => marked(g, t, u, 'dust') });
  const networkHealing = move('ally', (g, u, t) => {
    heal(g, t, 20);
    u.katsuyuHealth -= 20;
  }, { catalogIndex: 4, overrideCooldown: true });
  const flash = type => enemy((g, u, t) => {
    if (available(g, u, t)) stun(g, t, 'non-mental', 1);
    hit(g, u, t, 30, 'piercing');
  }, { catalogIndex: 4, overrideCooldown: true, cost: () => [type] });
  const flashes = [flash('bloodline'), flash('taijutsu'), flash('genjutsu')];
  const woodForm = (key, guardClass, action, followUp) => enemy((g, u, t) => {
    const rounds = effect(g, u, 'thousandHands') ? 3 : 2;
    apply(g, u, 'classGuard', rounds, [guardClass]);
    repeat(g, u, rounds, () => action(g, u, t));
    when(g, u, key, rounds, 2);
  }, {
    cost: (g, u, costs) => effect(g, u, 'thousandHands') ? minusRandom(costs) : costs,
    replace: (g, u) => effect(g, u, key) ? enemy(followUp, { overrideCooldown: true, cost: () => ['random'] }) : null,
  });
  // Deidara (S)'s clay phase for C1 and C2. A delayed cast can land after the phase has ended, and a mirrored one
  // is used by someone with no phase at all: those use the last phase he reached, or the first.
  const clayPhaseOf = (g, u) => effect(g, u, 'clayPhase') || u.clayPhaseLast || 2;
  // A copied or mirrored Armored Susanoo / Tsukumo, used by someone without the armor, counts as its first turn.
  const armoredSusanoo = enemy((g, u, t) => hit(g, u, t, 30 + 5 * ((g.turn - (u.madaraArmor?.start ?? g.turn)) / 2)),
    { catalogIndex: 4, overrideCooldown: true });
  const tsukumo = enemies((g, u, targets) => {
    const rounds = 1 + (g.turn - (u.shisuiArmor?.start ?? g.turn)) / 2;
    targets.forEach(t => {
      if (available(g, u, t)) apply(g, t, 'weakness', rounds, 5, true);
      hit(g, u, t, 15);
    });
  }, { catalogIndex: 4, overrideCooldown: true });
  const crystalBarrage = enemies((g, u, targets) => {
    targets.forEach(t => hit(g, u, t, marked(g, t, u, 'crystalDragon') ? 35 : 25));
    u.crystalBarrage = false;
  }, { catalogIndex: 4, overrideCooldown: true });
  const crystalBreak = enemy((g, u, t) => hit(g, u, t, 30, 'piercing'), {
    catalogIndex: 5, overrideCooldown: true, validTarget: (g, u, t) => marked(g, t, u, 'crystalPrison'),
  });
  const dragonMissile = enemy((g, u, t) => hit(g, u, t, 25, 'ignoresGuard'), { catalogIndex: 4, overrideCooldown: true });
  const finalArt = enemies((g, u, targets) => {
    targets.forEach(t => hit(g, u, t, 40, 'piercing'));
    defeat(g, u);
  }, { catalogIndex: 5, overrideCooldown: true });
  const venomStack = (g, u, t) => {
    if (!t.hp) return;
    setCount(t, u, 'tailVenom', count(t, u, 'tailVenom') + 1);
    for (const round of [1, 2]) later(g, u, round, () => hit(g, u, t, 5, 'affliction'), [t]);
  };
  const needleWaves = enemies((g, u, targets) => targets.forEach(t => {
    mark(g, t, u, 'needleUntil', 2);
    const entry = t.marks.get(u);
    if (entry?.needleUntil >= g.turn) entry.needles = 2;
  }), { catalogIndex: 4, overrideCooldown: true });
  const prostheticSenbon = enemies((g, u, targets) => {
    const wounds = targets.map(t => {
      const entry = t.marks.get(u);
      const amount = entry?.needleUntil >= g.turn ? entry.needles : 0;
      if (entry) entry.needles = 0;
      return [t, amount];
    });
    wounds.forEach(([t, amount]) => { if (amount) hit(g, u, t, 15 * amount, 'affliction'); });
    if (wounds.reduce((sum, [, amount]) => sum + amount, 0) >= 5) guard(g, u);
  }, { catalogIndex: 5, overrideCooldown: true });
  // Kazekage Puppeteer Sasori (S) (December 12 rework). Iron Sand stacks: u.sasoriSand (30 at most) plus the 20
  // that Chakra Overload adds for 2 turns (u.sasoriOverload), which are spent first. While Overload lasts, Iron Sand
  // can also grow past 30; once it ends, the extra stacks go and Iron Sand drops back to 30.
  const sasoriOverloaded = (g, u) => (u.sasoriOverloadUntil ?? -1) >= g.turn;
  const settleIronSand = (g, u) => {
    if (sasoriOverloaded(g, u)) return;
    u.sasoriOverload = 0;
    u.sasoriSand = Math.min(30, u.sasoriSand ?? 0);
  };
  const ironSandStacks = (g, u) => {
    settleIronSand(g, u);
    return (u.sasoriSand ?? 0) + (u.sasoriOverload ?? 0);
  };
  const gainIronSand = (g, u, stacks) => {
    settleIronSand(g, u);
    u.sasoriSand = Math.min(sasoriOverloaded(g, u) ? Infinity : 30, (u.sasoriSand ?? 0) + stacks);
  };
  // Iron Sand Block and Iron Sand World Method use up stacks, but work without them.
  const spendIronSand = (g, u, stacks) => {
    settleIronSand(g, u);
    const fromOverload = Math.min(u.sasoriOverload ?? 0, stacks);
    u.sasoriOverload = (u.sasoriOverload ?? 0) - fromOverload;
    u.sasoriSand = Math.max(0, (u.sasoriSand ?? 0) - (stacks - fromOverload));
  };
  // The passive's icon on Sasori, with his current stacks.
  const showIronSand = (g, u) => {
    if (u.effects.sasoriIronSand) return;
    const entry = { until: Infinity, value: true,
      origin: { side: u.side, slot: u.slot, index: 6, name: 'Passive: Iron Sand', harmful: false } };
    Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true, get: () => {
      const stacks = ironSandStacks(g, u);
      return [`${stacks} stack${stacks === 1 ? '' : 's'} of Iron Sand: ${Math.min(30, stacks)} unpierceable damage reduction.`];
    } });
    u.effects.sasoriIronSand = entry;
  };
  // Sasori's Barrier on an enemy: layers that stack, each absorbing that enemy's outgoing non-affliction damage
  // (combat.js) until it is used up or its skill ends. `key` is the skill's status on the enemy.
  const liveLayers = (g, t) => (t.outgoingBarriers ?? []).filter(layer => layer.until >= g.turn && layer.points > 0);
  const sasoriBarrierOn = (g, t, u, key) => liveLayers(g, t)
    .filter(layer => layer.owner === u && (!key || layer.key === key)).reduce((sum, layer) => sum + layer.points, 0);
  const giveSasoriBarrier = (g, u, t, key, points, until, rules = {}) => {
    if (g.context?.noEffects || !t.hp || !effect(g, t, key)) return;
    t.outgoingBarriers = [...liveLayers(g, t), { points, until, owner: u, key, ...rules }];
    const entry = t.effects[key];
    if (!Object.getOwnPropertyDescriptor(entry, 'lines')) {
      Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true,
        get: () => [`${sasoriBarrierOn(g, t, u, key)} Barrier from this skill (${sasoriBarrierOn(g, t, u)} from Sasori in all).`] });
    }
  };
  // Iron Sand Block's Barrier is permanent: its icon goes once that Barrier is used up.
  const clearSpentBarrier = (g, u) => living(g, 1 - u.side).forEach(t => {
    if (t.effects.sasoriIronSandBlock && !sasoriBarrierOn(g, t, u, 'sasoriIronSandBlock')) delete t.effects.sasoriIronSandBlock;
  });
  const poisonGasTrap = enemies((g, u, targets) => {
    const gassed = targets.filter(t => t.hp && marked(g, t, u, 'sasoriThousandHands'));
    gassed.forEach(t => {
      apply(g, t, 'sasoriPoisonGasTrap', 2, true, true);
      giveSasoriBarrier(g, u, t, 'sasoriPoisonGasTrap', 5, g.turn + 3);
    });
    repeat(g, u, 2, () => gassed.forEach(t => {
      if (!t.hp || !effect(g, t, 'sasoriPoisonGasTrap')) return;
      hit(g, u, t, sasoriBarrierOn(g, t, u), 'affliction');
      apply(g, t, 'cooldownFreeze', 1, true, true);
    }));
  }, { catalogIndex: 4, cooldownSlot: 4 });
  const ironSandWorld = enemies((g, u, targets) => {
    const caught = targets.filter(t => available(g, u, t));
    caught.forEach(t => apply(g, t, 'sasoriIronSandWorld', 3, true, true));
    const until = g.turn + 5;
    repeat(g, u, 3, () => {
      const stacks = ironSandStacks(g, u);
      caught.forEach(t => {
        if (!t.hp || !effect(g, t, 'sasoriIronSandWorld')) return;
        giveSasoriBarrier(g, u, t, 'sasoriIronSandWorld', 10, until);
        hit(g, u, t, sasoriBarrierOn(g, t, u) + stacks, 'piercing');
      });
      spendIronSand(g, u, 10);
    });
  }, { catalogIndex: 5, cooldownSlot: 5 });
  // True Form Sasori (S). Flamethrower Jets and High-Pressure Water Jets share skill slot 1 and run on charges: each
  // use spends one, and when the last is spent the slot switches to the other skill with 2 fresh charges.
  const credited = (g, origin, run) => {
    const before = g.statusContext;
    g.statusContext = origin;
    try { return run(); } finally { if (before) g.statusContext = before; else delete g.statusContext; }
  };
  const jetCharges = u => u.sasoriJetCharges ??= 2;
  const showJetCharges = (g, u) => {
    if (u.effects.sasoriJets) return;
    const entry = { until: Infinity, value: true };
    Object.defineProperty(entry, 'origin', { enumerable: true, get: () => u.sasoriWaterJets
      ? { side: u.side, slot: u.slot, index: 4, name: 'High-Pressure Water Jets', harmful: false }
      : { side: u.side, slot: u.slot, index: 0, name: 'Flamethrower Jets', harmful: false } });
    Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true, get: () => {
      const charges = jetCharges(u);
      return [`${charges} charge${charges === 1 ? '' : 's'} left before switching to ` +
        `'${u.sasoriWaterJets ? 'Flamethrower Jets' : 'High-Pressure Water Jets'}'.`];
    } });
    u.effects.sasoriJets = entry;
  };
  const spendJetCharge = (g, u) => {
    u.sasoriJetCharges = jetCharges(u) - 1;
    if (u.sasoriJetCharges > 0) return;
    u.sasoriWaterJets = !u.sasoriWaterJets;
    u.sasoriJetCharges = 2;
  };
  const wireOrigin = u => ({ source: u, index: 1, name: 'Poison-Drenched Wire' });
  // Poison-Drenched Wire on `t`: hits left (after the one when it is used). Ends with a 1-turn stun when it runs out.
  const sasoriWireOn = (g, t, u) => {
    const state = effect(g, t, 'sasoriWire');
    return state?.owner === u && state.left > 0 ? state : null;
  };
  const wireHit = (g, state, t) => {
    state.ownHit = true;
    try { hit(g, state.owner, t, 5, 'affliction'); } finally { state.ownHit = false; }
  };
  const shortenWire = (g, state, t) => {
    state.left = Math.max(0, state.left - 1);
    if (t.effects.sasoriWire?.value === state) t.effects.sasoriWire.until = state.left ? g.turn + state.left * 2 : g.turn;
    if (state.left || !t.hp) return;
    state.over = true;
    delete t.effects.sasoriWire;
    if (t.hp) credited(g, wireOrigin(state.owner), () => stun(g, t, 'all', 1));
  };
  const poisonWire = (g, u, t) => {
    const old = effect(g, t, 'sasoriWire');
    if (old) old.over = true;
    const state = { owner: u, left: 3 };
    apply(g, t, 'sasoriWire', 4, state, true);
    if (t.effects.sasoriWire?.value !== state) return wireHit(g, state, t);
    (t.afflictionWatchers ??= []).push((game, _source) => {
      if (state.over || state.ownHit || !t.hp || effect(game, t, 'sasoriWire') !== state) return;
      shortenWire(game, state, t);
      if (t.hp) wireHit(game, state, t);
    });
    wireHit(g, state, t);
    recurring(g, u, () => !state.over && t.hp && effect(g, t, 'sasoriWire') === state, () => {
      wireHit(g, state, t);
      if (!state.over && t.hp) shortenWire(g, state, t);
    });
  };
  const danceActive = (g, u) => {
    const dance = u.sasoriDance;
    return Boolean(dance && dance.points > 0 && dance.until >= g.turn);
  };
  // Red Secret Technique: Dance of 100 Puppets: a random enemy, twice as likely if Sasori's wire is on them.
  const puppetDanceTarget = (g, u) => {
    const pool = allEnemies(g, u).flatMap(t => sasoriWireOn(g, t, u) ? [t, t] : [t]);
    return pool[Math.floor(g.random() * pool.length)];
  };
  const puppetDanceStrike = (g, u, dance) => {
    const t = puppetDanceTarget(g, u);
    if (t) credited(g, { source: u, index: 3, name: 'Red Secret Technique: Dance of 100 Puppets' }, () => {
      hit(g, u, t, 15, 'ignoresGuard');
      hit(g, u, t, 10, 'afflictionIgnoresGuard');
    });
    dance.points = Math.max(0, dance.points - 25);
  };
  const highPressureWaterJets = enemy((g, u, primary) => {
    spendJetCharge(g, u);
    const jets = () => {
      const stunnedBonus = t => effect(g, t, 'stun') ? 5 : 0;
      if (primary.hp) hit(g, u, primary, 15 + stunnedBonus(primary), 'affliction');
      const others = allEnemies(g, u).filter(t => t !== primary);
      const open = others.filter(t => !effect(g, t, 'invulnerable'));
      const pool = open.length ? open : others;
      const secondary = pool[Math.floor(g.random() * pool.length)];
      if (secondary) hit(g, u, secondary, 10 + stunnedBonus(secondary), 'piercing');
    };
    jets();
    tick(g, u, 2, jets);
  }, { catalogIndex: 4 });
  const zukokku = enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 15, 'affliction')),
    { catalogIndex: 4, overrideCooldown: true });
  const infernoGust = enemy((g, u, target) => allEnemies(g, u).forEach(t => hit(g, u, t, t === target ? 40 : 15)),
    { catalogIndex: 5, overrideCooldown: true });
  const overexertion = bonus => enemy((g, u, t) => {
    hit(g, u, t, 20);
    bonus(g, u, t);
  }, { catalogIndex: 4, overrideCooldown: true });
  const burnOverexertion = overexertion((g, u, t) => mark(g, t, u, 'fieldOverexertion', Infinity));
  const healOverexertion = overexertion((g, u) => heal(g, u, 15));
  const cleanseOverexertion = overexertion(cleanseHarmful);
  const selectAnimal = (key, replacement = {}) => self((_g, u) => {
    (u.selectedAnimals ??= new Set()).add(key);
  }, {
    allow: (g, u) => !u.selectedAnimals?.has(key) && (u.animalLocks?.get(key) ?? -1) <= g.turn,
    ...replacement,
  });
  const selectRhino = selectAnimal('rhino', { catalogIndex: 4 });
  const crownShockwave = enemies((g, u, targets) => {
    targets.forEach(t => hit(g, u, t, 20));
    later(g, u, 1, () => targets.forEach(t => hit(g, u, t, 5, 'affliction')), targets);
    u.crownReady = false;
  }, { catalogIndex: 4, overrideCooldown: true });
  const soulSteal = enemy((g, u, t) => {
    heal(g, u, hit(g, u, t, 20, 'affliction'));
    hit(g, u, t, 15, 'affliction');
    if (t.hp > 0 && t.hp <= 5) defeat(g, t);
  }, { catalogIndex: 4, overrideCooldown: true, validTarget: (g, u, t) => marked(g, t, u, 'mindInvasion') });
  const brainPlunderSoulSteal = {
    ...soulSteal,
    validTarget: (g, u, t) => marked(g, t, u, 'brainPlunder'),
  };
  const shinraTensei = enemies((g, u, targets) => {
    targets.forEach(t => hit(g, u, t, 30));
    guard(g, u);
    delete u.effects.shinraTensei;
  }, { catalogIndex: 4, overrideCooldown: true });
  const chibakuTensei = enemies((g, u, targets) => {
    targets.forEach(t => {
      hit(g, u, t, 30);
      apply(g, t, 'weakness', 1, 5, true);
    });
    delete u.effects.chibakuTensei;
  }, { catalogIndex: 5, overrideCooldown: true });
  const parasiticGrab = enemy((g, u, t) => {
    apply(g, t, 'forcedTarget', 1, u, true);
    mark(g, t, u, 'parasiticGrab', 2);
  }, { catalogIndex: 4, overrideCooldown: true });
  const bijuudama = enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 35, 'piercing')),
    { catalogIndex: 4, overrideCooldown: true });
  const hiddenIzanagi = self((g, u) => {
    u.hiddenIzanagiUsed = true;
    const health = u.tobiStoredHealth;
    // A pending revive keeps Tobi's team in the match even if everyone is down meanwhile.
    Object.assign(later(g, u, 2, () => { u.hp = health; }), { resolveWhileDefeated: true, keepsTeamAlive: true });
  }, { catalogIndex: 4, overrideCooldown: true, allow: (_g, u) => !u.hiddenIzanagiUsed });
  const detonatePaper = enemies((g, u, targets) => {
    targets.filter(t => marked(g, t, u, 'paperOcean')).forEach(t => {
      stun(g, t, 'all', 2);
      hit(g, u, t, 20);
    });
    delete u.effects.paperOcean;
  }, { catalogIndex: 4, overrideCooldown: true });
  const planetary = enemy((g, u, t) => {
    hit(g, u, t, 35);
    if (!t.hp) {
      apply(g, u, 'power', 2, 10);
      apply(g, u, 'survival', 2);
    }
  }, { catalogIndex: 4, overrideCooldown: true });
  const miniBijuudama = enemy((g, u, t) => {
    hit(g, u, t, 35, 'affliction');
    apply(g, t, 'weakness', 1, 10, true);
    apply(g, t, 'skillTax', 1, 1, true);
  }, { catalogIndex: 5, overrideCooldown: true });
  const miniShuriken = enemy((g, u, t) => { removeDefense(t); hit(g, u, t, 15, 'piercing'); },
    { catalogIndex: 6, overrideCooldown: true });
  const hundredHeal = self((g, u) => { cleanseHarmful(g, u); heal(g, u, 25); },
    { overrideCooldown: true, cost: () => [] });
  const superiorHealing = (g, _u, t) => { heal(g, t, Math.floor((100 - t.hp) / 2)); cleanseAffliction(g, t); };
  const cableLeech = (g, u, t) => {
    const stacks = count(t, u, 'cableLeech');
    if (stacks) heal(g, u, hit(g, u, t, 5 * stacks, 'affliction'));
  };
  const tacticalBind = enemies((g, u, targets) => targets.filter(t => marked(g, t, u, 'tacticalRange')).forEach(t => {
    if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 2);
    hit(g, u, t, 30);
  }), { catalogIndex: 4, overrideCooldown: true,
    allow: (g, u) => allEnemies(g, u).some(t => marked(g, t, u, 'tacticalRange')) });
  const superPunch = enemy((g, u, t) => {
    cleanseHarmful(g, u);
    hit(g, u, t, 30);
    u.extraRandomCost = (u.extraRandomCost ?? 0) + 2;
  }, { catalogIndex: 4 });
  const insectAssault = enemy((g, u, t) => {
    mark(g, t, u, 'insectAssault', 3);
    afflictionOverTime(g, u, t, 3, 10);
  }, { validTarget: (g, u, t) => !marked(g, t, u, 'insectAssault') });
  const lionStrike = (damage, upgradedDamage = damage) => (g, u, t) => {
    const improved = effect(g, u, 'enhancedVision');
    if (improved || available(g, u, t)) disrupt(g, t, improved ? chakraTypes : ['taijutsu', 'ninjutsu'], u);
    hit(g, u, t, improved ? upgradedDamage : damage, 'piercing');
  };
  const chakraLionAttack = enemy(lionStrike(25), { catalogIndex: 4, overrideCooldown: true });
  const tailRotatingFang = enemy((g, u, t) => {
    hit(g, u, t, 45, 'piercing');
    guard(g, u);
    u.tailFatigue = (u.tailFatigue ?? 0) + 1;
    t.tailFatigue = (t.tailFatigue ?? 0) + 1;
  }, { catalogIndex: 4, overrideCooldown: true });
  const fallenAllies = (g, u) => g.teams[u.side].filter(t => !t.hp).length;
  const fateOfHisOwn = move('ally', (g, u, t) => {
    u.fateUsed = true;
    apply(g, t, 'reflectTo', Infinity, u);
  }, { catalogIndex: 5, overrideCooldown: true, allow: (_g, u) => !u.fateUsed, validTarget: (_g, u, t) => u !== t });
  const fatalSting = enemy((g, u, t) => {
    if (available(g, u, t)) apply(g, t, 'damageCap', 1, 10, true);
    hit(g, u, t, marked(g, t, u, 'stingPierce') ? 40 : 25, 'piercing');
  }, { catalogIndex: 4, overrideCooldown: true });
  const versionOneLariat = enemy((g, u, t) => {
    hit(g, u, t, marked(g, t, u, 'stingPierce') ? 35 : 25, 'piercing');
  }, { catalogIndex: 5, cooldownSlot: 5, cannotReflect: true });
  const mainClasses = ['physical', 'chakra', 'mental', 'affliction'];
  // Sleeping Forest Pollen: hits every enemy not already affected.
  const pollenOne = (g, u, t) => {
    mark(g, t, u, 'sleepingForestPollen', 3);
    afflictionOverTime(g, u, t, 3, 5);
    trap(g, u, t, 3, (game, _source, target, classes) => {
      const type = mainClasses.find(candidate => classes.startsWith(candidate))
        ?? mainClasses.find(candidate => classes.includes(candidate));
      if (type && !effect(game, target, 'stunImmune') && !effect(game, target, 'immunity')) {
        const previous = effect(game, target, 'stun') ?? [];
        stun(game, target, type, 1);
        if (effect(game, target, 'stun') !== previous && target.effects.stun) target.effects.stun.until++;
      }
      return false;
    }, { outgoing: true });
  };
  const sleepingForestPollen = enemies((g, u, targets) => {
    targets.filter(t => !marked(g, t, u, 'sleepingForestPollen')).forEach(t => pollenOne(g, u, t));
  }, {
    catalogIndex: 4,
    overrideCooldown: true,
    allow: (g, u) => living(g, 1 - u.side).some(t => !marked(g, t, u, 'sleepingForestPollen')),
  });
  const madaraWoodDragon = enemy((g, u, t) => {
    if (available(g, u, t)) disrupt(g, t, ['taijutsu', 'ninjutsu', 'genjutsu'], u, true);
    hit(g, u, t, 35);
    u.shields += 15;
  }, {
    catalogIndex: 5, overrideCooldown: true,
    cost: (g, u, base) => effect(g, u, 'deepForest') ? ['bloodline', 'random'] : base,
  });
  const madaraEntangle = (g, u, t) => {
    if (available(g, u, t)) apply(g, t, 'harmStun', 1, true, true);
    hit(g, u, t, 15, 'piercing');
  };
  const explosionCharge = (key, detonate) => self((g, u) => {
    const armor = { points: 10, until: Infinity, origin: skillOrigin(g, u), onBreak: source => {
      if (u[key] === armor) { u[key] = null; detonate(g, u, source); }
    } };
    (u.barriers ??= []).push(armor);
    u[key] = armor;
  });
  const silentPrimer = (g, u, t) => hit(g, u, t, 15, 'piercing');
  const silentChain = (g, u, t) => {
    hit(g, u, t, 10, 'affliction');
    recurring(g, u, () => t.hp, () => hit(g, u, t, 10, 'affliction'));
  };
  const hairSpikes = (g, u, t) => {
    if (!t.hp) return;
    setCount(t, u, 'hairSpikes', count(t, u, 'hairSpikes') + 1);
    recurring(g, u, () => t.hp, () => hit(g, u, t, 2, 'piercing'),
      u.fighter.id === '/chars/edo-tensei-fuguki-(s)' ? { target: t, index: 4, name: 'Hair Spikes' } : undefined);
  };
  const wireString = (g, u, t) => {
    if (available(g, u, t)) {
      setCount(t, u, 'wireString', count(t, u, 'wireString') + 1);
      mark(g, t, u, 'wireDamage', Infinity);
    }
  };
  const markBomb = (t, u, amount) => setCount(t, u, 'katsu', count(t, u, 'katsu') + amount);
  // Copied by someone else (Kakashi) these have no Sharingan record of their own: start one.
  const izanami = enemy((g, u, t) => {
    (u.sharinganUsed ??= new Set()).add(6);
    trap(g, u, t, Infinity, (game, _source, target, _classes, { skill }) => {
      target.izanamiLocks ??= {};
      target.izanamiLocks[game.context.index] = game.turn + 2 * (3 + (Number(skill.cooldown) || 0));
      return true;
    }, { outgoing: true, counter: true });
  }, { catalogIndex: 6, overrideCooldown: true });
  const edoMangekyou = enemy((g, u, t) => {
    (u.sharinganUsed ??= new Set()).add(4);
    hit(g, u, t, 20, 'affliction');
    stun(g, t, 'all', 1);
    recurring(g, u, () => t.hp, () => hit(g, u, t, 5, 'affliction'));
  }, { catalogIndex: 4, overrideCooldown: true });
  const edoKoto = move('ally', (g, u, t) => {
    (u.sharinganUsed ??= new Set()).add(5);
    apply(g, t, 'edoKoto', Infinity);
  }, { catalogIndex: 5, overrideCooldown: true });
  const edoSharingan = { 4: edoMangekyou, 5: edoKoto, 6: izanami };
  const yasaka = enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 40, 'piercing')),
    { catalogIndex: 4, overrideCooldown: true });
  const threeFinger = self((g, u) => {
    changedDamage(g, u, Infinity, 15);
    u.nukiteStage = 2;
  }, { catalogIndex: 4, overrideCooldown: true });
  const hostageDrain = enemy((g, u, t) => {
    heal(g, u, hit(g, u, t, 10, 'affliction'));
    disrupt(g, t, ['bloodline', 'genjutsu'], u, true);
    setCount(t, u, 'darkUnseal', count(t, u, 'darkUnseal') + 1);
  }, { catalogIndex: 4, overrideCooldown: true, validTarget: (g, u, t) => marked(g, t, u, 'hostage') });
  const webStack = (t, u) => setCount(t, u, 'edoWeb', count(t, u, 'edoWeb') + 1);
  const stickyArrow = enemy((g, u, t) => {
    removeDefense(t);
    hit(g, u, t, 25 + 10 * count(t, u, 'edoWeb'), 'piercing');
    setCount(t, u, 'edoWeb', 0);
  }, { catalogIndex: 4, overrideCooldown: true });
  const clayClone = enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
    if (!harmful) return false;
    hit(game, u, target, 20, 'piercing');
    return true;
  }, { outgoing: true, counter: true }), { catalogIndex: 4, overrideCooldown: true });
  const edoTotsuka = enemy((g, u, t) => {
    hit(g, u, t, 20, 'piercing'); disrupt(g, t, ['bloodline', 'genjutsu'], u);
  }, { catalogIndex: 5, overrideCooldown: true });
  const flameMask = enemy((g, u, t) => {
    hit(g, u, t, 20, 'affliction'); apply(g, t, 'supportStun', 1, true, true);
  }, { catalogIndex: 6, overrideCooldown: true });
  const humanPathCopy = enemy((g, u, t) => {
    heal(g, u, hit(g, u, t, 20, 'affliction')); apply(g, t, 'harmStun', 1, true, true);
  }, { catalogIndex: 7, overrideCooldown: true });
  const storeMirror = (u, move, skill = move?.copiedSkill) => {
    if (move?.target === 'enemy' && skill) (u.mirrorStore ??= []).push({ ...move, copiedSkill: skill });
  };
  const mirrorGuard = (g, u) => {
    if (u.mirrorGuardUntil > g.turn) return;
    u.mirrorGuardUntil = g.turn + 4;
    trap(g, u, u, 1, (game, _source, target, classes, { skill }) => {
      if (!classes.includes('physical') && !classes.includes('chakra')) return false;
      storeMirror(u, game.context.move, skill);
      (game.context.nullify ??= new Set()).add(target);
    });
  };
  const masteredPalm = enemy((g, u, t) => {
    hit(g, u, t, 30, 'piercing');
    const before = g.ticks.length;
    g.ticks = g.ticks.filter(entry => !(entry.source === t && entry.delayedCast));
    if (g.ticks.length < before) stun(g, t, 'all', 1);
  }, { catalogIndex: 4, overrideCooldown: true });
  const equalize = (u, t) => { u.hp = t.hp = Math.ceil((u.hp + t.hp) / 2); };
  const snakeBite = enemy((g, u, t) => {
    equalize(u, t);
    heal(g, u, hit(g, u, t, 25, 'affliction'));
  }, { catalogIndex: 5, overrideCooldown: true });
  const statueChains = (g, u, t) => {
    heal(g, u, hit(g, u, t, 15, 'affliction'));
    if (t.hp) trap(g, u, t, 1, () => { u.storedBloodline = (u.storedBloodline ?? 0) + 1; }, { outgoing: true });
  };
  const protectHabanero = (g, u) => {
    const ally = effect(g, u, 'habanero');
    if (ally?.hp) heal(g, ally, 15);
  };
  const concealedAttack = enemy((g, u, t) => {
    hit(g, u, t, 20);
    const allies = living(g, u.side);
    shieldAlly(g, allies[Math.floor(g.random() * allies.length)]);
  }, { catalogIndex: 4, overrideCooldown: true });

  const chirikuStance = (g, u, rage) => {
    if (g.context?.noEffects) return;
    const key = rage ? 'chirikuRage' : 'chirikuTranquility';
    delete u.effects[rage ? 'chirikuTranquility' : 'chirikuRage'];
    strikeAs(g, u, rage ? 'Face of Rage' : 'Face of Tranquility', rage ? 4 : 5, 'passive instant',
      () => apply(g, u, key, Infinity));
  };
  const ragingFist = (g, u, targets) => {
    targets.forEach(target => hit(g, u, target, 30));
    if (!effect(g, u, 'chirikuRage')) {
      const markedEnemies = targets.filter(target => target.side !== u.side && available(g, u, target));
      if (markedEnemies.length) hidden(g, u, 'chirikuReflection', 1, markedEnemies);
    }
    chirikuStance(g, u, true);
  };
  const peacefulProtection = (g, u, target) => {
    if (g.context?.noEffects || !target.hp || (target !== u && effect(g, target, 'friendlyGuard'))) return;
    barrier(g, target, 15, 1);
    trap(g, u, target, 1, (game, source) => {
      if (source.side !== u.side) {
        strikeAs(game, u, 'Peaceful Palm', 1, 'mental ranged instant', () => hit(game, u, source, 15));
      }
      return false;
    });
  };
  const peacefulPalm = (g, u, target) => {
    if (target.side === u.side) peacefulProtection(g, u, target);
    else {
      hit(g, u, target, 15);
      if (!g.context?.noEffects) barrier(g, u, 15, 1);
    }
    chirikuStance(g, u, false);
  };
  const offensivePeacefulPalm = move('any', peacefulPalm);
  const wideRagingFist = enemies(ragingFist);
  const widePeacefulPalm = enemies((g, u, targets) => {
    living(g, u.side).forEach(ally => peacefulProtection(g, u, ally));
    targets.forEach(target => hit(g, u, target, 15));
    chirikuStance(g, u, false);
  });

  const monsterThreadsDamage = u => 15 + 5 * (u.monsterThreadsUses ?? 0);
  const monsterMaskStrike = (g, u, target, sequence) => {
    const masks = effect(g, u, 'monsterMasks');
    if (!u.hp || !target?.hp || !masks) return;
    const fire = masks[sequence]++ % 2 === 0;
    const classes = fire ? 'affliction ranged instant' : 'physical ranged instant';
    strikeAs(g, u, 'Fire and Air Masks', 2, classes, () =>
      hit(g, u, target, fire ? 15 : 20, fire ? 'affliction' : 'piercing'));
  };

  const pendingAnbuTechnique = (g, captain) => {
    const pending = captain.anbuTechnique;
    return pending?.target.hp && marked(g, pending.target, captain, pending.name) ? pending : null;
  };
  const activateAnbuTechnique = (g, captain, pending) => {
    const { target, name, index, classes, action, requiredSeals } = pending;
    if (pending.seals < requiredSeals(g, target)) return;
    delete target.marks.get(captain)[name];
    delete captain.anbuTechnique;
    strikeAs(g, captain, name, index, classes, () => {
      if (available(g, captain, target)) action(g, captain, target);
    });
  };
  const anbuSeal = (g, caster) => {
    if (g.context?.noEffects) return;
    for (const captain of living(g, caster.side)) {
      const pending = pendingAnbuTechnique(g, captain);
      if (!pending) continue;
      pending.seals++;
      activateAnbuTechnique(g, captain, pending);
    }
  };
  const anbuMark = (name, index, classes, action, requiredSeals = () => 2, validTarget) => enemy((g, u, target) => {
    if (!available(g, u, target)) return;
    mark(g, target, u, name, Infinity);
    if (marked(g, target, u, name)) u.anbuTechnique = { target, name, index, classes, action, requiredSeals, seals: 0 };
  }, { allow: (g, u) => !pendingAnbuTechnique(g, u), validTarget });
  const windGuillotine = anbuMark('Wind Guillotine', 1, 'chakra instant ranged', (g, u, target) => {
    hit(g, u, target, 50, 'piercing');
    apply(g, target, 'windGuillotineWeakness', Infinity,
      (effect(g, target, 'windGuillotineWeakness') ?? 0) + 10, true);
  });
  const droppingLid = anbuMark('Dropping Lid', 1, 'physical ranged instant', (g, u, target) => {
    stun(g, target, 'all', 1);
    hit(g, u, target, 40);
    g.ticks = g.ticks.filter(entry => entry.source !== target || !entry.delayedCast);
  });
  const friedPottery = anbuMark('Fried Pottery', 2, 'affliction instant ranged', (g, u, target) => {
    if (effect(g, target, 'friedPotteryBurn')) return;
    hit(g, u, target, 20, 'affliction');
    apply(g, target, 'friedPotteryBurn', Infinity, true, true);
    if (!effect(g, target, 'friedPotteryBurn')) return;
    g.recurring.push({
      source: u, persistsAfterDefeat: true,
      active: () => target.hp && effect(g, target, 'friedPotteryBurn'),
      run: () => strikeAs(g, u, 'Fried Pottery', 2, 'affliction instant ranged', () => hit(g, u, target, 15, 'affliction')),
    });
  }, (g, target) => effect(g, target, 'brickOven') > 0 ? 1 : 2,
  (g, _u, target) => !effect(g, target, 'friedPotteryBurn'));
  const stickyEarthDrop = enemy((g, u, target) => {
    const boosted = Boolean(window(g, u, 'boarPortal'));
    const damageType = boosted ? 'ignoresGuard' : 'normal';
    hit(g, u, target, 15, damageType);
    if (!boosted && !available(g, u, target)) return;
    apply(g, target, 'stickyEarthDrop', 2, true, true);
    if (effect(g, target, 'stickyEarthDrop')) {
      tick(g, u, 2, () => hit(g, u, target, 15, damageType), () => effect(g, target, 'stickyEarthDrop'));
    }
  }, {
    validTarget: (g, _u, target) => !effect(g, target, 'stickyEarthDrop'),
    cost: (g, u, costs) => window(g, u, 'boarPortal') ? minusRandom(costs) : costs,
    // Space Time Portal: on the next turn it ignores invulnerability.
    ignoresInvulnerability: (g, u) => Boolean(window(g, u, 'boarPortal')),
  });
  const sixteenPillarBind = enemy((g, u, target) => {
    const damagePerLayer = () => effect(g, target, 'stun')?.length ? 10 : 5;
    hit(g, u, target, damagePerLayer(), 'piercing');
    if (g.context?.noEffects || !available(g, u, target)) return;
    if (!marked(g, target, u, 'sixteenPillarBind')) {
      mark(g, target, u, 'sixteenPillarBind', Infinity);
      if (!marked(g, target, u, 'sixteenPillarBind')) return;
      setCount(target, u, 'sixteenPillarBind', 0);
      recurring(g, u, () => target.hp && marked(g, target, u, 'sixteenPillarBind'),
        () => strikeAs(g, u, 'Sixteen Pillar Bind', 0, 'chakra instant ranged', () =>
          hit(g, u, target, damagePerLayer() * count(target, u, 'sixteenPillarBind'), 'piercing')));
    }
    setCount(target, u, 'sixteenPillarBind', count(target, u, 'sixteenPillarBind') + 1);
  });

  const tenTailsRod = enemy((g, u, target) => {
    const damage = hit(g, u, target, 15 + 10 * (u.tenTailsRodUses ?? 0), 'unignorableAffliction');
    if (damage && target.hp && !g.context?.noEffects) {
      target.hpCap = Math.min(target.hpCap ?? 100, target.hp);
      displayWhile(g, u, target, () => target.hpCap < 100);
    }
  }, {
    tenTailsRod: true,
    cost: (_g, u, costs) => {
      let discount = u.tenTailsRodDiscount ?? 0;
      const scaledCosts = costs.concat(Array(u.tenTailsRodUses ?? 0).fill('random'));
      return scaledCosts.filter(type => {
        if (type !== 'random' || discount === 0) return true;
        discount--;
        return false;
      });
    },
  });
  const tenTailsBombs = enemies((g, u, targets) => {
    const allies = living(g, u.side);
    for (const target of [...targets, ...allies]) hit(g, u, target, 50);
  }, { catalogIndex: 4, cooldownSlot: 4, cannotReflect: true });
  const tenTailsFormation = self((g, u) => {
    if (g.context?.noEffects) return;
    u.tenTailsFormation = [];
    for (const ally of living(g, u.side)) {
      const layer = { points: 25, until: g.turn + 5 };
      (ally.barriers ??= []).push(layer);
      u.tenTailsFormation.push({ target: ally, layer, friendly: true });
    }
    for (const target of allEnemies(g, u)) {
      if (!available(g, u, target)) continue;
      const layer = { points: 25, until: g.turn + 5 };
      apply(g, target, 'outgoingBarrier', 3, layer, true);
      if (effect(g, target, 'outgoingBarrier') === layer) u.tenTailsFormation.push({ target, layer });
    }
  }, {
    replace: (g, u) => u.tenTailsFormation?.some(({ target, layer, friendly }) =>
      target.hp && layer.points > 0 && layer.until >= g.turn &&
      (friendly ? target.barriers?.includes(layer) : effect(g, target, 'outgoingBarrier') === layer)) ? tenTailsBombs : null,
  });
  const tenTailsShield = self((g, u) => apply(g, u, 'tenTailsShield', 1), {
    tenTailsShield: true,
    cost: (g, u, costs) => last(g, u, 3) ? costs.concat(Array(u.tenTailsShieldUses ?? 0).fill('random')) : costs,
  });

  // The Reaper of Death. Health and chakra he steals are kept on him (u.reaperHealth, u.reaperChakra) until
  // Reaper Sealing hands them to an ally (or himself) or turns them on an enemy.
  const showReaperStore = (g, u) => {
    const health = u.reaperHealth ?? 0;
    const stored = u.reaperChakra ?? [];
    if (!health && !stored.length) {
      delete u.effects.reaperStore;
      return;
    }
    const parts = [`${health} health`];
    if (stored.length) parts.push(`${stored.length} chakra (${stored.join(', ')})`);
    u.effects.reaperStore = { until: Infinity, value: health,
      origin: { side: u.side, slot: u.slot, index: 2, name: 'Reaper Sealing', harmful: false },
      lines: [`Set aside for 'Reaper Sealing': ${parts.join(' and ')}.`] };
  };
  // Removes one chakra of the allowed types from `t` and returns its type (or null when none was removed).
  const reaperDrain = (g, u, t, allowed) => {
    const before = g.chakraLosses.length;
    disrupt(g, t, allowed, u);
    return g.chakraLosses.length > before ? g.chakraLosses[g.chakraLosses.length - 1].type : null;
  };
  const soulSnatch = enemy((g, u, t) => {
    const grasp = effect(g, u, 'spiritGrasp');
    const hand = effect(g, u, 'reaperHand');
    const dealt = hit(g, u, t, hand ? 25 : 20, 'ignoresGuard');
    // 10 destructible defense until his next turn (beforeTurn clears what is left).
    u.shields += 10;
    u.reaperShieldTurn = g.turn;
    if (dealt && t.hp && !g.context?.noEffects) {
      t.hpCap = Math.max(1, (t.hpCap ?? 100) - dealt);
      t.effects.soulSnatched = { until: Infinity, value: t.hpCap,
        origin: { side: u.side, slot: u.slot, index: 0, name: 'Soul Snatch', harmful: true },
        lines: [`Maximum health lowered to ${t.hpCap}.`] };
    }
    if (dealt && grasp?.hp) heal(g, grasp, dealt);
    else if (dealt) u.reaperHealth = (u.reaperHealth ?? 0) + dealt;
    const drained = [];
    if (grasp) drained.push(reaperDrain(g, u, t, ['taijutsu', 'genjutsu']));
    if (hand) drained.push(reaperDrain(g, u, t, ['ninjutsu', 'bloodline']));
    u.reaperChakra = (u.reaperChakra ?? []).concat(drained.filter(Boolean));
    showReaperStore(g, u);
  });
  const reaperSealing = move('any', (g, u, t) => {
    const health = u.reaperHealth ?? 0;
    const stored = u.reaperChakra ?? [];
    u.reaperHealth = 0;
    u.reaperChakra = [];
    showReaperStore(g, u);
    if (t.side === u.side) {
      if (health) heal(g, t, health);
      for (const type of stored) g.chakra[u.side][type]++;
      if (stored.length) g.log.push(`${t.fighter.name}'s team gained ${stored.length} chakra.`);
      return;
    }
    if (health) hit(g, u, t, health, 'affliction');
    for (const type of stored) {
      if (!t.hp) break;
      if (!reaperDrain(g, u, t, [type])) reaperDrain(g, u, t, chakraTypes);
    }
  });
  // Juubi - Ten-Tails and his two Ten-Tails Fissions (kito's kit sheets, December 20). The three always fight as one
  // team (a Fission on top and at the bottom, the Juubi in the middle: juubi-content.js and validTeam in combat.js).
  // The Juubi's form is u.juubiStage (1, 2 after Juubi Humanoid Transformation, 3 after Juubi Mature
  // Transformation); the Fissions read it from him, and the two forms' perks stay even if he falls.
  const juubiKits = (() => {
    const juubiId = '/chars/juubi';
    const fissionId = '/chars/ten-tails-fission';
    const silenced = g => Boolean(g.context?.noEffects);
    const juubiOf = (g, u) => g.teams[u.side].find(ally => ally.fighter.id === juubiId) ?? null;
    const stageOf = (g, u) => juubiOf(g, u)?.juubiStage ?? 1;
    const fissionsOf = (g, u) => g.teams[u.side].filter(ally => ally.fighter.id === fissionId);
    const family = (g, u) => g.teams[u.side].filter(ally => [juubiId, fissionId].includes(ally.fighter.id));
    // Damage the Juubi or a Fission deals with its own skills (delayed hits included): 5 more in the third form, and
    // 5 more once on an enemy another Fission hit with Wood Javelin (the next damaging skill used on them, this turn
    // or the enemy's; a skill landing a turn later doesn't use it up).
    const damageBonus = (g, u, t) => {
      if (u === t || t.side === u.side || g.context?.source !== u) return 0;
      let bonus = stageOf(g, u) >= 3 ? 5 : 0;
      const javelin = effect(g, t, 'juubiJavelin');
      if (javelin?.owner && javelin.owner !== u && javelin.owner.side === u.side && !g.context.delayed) {
        delete t.effects.juubiJavelin;
        bonus += 5;
      }
      return bonus;
    };
    // The second form: the Juubi and his Fissions heal 5 health at the start of each of their turns.
    const beforeTurn = (g, u) => { if (u.hp && stageOf(g, u) === 2) heal(g, u, 5); };
    // A shown Barrier layer of 15 destructible defense for 2 turns (Spiked Flesh Barrier).
    const fleshBarrier = (g, t) => {
      barrier(g, t, 15, 2);
      const layer = t.barriers.at(-1);
      layer.shown = true;
      apply(g, t, 'juubiSpikes', 2);
      return layer;
    };

    // ---- Ten-Tails Fission
    // Wood Javelin: 15 piercing (20 while this Fission's own Spiked Flesh Barrier still holds), heals the Juubi 5 if
    // he used Juubi Cutting Sprigs on that enemy, then marks the enemy for the next Fission or the Juubi.
    const woodJavelin = enemy((g, u, t) => {
      const spiked = u.juubiSpikes?.points > 0 && u.juubiSpikes.until >= g.turn;
      hit(g, u, t, spiked ? 20 : 15, 'piercing');
      const sprigs = effect(g, t, 'juubiSprigs');
      if (sprigs?.hp && sprigs.side === u.side) heal(g, sprigs, 5);
      if (!silenced(g) && t.hp) apply(g, t, 'juubiJavelin', 1, { owner: u }, true);
    });
    const spikedFleshBarrier = self((g, u) => {
      if (silenced(g)) return;
      u.juubiSpikes = fleshBarrier(g, u);
      const juubi = juubiOf(g, u);
      if (juubi?.hp) fleshBarrier(g, juubi);
    });
    const fission = Object.assign([woodJavelin, spikedFleshBarrier], { damageBonus, beforeTurn });

    // ---- Juubi - Ten-Tails
    const cuttingSprigs = enemy((g, u, t) => {
      hit(g, u, t, 25, 'piercing');
      if (!silenced(g) && t.hp) apply(g, t, 'juubiSprigs', 1, u, true);
    });
    // Ten-Tailed Beast Bomb (Action): 15 damage reduction (pierceable) until his next turn, when the bomb hits.
    const tenTailedBeastBomb = enemies((g, u) => {
      if (!silenced(g)) {
        u.modifiers.push({ until: g.turn + 1, reduction: 15 });
        apply(g, u, 'juubiGathering', 1);
      }
      later(g, u, 1, () => allEnemies(g, u).forEach(t => hit(g, u, t, 35, 'piercing')));
    });
    const laser = enemy((g, u, t) => {
      hit(g, u, t, 30, 'piercing');
      allEnemies(g, u).filter(other => other !== t).forEach(other => hit(g, u, other, 10, 'piercing'));
    });
    // Tailed Beast Bomb Artillery (Action): 30 piercing now, 15 more to the same enemy on his next turn.
    const artillery = enemy((g, u, t) => {
      hit(g, u, t, 30, 'piercing');
      if (!silenced(g) && t.hp) apply(g, t, 'juubiArtillery', 1, true, true);
      later(g, u, 1, () => { if (t.hp) hit(g, u, t, 15, 'piercing'); });
    }, { catalogIndex: 4, cooldownSlot: 4 });
    // Ultra Massive Tailed Beast Bomb (Action): lands on his next turn, 5 more to every enemy for each Fission
    // alive then.
    const ultraMassive = enemy((g, u, t) => {
      if (!silenced(g)) apply(g, u, 'juubiCharging', 1);
      later(g, u, 1, () => {
        const bonus = 5 * living(g, u.side).filter(ally => ally.fighter.id === fissionId).length;
        if (t.hp) hit(g, u, t, 50 + bonus, 'piercing');
        allEnemies(g, u).filter(other => other !== t).forEach(other => hit(g, u, other, 25 + bonus, 'piercing'));
      });
    }, { catalogIndex: 6, cooldownSlot: 6 });
    // Juubi Mature Transformation: the third form. Dead Fissions come back with 30 health (fresh, with nothing left
    // on them), the regeneration ends, and the Juubi and his Fissions deal 5 more damage for the rest of the battle.
    // Disabled once used (it stays in its slot, greyed out).
    const mature = self((g, u) => {
      u.juubiStage = 3;
      u.portraitKind = 'third-form';
      for (const fallen of fissionsOf(g, u).filter(ally => !ally.hp && !ally.noRevive)) {
        fallen.effects = {};
        fallen.marks = new Map();
        fallen.barriers = [];
        fallen.shields = 0;
        fallen.hp = 30;
        g.log.push(`${fallen.fighter.name} was revived.`);
      }
      for (const ally of family(g, u)) {
        delete ally.effects.juubiRegeneration;
        if (ally.hp) apply(g, ally, 'juubiMaturePower', Infinity);
      }
      g.log.push(`${u.fighter.name} reached its third stage.`);
    }, { catalogIndex: 5, cooldownSlot: 5,
      allow: (g, u) => u.juubiStage === 2 && g.turn >= u.juubiSecondFormTurn + 6 });
    // Juubi Humanoid Transformation: the second form, from his 5th turn on (after 4 of his turns have passed).
    const humanoid = self((g, u) => {
      u.juubiStage = 2;
      u.juubiSecondFormTurn = g.turn;
      u.portraitKind = 'second-form';
      heal(g, u, 25);
      for (const ally of family(g, u)) if (ally.hp) apply(g, ally, 'juubiRegeneration', Infinity);
      g.log.push(`${u.fighter.name} reached its second stage.`);
    }, { allow: (g, u) => g.turn >= u.side + 8, replace: (_g, u) => (u.juubiStage ?? 1) >= 2 ? mature : null });
    const juubi = Object.assign([
      cuttingSprigs,
      tenTailedBeastBomb,
      { ...laser, replace: (_g, u) => (u.juubiStage ?? 1) >= 3 ? ultraMassive : (u.juubiStage ?? 1) >= 2 ? artillery : null },
      humanoid,
    ], {
      initialize: u => { u.juubiStage = 1; },
      damageBonus,
      beforeTurn,
    });
    return { juubi, fission };
  })();

  const kits = {
    'akimichi-chouji': [
      enemy((g, u, t) => hit(g, u, t, 20 + 20 * (u.pills ?? 0))),
      enemy((g, u, t) => {
        apply(g, u, 'invulnerable', 2);
        repeat(g, u, 2, () => hit(g, u, t, 10 + 10 * (u.pills ?? 0)));
      }),
      self((g, u) => {
        const pills = u.pills ?? 0;
        hit(g, u, u, 15 + 5 * pills, 'affliction');
        u.pills = pills + 1;
        displayWhile(g, u, u, () => u.pills > 0);
        if (u.hp && u.pills === 3) g.log.push('Chouji activated Butterfly Mode.');
      }, {
        allow: (_g, u) => (u.pills ?? 0) < 3,
        cost: (_g, u, base) => [...base, ...Array(2 * (u.pills ?? 0)).fill('random')],
      }),
      block,
    ],
    'yamanaka-ino': [
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          stun(g, t, 'non-mental', 1);
          apply(g, t, 'exposed', marked(g, t, u, 'hair') ? 2 : 1, true, true);
        }
        const others = allEnemies(g, u).filter(enemy => enemy !== t);
        if (others.length) hit(g, u, others[Math.floor(g.random() * others.length)], 20, 'ignoresGuard');
      }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        const duration = marked(g, t, u, 'hair') ? 4 : 3;
        stun(g, t, 'all', duration);
        apply(g, t, 'exposed', duration, true, true);
        mark(g, t, u, 'heart', duration + 2);
        when(g, u, 'valentine', duration, 2);
      }, { replace: (g, u) => window(g, u, 'valentine') ? valentine : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) trap(g, u, t, 1, (_game, _source, _target, _classes, { harmful }) => {
          if (!harmful) return false;
          mark(g, t, u, 'hair', 2);
        }, { outgoing: true });
      }),
      block,
    ],
    tenten: [
      // Weapon Scroll: Endless Arsenal. Lasts 3 turns; the weapon count is read each turn, so a Full Release used
      // while it runs counts straight away. While it runs, the slot becomes Weapon Scroll: Single Volley (skill 4).
      enemies((g, u) => {
        repeat(g, u, 3, () => weaponVolley(g, u, arsenalWeapons(u)));
        apply(g, u, 'arsenalRunning', 3);
      }, { replace: (g, u) => effect(g, u, 'arsenalRunning') ? singleVolley : null }),
      // Twin Rising Dragons Trap: also stuns during the 2 turns after Full Release.
      enemies((g, u, targets) => {
        const improved = effect(g, u, 'releaseTrap');
        for (const t of targets) {
          if (improved && available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
          hit(g, u, t, 15 + 5 * count(t, u, 'dragons'), 'piercing');
          setCount(t, u, 'dragons', 0);
          showTrapStacks(t, u);
        }
      }),
      // Full Release: Endless Arsenal and Single Volley throw 1 more weapon for the rest of the game (stacks). For 2
      // turns the trap also stuns and she throws a random weapon at 3 random enemies.
      self((g, u) => {
        apply(g, u, 'nonMentalGuard', 1);
        u.arsenalBonus = (u.arsenalBonus ?? 0) + 1;
        apply(g, u, 'releaseTrap', 2);
        repeat(g, u, 2, () => scatterWeapons(g, u));
      }),
      block,
    ],
    'hyuuga-neji': [
      // Chakra Chop: usable while stunned. Removes the stuns on Neji, then he ignores stuns for 2 turns.
      enemy((g, u, t) => {
        hit(g, u, t, 25);
        for (const key of ['stun', 'harmStun', 'supportStun', 'nonMentalHarmStun', 'golemSmashStun']) delete u.effects[key];
        apply(g, u, 'stunImmune', 2);
        apply(g, u, 'stunIgnore', 2);
      }, { usableWhileStunned: true }),
      // 8-Trigrams 64-Palms: 2 piercing damage, doubling with every use (2/4/8/16/32); every 2nd hit removes 1 random
      // chakra. After the 32 damage hit it becomes 8-Trigrams 128-Palms until that is used.
      enemy((g, u, t) => {
        const casts = marked(g, t, u, 'trigramsCircle') ? 2 : 1;
        for (let cast = 0; cast < casts && !u.palms128 && u.hp; cast++) palmStrike(g, u, t);
      }, { replace: (g, u) => u.palms128 ? palms128 : null }),
      // 8-Trigrams Circle: for 5 turns the enemy can't reduce damage or become invulnerable, and the palms skills
      // double-cast on them. Ignores invulnerability.
      enemy((g, u, t) => {
        apply(g, t, 'exposed', 5, true, true);
        mark(g, t, u, 'trigramsCircle', 5);
      }),
      // Rotation: 10 damage to all enemies and invulnerable for 1 turn. 2 uses, each with its own 5-turn cooldown.
      enemies((g, u, targets) => {
        guard(g, u);
        for (const t of targets) hit(g, u, t, 10);
        rotationCharge(g, u);
      }),
    ],
    'rock-lee': [
      enemy((g, u, t) => {
        const pace = { until: g.turn + 5, reduction: 5, lotus: true };
        u.modifiers.push(pace);
        repeat(g, u, 3, () => hit(g, u, t, 10), () => u.modifiers.includes(pace));
      }),
      enemy((g, u, t) => hit(g, u, t, 35 + 10 * highSpeedStacks(g, u))),
      enemy((g, u, t) => {
        u.shields += 20;
        hit(g, u, t, 15 + 10 * highSpeedStacks(g, u));
      }),
      block,
    ],
    'gaara-of-the-desert': [
      enemy((g, u, t) => {
        hit(g, u, t, 50 + 25 * count(t, u, 'coffin'), 'affliction');
        setCount(t, u, 'coffin', 0);
      }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        stun(g, t, 'non-mental', 1);
        setCount(t, u, 'coffin', count(t, u, 'coffin') + 1);
      }),
      self((g, u) => {
        let triggered = false;
        for (const ally of living(g, u.side)) trap(g, u, ally, 2, (game, _source, target, classes) => {
          if (triggered) return false;
          if (classes.includes('affliction')) {
            heal(game, target, 10);
            apply(game, target, 'afflictionGuard', 1);
          } else if (classes.includes('mental')) {
            guard(game, target);
          } else if (classes.includes('physical') || classes.includes('chakra')) {
            when(game, target, 'discount', 0, 1);
            target.effects.discount.until++;
          } else {
            return false;
          }
          triggered = true;
          return true;
        });
      }),
      block,
    ],
    kankuro: [
      enemy((g, u, t) => hit(g, u, t, window(g, u, 'puppets') ? 35 : 30, 'piercing')),
      enemies((g, u, targets) => {
        repeat(g, u, window(g, u, 'puppets') ? 2 : 1,
          () => targets.forEach(t => hit(g, u, t, 10, 'affliction')));
      }),
      self((g, u) => { u.shields += 10; when(g, u, 'puppets', 1, 3); }),
      block,
    ],
    temari: [
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        for (const other of allEnemies(g, u)) if (other !== t) hit(g, u, other, 10, 'piercing');
        apply(g, u, 'nonMentalGuard', 1);
      }),
      enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 35)),
        { cost: (g, u, base) => last(g, u, 0) ? minusRandom(base) : base }),
      enemies((g, u, targets) => {
        for (const ally of living(g, u.side)) guard(g, ally);
        for (const t of targets) if (available(g, u, t)) apply(g, t, 'weakness', last(g, u, 0) ? 2 : 1, 20, true);
      }),
      block,
    ],
    'tsuchi-kin': [
      enemy((g, u, t) => {
        hit(g, u, t, last(g, u, 1) ? 30 : last(g, u, 2) ? 40 : 15);
        displayNextTurn(g, u);
      }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        stun(g, t, 'all', 1);
        if (last(g, u, 0)) apply(g, t, 'exposed', 2, true, true);
      }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        disrupt(g, t, chakraTypes, u);
        if (last(g, u, 0)) mark(g, t, u, 'bell', Infinity);
        displayNextTurn(g, u);
      }),
      block,
    ],
    'abumi-zaku': [
      enemy(zakuCut),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source) => {
        const original = game.context;
        game.context = { source: u, classes: 'physical instant ranged' };
        zakuCut(game, u, source);
        game.context = original;
      }, { counter: true })),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 45));
        gainChakra(g, u.side);
      }, { allow: (g, u) => Boolean(window(g, u, 'extremeCutter')) }),
      block,
    ],
    'kinuta-dosu': [
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 20 + (last(g, u, 1) ? 10 : 0) + (window(g, u, 'arm') ? 20 : 0));
        if (targetable) {
          apply(g, t, 'exposed', 2, true, true);
          mark(g, t, u, 'echo', 4);
        }
      }),
      enemy((g, u, t) => {
        const markUntil = t.marks.get(u)?.echo ?? -1;
        const echoBonus = markUntil >= g.turn && markUntil - g.turn < 4 ? 10 : 0;
        if (available(g, u, t)) stun(g, t, 'all', 1);
        hit(g, u, t, 10 + echoBonus + (window(g, u, 'arm') ? 10 : 0));
      }),
      self((g, u) => when(g, u, 'arm', 1, 5)),
      block,
    ],
    haku: [
      enemy((g, u, t) => hit(g, u, t, effect(g, u, 'mirrors') ? 45 : 35)),
      enemy((g, u, t) => stun(g, t, 'all', effect(g, u, 'mirrors') ? 2 : 1, true)),
      enemies((g, u, targets) => {
        repeat(g, u, 3, () => targets.forEach(t => hit(g, u, t, 10)));
        delayedGuard(g, u, 'mirrors', 3, 3, 30);
        when(g, u, 'stunImmune', 3, 3);
      }),
      block,
    ],
    'young-kakashi': [
      youngKakashiStrike(20),
      youngKakashiStrike(25),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        trap(g, u, t, 1, (game, _source, _target, _classes, { skill }) => {
          const description = skill.description.toLowerCase();
          if (/(remov\w*|steal\w*|los\w*)[^.]{0,42}chakra/.test(description)) {
            gainChakra(game, u.side);
          } else if (/stun\w*/.test(description)) {
            u.effects.copyStun = { from: game.turn + 1, until: game.turn + 2, value: true };
          } else if (dealsDamage(description)) {
            u.effects.power = { from: game.turn + 1, until: game.turn + 2, value: 10 };
          } else {
            return false;
          }
        }, { outgoing: true });
      }),
      block,
    ],
    'uchiha-obito': [
      enemy((g, u, t) => effect(g, u, 'obitoSharingan')
        ? hit(g, u, t, 25, 'piercingIgnoresGuard') : hit(g, u, t, 15),
      { ignoresInvulnerability: (g, u) => Boolean(effect(g, u, 'obitoSharingan')) }),
      enemy((g, u, t) => afflictionOverTime(g, u, t, effect(g, u, 'obitoSharingan') ? 1 : 2,
        effect(g, u, 'obitoSharingan') ? 30 : 15),
      { ignoresInvulnerability: (g, u) => Boolean(effect(g, u, 'obitoSharingan')) }),
      self((g, u) => {
        apply(g, u, 'obitoSharingan', 4);
        changedDamage(g, u, 4, 15);
        u.lastDiscount = null;
      }),
      block,
    ],
    'nohara-rin': [
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 20, 'piercing');
        if (targetable && t.hp) trap(g, u, t, 1, game => {
          const context = game.context;
          game.context = { source: u, classes: 'physical ranged' };
          hit(game, u, t, 20, 'piercing');
          game.context = context;
        }, { outgoing: true });
      }),
      move('ally', (g, _u, t) => {
        heal(g, t, 25);
        cleanseAffliction(g, t);
      }),
      move('ally', (g, u, t) => {
        changedDamage(g, t, 3, 15);
        repeat(g, u, 3, () => heal(g, t, 15));
      }),
      block,
    ],
    'hyuuga-hanabi': [
      hanabiStrike('chakra', (g, u, target) => disrupt(g, target, chakraTypes.filter(type => type !== 'genjutsu'), u)),
      hanabiStrike('physical', (g, _u, target) => {
        stun(g, target, 'all', 1);
        if (effect(g, target, 'stun')) target.effects.stun.until++;
      }),
      self((g, u) => {
        apply(g, u, 'survival', 2);
        apply(g, u, 'stunImmune', 2);
        apply(g, u, 'power', 2, 5);
      }),
      block,
    ],
    'demon-brothers': [
      enemy((g, u, t) => {
        if (available(g, u, t)) mark(g, t, u, 'chain', 4);
        when(g, u, 'chainShred', 1, 3);
        when(g, u, 'classGuard', 1, 3, ['mental', 'affliction']);
      }, { replace: (g, u) => effect(g, u, 'chainShred') ? chainShred : null }),
      enemy((g, u, t) => {
        u.shields += 10;
        if (effect(g, u, 'chainShred') && marked(g, t, u, 'chain')) stun(g, t, 'non-mental', 1);
        hit(g, u, t, marked(g, t, u, 'chain') ? 35 : 30);
      }),
      self((g, u) => { u.shields += 20; g.chakra[u.side].taijutsu++; }),
      block,
    ],
    'momochi-zabuza': [
      enemy((g, u, t) => effect(g, u, 'mist')
        ? hit(g, u, t, 45, 'piercingIgnoresGuard') : hit(g, u, t, 30, 'piercing'),
      { ignoresInvulnerability: (g, u) => Boolean(effect(g, u, 'mist')) }),
      enemies((g, u, targets) => targets.forEach(t => {
        if (available(g, u, t)) stun(g, t, ['physical', 'affliction'], 1);
        hit(g, u, t, 10);
      })),
      enemies((g, u, targets) => {
        targets.forEach(t => apply(g, t, 'classTax', 2, ['physical', 'mental']));
        when(g, u, 'mist', 2, 2);
        tick(g, u, 3, () => {
          if (effect(g, u, 'mist')) changedDamage(g, u, 2, 10);
        });
      }),
      block,
    ],
    oboro: [
      enemy(oboroAmbush, { replace: (g, u) => effect(g, u, 'haze')
        ? enemies((game, source, targets) => targets.forEach(target => oboroAmbush(game, source, target))) : null }),
      enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, effect(g, u, 'haze') ? 20 : 15))),
      self((g, u) => {
        delayedGuard(g, u, 'haze', 1, 3, 30);
        when(g, u, 'classGuard', 1, 3, ['mental']);
      }),
      block,
    ],
    shigure: [
      self((g, u) => {
        changedDamage(g, u, 3, 5);
        when(g, u, 'needles', 3, 3);
        const lastTrigger = new Map();
        for (const ally of living(g, u.side)) trap(g, u, ally, 3, (game, source) => {
          if (lastTrigger.get(source) === game.turn) return false;
          lastTrigger.set(source, game.turn);
          const context = game.context;
          game.context = { source: u, classes: 'physical ranged' };
          hit(game, u, source, 5, 'piercing');
          game.context = context;
          return false;
        });
      }),
      enemies((g, u, targets) => {
        for (const t of targets) mark(g, t, u, 'sprinkling', 5);
        const applyNeedles = () => targets.forEach(t => hit(g, u, t, 10, 'piercing'));
        repeat(g, u, 3, applyNeedles);
        when(g, u, 'barrage', 3, 2);
      }, { allow: (g, u) => Boolean(effect(g, u, 'needles')) }),
      enemy((g, u, t) => hit(g, u, t, 30), {
        allow: (g, u) => Boolean(effect(g, u, 'barrage')),
        validTarget: (g, u, t) => marked(g, t, u, 'sprinkling'),
      }),
      block,
    ],
    'shiore-orochimaru': [
      enemy((g, u, t) => {
        const targetable = !effect(g, t, 'immunity') && !effect(g, t, 'afflictionGuard');
        afflictionOverTime(g, u, t, 3, 10);
        if (targetable) {
          apply(g, t, 'weakness', 3, 10, true);
          apply(g, t, 'harmTax', 3, true, true);
        }
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 1);
        repeat(g, u, 2, () => hit(g, u, t, 20));
      }),
      enemy((g, u, t) => {
        mark(g, t, u, 'curseSeal', 3);
        apply(g, t, 'noInvulnerability', 3, true, true);
        afflictionOverTime(g, u, t, 3, 5, true);
      }),
      block,
    ],
    jiroubou: [
      enemy((g, u, t) => { hit(g, u, t, last(g, u, 1) ? 45 : 35); displayNextTurn(g, u); }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, last(g, u, 0) ? 20 : 15));
        displayNextTurn(g, u);
      }),
      enemies((g, u, targets) => {
        if (targets.length) {
          disrupt(g, targets[0], chakraTypes, u, true);
          disrupt(g, targets[0], chakraTypes, u, true);
        }
        for (const ally of living(g, u.side)) guard(g, ally);
      }),
      block,
    ],
    kidoumaru: [
      enemy((g, u, t) => hit(g, u, t, 50, 'piercing')),
      enemies((g, u, targets) => {
        repeat(g, u, 5, () => targets.forEach(t => hit(g, u, t, 10)));
        when(g, u, 'spiderTax', 5, 5);
      }),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source, _target, _classes, { skill }) => {
        if (!dealsDamage(skill.description)) return false;
        apply(game, source, 'weakness', 2, 15, true);
        u.cooldown[2] += 2;
        return true;
      }, { counter: true })),
      block,
    ],
    sakon: [
      enemy((g, u, t) => hit(g, u, t, 40)),
      enemy((g, u, t) => {
        u.parasite = t;
        const active = () => u.hp > 0 && u.parasite === t && t.hp > 0;
        displayWhile(g, u, u, active);
        displayWhile(g, u, t, active);
        hit(g, u, t, 15, 'affliction');
        heal(g, u, 5);
      }, { validTarget: (_g, u, t) => u.parasite !== t }),
      self((g, u) => { u.parasite = null; heal(g, u, 30); }),
      block,
    ],
    tayuya: [
      enemies((g, u, targets) => {
        repeat(g, u, 2, () => targets.forEach(t => hit(g, u, t, 15, 'piercing')));
        tick(g, u, 3, () => {
          if (u.history.some(entry => entry.index === 0 && entry.turn === g.turn - 4)) changedDamage(g, u, 2, 10);
        });
      }),
      enemy((g, u, t) => {
        if (last(g, u, 0)) disrupt(g, t, chakraTypes, u);
        if (last(g, u, 2) && available(g, u, t)) stun(g, t, 'all', 1);
        hit(g, u, t, 15, 'affliction');
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
      })),
      block,
    ],
    kimimaro: [
      enemy((g, u, t) => { hit(g, u, t, 30); hit(g, u, u, 5, 'affliction'); }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 1);
        hit(g, u, t, 45);
        hit(g, u, u, 10, 'affliction');
      }),
      enemies((g, u, targets) => {
        for (const t of targets) {
          if (available(g, u, t)) apply(g, t, 'classWeakness', 1, { classes: ['physical', 'chakra'], amount: 15 }, true);
          hit(g, u, t, 35, 'piercing');
        }
        afflictionOverTime(g, u, u, 2, 15);
      }),
      block,
    ],
    'touji-mizuki': [
      enemy((g, u, t) => {
        if (effect(g, u, 'ambushTactics')) hit(g, u, t, 30, 'piercing');
        else repeat(g, u, 2, () => hit(g, u, t, 15, 'piercing'));
      }),
      enemy((g, u, t) => {
        u.shurikenThrown = (u.shurikenThrown ?? 0) + 1;
        hit(g, u, t, 20 + 10 * Math.floor((100 - t.hp) / 20) + (effect(g, u, 'ambushTactics') ? 30 : 0), 'piercing');
      }, { allow: (_g, u) => (u.shurikenThrown ?? 0) < 2 }),
      self((g, u) => {
        when(g, u, 'ambushTactics', 1, 1);
        tick(g, u, 2, () => { if (effect(g, u, 'ambushTactics')) guard(g, u); });
      }),
      block,
    ],
    'umino-iruka': [
      enemy((g, u, t) => hit(g, u, t, 20 + 10 * Math.floor((100 - u.hp) / 30), 'piercing')),
      move('ally', (g, _u, t) => shieldAlly(g, t)),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          mark(g, t, u, 'seals', 2);
          trap(g, u, t, 2, game => {
            t.marks.get(u) && delete t.marks.get(u).seals;
            hit(game, u, t, 20, 'piercing');
          }, { outgoing: true });
        }
        when(g, u, 'concealed', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'concealed') ? concealedAttack : null }),
      block,
    ],
    'akadou-yoroi': [
      self((g, u) => when(g, u, 'absorption', 1, 3)),
      enemy((g, u, t) => {
        heal(g, u, hit(g, u, t, 20, 'affliction'));
        if (effect(g, u, 'assault')) disrupt(g, t, ['bloodline'], u, true);
        if (!t.hp) return;
        t.effects.weakness = { value: 5, until: Infinity };
        trap(g, u, t, Infinity, (_g, _source, _target, _classes, { skill }) => {
          if (!dealsDamage(skill.description)) return false;
          t.clearDrainAfterAct = t.effects.weakness;
          return true;
        }, { outgoing: true });
      }, { allow: (g, u) => Boolean(effect(g, u, 'absorption')) }),
      enemy((g, u, t) => {
        apply(g, u, 'assault', 3);
        repeat(g, u, 3, () => {
          heal(g, u, hit(g, u, t, 12, 'affliction'));
          disrupt(g, t, ['bloodline', 'ninjutsu'], u, true);
        }, undefined, { target: t, type: 'affliction' });
      }, { allow: (g, u) => Boolean(effect(g, u, 'absorption')) }),
      block,
    ],
    'tsurugi-misumi': [
      move('any', (g, u, t) => {
        if (u.side === t.side) changedDamage(g, t, 1, 15);
        else hit(g, u, t, 15, 'ignoresGuard');
      }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        apply(g, u, 'reflectTo', 2, t);
        apply(g, t, 'exposed', 2, true, true);
      }),
      self((g, u) => {
        u.shields += 15;
        const target = effect(g, u, 'reflectTo');
        if (!target?.hp) return;
        stun(g, target, 'all', 1);
        hit(g, u, target, 20);
      }),
      block,
    ],
    'mitarashi-anko': [
      enemy((g, u, t) => {
        hit(g, u, t, 5, 'affliction');
        if (t.hp) {
          u.pinned = t;
          const active = () => u.hp > 0 && t.hp > 0 && u.pinned === t;
          displayWhile(g, u, t, active);
          displayWhile(g, u, u, active);
        }
      }, { replace: (_g, u) => u.pinned?.hp ? dragonFire : null }),
      self((g, u) => {
        const targets = allEnemies(g, u);
        if (targets.length) hit(g, u, targets[Math.floor(g.random() * targets.length)], 15, 'affliction');
        apply(g, u, 'classGuard', 1, ['physical']);
        when(g, u, 'discount', 1, 1);
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 20);
        hit(g, u, t, 15, 'affliction');
        u.shields += 5;
      }),
      block,
    ],
    shizune: [
      enemy((g, u, t) => hit(g, u, t, 15)),
      enemy((g, u, t) => {
        afflictionOverTime(g, u, t, 3, 10);
        if (t.hp) trap(g, u, t, 3, (game, _source, _target, _classes, { harmful }) => {
          if (harmful) apply(game, t, 'poisonFragile', 1, 10, true);
          return false;
        }, { outgoing: true });
      }),
      move('ally', (g, _u, t) => {
        heal(g, t, 35);
        cleanseAffliction(g, t);
      }),
      block,
    ],
    'yakushi-kabuto': [
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 20, 'piercing');
        if (!targetable) return;
        apply(g, t, 'harmTax', 1, true, true);
        apply(g, t, 'meleeOpening', 1, true, true);
      }),
      // An outgoing trap fires once per enemy and stays hidden until that enemy acts.
      self((g, u) => allEnemies(g, u).forEach(t => trap(g, u, t, 1, game => {
        if (available(game, u, t)) {
          stun(game, t, ['physical', 'chakra'], 1);
          apply(game, t, 'meleeOpening', 1, true, true);
        }
      }, { outgoing: true }))),
      self((g, u) => {
        cleanseAffliction(g, u);
        changedDamage(g, u, 1, 20);
        heal(g, u, Math.max(0, 35 - 5 * (u.heals ?? 0)));
        u.heals = (u.heals ?? 0) + 1;
      }),
      block,
    ],
    'hatake-kakashi': [
      enemy((g, u, t) => hit(g, u, t, 35, 'piercing')),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        stun(g, t, 'non-mental', 1);
        apply(g, t, 'chakraOpening', 1, true, true);
      }),
      self((g, u) => when(g, u, 'copying', 1, 5),
        { replace: (g, u) => effect(g, u, 'copying') ? u.copied : null }),
      block,
    ],
    'yuhi-kurenai': [
      enemies((g, u, targets) => {
        for (const t of targets) if (available(g, u, t)) mark(g, t, u, 'blossoms', 3);
        repeat(g, u, 3, () => targets.forEach(t => hit(g, u, t, 10)));
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          apply(g, t, 'exposed', 1, true, true);
          if (marked(g, t, u, 'blossoms')) stun(g, t, ['physical', 'chakra'], 1);
        }
        hit(g, u, t, 20);
      }),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source, _target, classes) => {
        if (!classes.includes('physical') && !classes.includes('chakra')) return false;
        stun(game, source, ['physical', 'chakra'], 2);
        apply(game, source, 'mentalFragile', 2, true, true);
        return true;
      }, { counter: true })),
      block,
    ],
    'sarutobi-asuma': [
      enemies((g, u, targets) => {
        let phase = 0;
        apply(g, u, 'swallow', 3);
        repeat(g, u, 3, () => {
          phase++;
          u.swallowPhase = phase;
          for (const ally of living(g, u.side)) changedDamage(g, ally, 1, 5 + phase * 5);
          for (const t of targets) hit(g, u, t, 5 + phase * 5);
        });
      }),
      enemy((g, u, t) => {
        const phase = effect(g, u, 'swallow') ? u.swallowPhase : 0;
        const targetable = available(g, u, t);
        hit(g, u, t, phase === 3 ? 40 : 35);
        if (targetable && phase === 2) stun(g, t, 'all', 1);
        if (targetable && phase === 3) disrupt(g, t, chakraTypes, u);
      }),
      move('ally', (g, _u, t) => guard(g, t)),
      block,
    ],
    'maito-gai': [
      enemy((g, u, t) => effect(g, u, 'sixthGate')
        ? hit(g, u, t, 65, 'piercingIgnoresGuard') : hit(g, u, t, 35),
      { ignoresInvulnerability: (g, u) => Boolean(effect(g, u, 'sixthGate')) }),
      self((g, u) => {
        hit(g, u, u, Math.round(u.hp * .4), 'affliction');
        apply(g, u, 'invulnerable', 2);
        when(g, u, 'sixthGate', 2, 2);
      }),
      enemy((g, u, t) => { if (available(g, u, t)) apply(g, t, 'nextPunch', 1, u, true); }),
      block,
    ],
    'namikaze-minato': [
      move('any', (g, u, t) => {
        if (u.side === t.side) guard(g, t);
        else hit(g, u, t, effect(g, u, 'thunderGod') ? 35 : 20);
        for (const enemy of allEnemies(g, u)) {
          if (!marked(g, enemy, u, 'spaceTime')) continue;
          hit(g, u, enemy, 10);
          if (!enemy.hp) continue;
          const record = enemy.marks.get(u);
          if (!record) continue;
          record.spaceTime += 2;
          enemy.effects.exposed = { value: true, until: record.spaceTime };
        }
        guard(g, u);
        when(g, u, 'thunderGod', 1, 3);
      }, { cost: (g, u, costs) => effect(g, u, 'thunderGod') ? [...costs, 'random'] : costs }),
      enemy((g, u, t) => { mark(g, t, u, 'spaceTime', 2); apply(g, t, 'exposed', 2, true, true); }),
      enemies((g, u, targets) => {
        targets.forEach(t => apply(g, t, 'exposed', 2, true, true));
        gainChakra(g, u.side);
        when(g, u, 'kunaiIncome', 1, 1);
      }),
      block,
    ],
    'uzumaki-kushina': [
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          t.shields = 0;
          delete t.effects.jacket;
          stun(g, t, 'all', 1);
          t.sealedStats = true;
        }
        hit(g, u, t, 15, 'piercing');
      }),
      enemy((g, u, t) => {
        apply(g, u, 'lifeLink', 4, t);
        apply(g, t, 'lifeLink', 4, u);
        when(g, u, 'lifeTransfer', 4, 4);
      }, { replace: (g, u) => effect(g, u, 'lifeTransfer') ? lifeTransfer : null }),
      enemy((g, _u, t) => {
        for (const key of ['invulnerable', 'hardGuard', 'absoluteGuard', 'classGuard', 'nonAfflictionGuard', 'nonPhysicalGuard',
          'whirlwindGuard', 'immunity',
          'clones', 'inner', 'visionGuard', 'jacket', 'reflectTo']) delete t.effects[key];
        t.shields = 0;
        t.modifiers = [];
        stun(g, t, 'all', 2, true);
        apply(g, t, 'absoluteGuard', 2);
      }),
      block,
    ],
    'gekko-hayate': [
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        u.crescentBoost = (u.crescentBoost ?? 0) + 10;
        displayWhile(g, u, u, () => u.crescentBoost > 0);
      }),
      enemy((g, u, t) => { guard(g, u); hit(g, u, t, 35 + (u.crescentBoost ?? 0)); }),
      self((g, u) => trap(g, u, u, 1, () => { u.crescentBoost = (u.crescentBoost ?? 0) + 10; },
        { counter: true })),
      block,
    ],
    baki: [
      execution(20, 5),
      execution(40, 10),
      move('ally', (g, _u, t) => {
        apply(g, t, 'jacket', 4, { points: 50 });
        apply(g, t, 'immunity', 4);
      }),
      block,
    ],
    orochimaru: [
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 30);
        if (targetable) disrupt(g, t, ['bloodline', 'genjutsu'], u);
      }),
      move('any', (g, u, t) => { hit(g, u, t, 15, 'affliction'); if (t.hp) gainChakra(g, t.side); }),
      enemy((g, u, t) => {
        hit(g, u, t, 45);
        u.manda = true;
        displayWhile(g, u, u, () => u.manda);
      },
        { replace: (_g, u) => u.manda ? constrict : null }),
      block,
    ],
    jiraiya: [
      enemy((g, u, t) => allEnemies(g, u).forEach(victim => hit(g, u, victim, victim === t ? 20 : 10, 'affliction'))),
      enemies((g, u, targets) => {
        targets.forEach(t => apply(g, t, 'exposed', 2, true, true));
        living(g, u.side).forEach(t => apply(g, t, 'toadMouth', 2));
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 25, 'affliction'));
        u.gamabunta = true;
        displayWhile(g, u, u, () => u.gamabunta);
        targets.forEach(target => displayWhile(g, u, target, () => u.hp > 0 && u.gamabunta));
      }, { replace: (_g, u) => u.gamabunta ? flameBullet : null }),
      block,
    ],
    tsunade: [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 1);
        hit(g, u, t, 35);
      }),
      move('ally', (g, u, t) => {
        if (u === t) {
          cleanseAffliction(g, u);
          heal(g, u, 35);
          apply(g, u, 'afflictionGuard', 1);
        } else heal(g, t, 30);
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 20, 'affliction'));
        living(g, u.side).forEach(ally => {
          heal(g, ally, 20);
          displayWhile(g, u, ally, () => u.hp > 0 && u.katsuyu);
        });
        u.katsuyu = true;
      }, { replace: (_g, u) => u.katsuyu ? stickyAcid : null }),
      block,
    ],
    'sandaime-hokage': [
      enemy((g, u, t) => {
        hit(g, u, t, 30, 'affliction');
        tick(g, u, 2, () => hit(g, u, t, 10, 'affliction'), undefined, { target: t, type: 'affliction' });
      }),
      enemy((g, u, t) => {
        u.reaperTarget = t;
        apply(g, t, 'exposed', 1);
        stun(g, t, 'all', 1, true);
        hit(g, u, t, 40, 'affliction');
        hit(g, u, u, 20, 'affliction');
        stun(g, u, 'all', 1, true);
      }),
      enemies((g, u, targets) => {
        for (const ally of living(g, u.side)) {
          changedDamage(g, ally, 2, 15);
          apply(g, ally, 'survival', 2);
        }
        repeat(g, u, 2, () => targets.forEach(t => hit(g, u, t, 15)));
      }),
      block,
    ],
    'shodai-hokage': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        hit(g, u, t, 25, 'piercing');
      }, { cost: (g, u, costs) => effect(g, u, 'birthTrees') ? minusRandom(costs) : costs }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 10, 'affliction'));
        living(g, u.side).forEach(ally => { ally.shields += 5; });
      }, { replace: (g, u) => effect(g, u, 'birthTrees') ? {
        action: (game, source, targets) => {
          targets.forEach(t => hit(game, source, t, 10, 'affliction'));
          living(game, source.side).forEach(ally => { ally.shields += 5; });
        }, target: 'all enemies', overrideCooldown: true,
      } : null }),
      self((g, u) => {
        apply(g, u, 'birthTrees', 3);
        living(g, u.side).forEach(ally => barrier(g, ally, 10, 3));
        allEnemies(g, u).forEach(t => trap(g, u, t, 3, (game, _source, target, _classes, { harmful }) => {
          if (harmful) target.effects.harmTax = { from: game.turn + 2, until: game.turn + 3, value: 2 };
          return false;
        }, { outgoing: true }));
      }),
      block,
    ],
    'nidaime-hokage': [
      enemy((g, u, t) => {
        apply(g, t, 'ignoreHelpful', 1, true, true);
        hit(g, u, t, effect(g, u, 'waterBoost') ? 30 : 15, 'ignoresGuard');
      }),
      enemies((g, u, targets) => {
        repeat(g, u, 3, () => targets.forEach(t => {
          if (available(g, u, t)) stun(g, t, ['affliction'], 1);
          hit(g, u, t, 10);
        }));
        when(g, u, 'waterBoost', 3, 3);
      }),
      self((g, u) => living(g, u.side).forEach(ally => apply(g, ally, 'classGuard', 1, ['physical', 'mental']))),
      block,
    ],
    'yondaime-hokage': [
      enemy((g, u, t) => {
        hit(g, u, t, last(g, u, 0) ? 35 : 40, 'ignoresGuard');
        displayNextTurn(g, u);
      }, {
        cost: (g, u, costs) => last(g, u, 0) ? ['ninjutsu'] : costs,
        replace: (g, u) => last(g, u, 0) ? enemy((game, source, target) => {
          hit(game, source, target, 35, 'ignoresGuard');
          displayNextTurn(game, source);
        }, { overrideCooldown: true, cost: () => ['ninjutsu'] }) : null,
      }),
      move('ally', (g, _u, t) => apply(g, t, 'reflectNonMental', 1)),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        const damage = hit(g, u, t, 25, 'affliction');
        if (damage && t.hp && t.hp <= 10 && !effect(g, t, 'survival')) defeat(g, t);
        hit(g, u, u, 15, 'affliction');
      }),
      block,
    ],
    'gaara-rehabilitated': [
      self((_g, u) => { u.shields += 5; u.sandMastery = true; }),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          apply(g, t, 'exposed', 1, true, true);
          apply(g, t, 'skillTax', 1, marked(g, t, u, 'quicksand') ? 2 : 1, true);
        }
        hit(g, u, t, 25, 'piercing');
      }),
      enemies((g, u, targets) => {
        living(g, u.side).forEach(ally => apply(g, ally, 'sandfall', 4));
        targets.forEach(t => { if (available(g, u, t)) mark(g, t, u, 'quicksand', 4); });
        repeat(g, u, 4, () => {
          living(g, u.side).forEach(ally => barrier(g, ally, 10, 1));
          targets.forEach(t => hit(g, u, t, 10));
        });
      }),
      move('all allies', (g, _u, targets) => targets.forEach(t => barrier(g, t, 20, 3))),
    ],
    'drunken-lee': Object.assign([
      // Unpredictable Assault: hits a random enemy unless Drunken Frenzy is on.
      enemy(drunkenAssault, { randomTarget: (g, u) => !effect(g, u, 'drunkenFrenzy') }),
      // Drunken Fist (after Sippin’ on Gin and Juice it also casts Lee’n Back on Lee).
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'zeroPower', 1, true, true);
        hit(g, u, t, 30);
        if (effect(g, u, 'ginAndJuice')) {
          delete u.effects.ginAndJuice;
          leenBack(g, u);
        }
      }),
      // Lee’n Back: on Lee or one ally.
      move('ally', leenBack),
      // Sippin’ on Gin and Juice
      self((g, u) => {
        heal(g, u, 15);
        u.drunkDodgeBonus = (u.drunkDodgeBonus ?? 0) + .05;
        u.drunkBonus = (u.drunkBonus ?? 0) + 5;
        // Lasts into Lee's next turn, so the Drunken Fist he uses then casts Lee’n Back.
        apply(g, u, 'ginAndJuice', 2);
        drunkenFrenzy(g, u);
      }),
    ], {
      // Lee dodges at most one skill per turn. Lee’n Back's 100% is handled in combat.js for whoever has it;
      // otherwise Lee has Unpredictable Assault's chance.
      dodgeChance: (g, u) => u.drunkDodgedTurn === g.turn ? 0 : effect(g, u, 'drunkDodge') || 0,
      onDodge(g, u) { u.drunkDodgedTurn = g.turn; },
      // Lee’n Back dodged a skill for Lee or an ally: Lee casts Unpredictable Assault on the attacker.
      leenBackCounter(g, u, attacker) {
        if (!u.hp || !attacker.hp) return;
        const context = g.context;
        g.context = { source: u, classes: 'physical instant melee', name: 'Unpredictable Assault', index: 0 };
        try { asDrunkenSkill(g, u, 0, 'Unpredictable Assault', () => drunkenAssault(g, u, attacker)); } finally {
          g.context = context;
        }
      },
    }),
    'cursed-seal-mizuki': [
      self((g, u) => delayedGuard(g, u, 'tiger', 1, 3, 35)),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 2, 15, true);
        hit(g, u, t, effect(g, u, 'tiger') ? 45 : 30);
      }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        apply(g, t, 'exposed', 2, true, true);
        apply(g, t, 'weakness', 2, 5, true);
        apply(g, t, 'skillTax', 2, 1, true);
        apply(g, t, 'punishIdle', 2, u, true);
      }, { replace: (g, u) => effect(g, u, 'tiger') ? tigerBomb : null }),
      block,
    ],
    'kyuubi-naruto': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        const damage = effect(g, u, 'kyuubiRage') ? 50 : effect(g, u, 'kyuubiChakra') ? 30 : 40;
        hit(g, u, t, damage);
        hit(g, u, u, 10, 'affliction');
      }),
      enemies((g, u, targets) => {
        delete u.effects.kyuubiChakra;
        apply(g, u, 'kyuubiRage', 3);
        repeat(g, u, 3, () => targets.forEach(t => hit(g, u, t, 10)), () => effect(g, u, 'kyuubiRage'));
      }),
      self((g, u) => {
        delete u.effects.kyuubiRage;
        apply(g, u, 'kyuubiChakra', 3);
        repeat(g, u, 3, () => heal(g, u, 15), () => effect(g, u, 'kyuubiChakra'));
      }),
      block,
    ],
    'cursed-seal-sasuke': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 2, 20, true);
        hit(g, u, t, 45, 'piercing');
      }, { cost: (g, u, base) => effect(g, u, 'corruptSeal') ? ['random'] : base }),
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'affliction');
        if (effect(g, u, 'corruptSeal')) hit(g, u, t, 10);
        if (t.hp) trap(g, u, t, 1, game => hit(game, u, t, 10, 'affliction'), { outgoing: true });
      }, { cost: (g, u, base) => effect(g, u, 'corruptSeal') ? [] : base }),
      self((g, u) => {
        guard(g, u);
        hit(g, u, u, Math.min(20, u.hp - 1), 'affliction');
        when(g, u, 'corruptSeal', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'corruptSeal') ? darkVoid : null }),
      block,
    ],
    'shukaku-gaara': [
      enemy((g, u, t) => {
        hit(g, u, t, effect(g, u, 'trueAwake') ? 70 : 35);
        u.shields += 5;
      }, { cost: (g, u, base) => effect(g, u, 'shukaku') ? minusRandom(base) : base }),
      enemy(sandPrison, { replace: (g, u) => effect(g, u, 'shukaku') ? driller : null }),
      self((g, u) => {
        repeat(g, u, 3, () => { u.shields += 15; });
        when(g, u, 'shukaku', 3, 3);
      }, { replace: (g, u) => effect(g, u, 'shukaku') ? trueAwake : null }),
      block,
    ],
    'hoshigaki-kisame': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        hit(g, u, t, 20);
      }),
      enemy((g, u, t) => repeat(g, u, 2, () => {
        const targetable = available(g, u, t);
        hit(g, u, t, 20);
        if (targetable) disrupt(g, t, chakraTypes, u, true);
      })),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['chakra', 'affliction'], 1);
        hit(g, u, t, 20);
      }),
      block,
    ],
    'uchiha-itachi': [
      // Mangekyou Sharingan (invisible): for 2 turns Itachi and the chosen ally reflect 30% of enemy damage,
      // and Itachi's other skills are improved.
      move('ally', (g, u, t) => {
        for (const ally of new Set([u, t])) hidden(g, ally, 'mangekyoReflect', 2, { owner: u, share: .3 });
        hidden(g, u, 'itachiMangekyo', 2);
      }),
      // Amaterasu (unremovable): 20 affliction for 2 turns; each turn the enemy uses a new skill during it,
      // they permanently take 10 more affliction damage a turn.
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        repeat(g, u, 2, () => hit(g, u, t, 20, 'affliction'));
        if (!targetable || !t.hp) return;
        apply(g, t, 'itachiAmaterasu', 2, true, true);
        watchCasts(g, u, t, 2, (game, target) => {
          if (target.effects.itachiAmaterasu) target.effects.itachiAmaterasu.until = Infinity;
          game.log.push(`${target.fighter.name}'s Amaterasu flames grew.`);
          game.recurring.push({
            source: u, persistsAfterDefeat: true, active: () => target.hp,
            run: () => itachiStrike(game, u, 'Amaterasu', 1, 'chakra, instant, ranged, affliction.', () => hit(game, u, target, 10, 'affliction')),
          });
        });
      }, { cost: (g, u, costs) => effect(g, u, 'itachiMangekyo') ? minusType(costs, 'ninjutsu') : costs }),
      // Tsukuyomi: for 2 turns the enemy deals half damage and their skills cost 1 extra genjutsu; each of their
      // turns during it in which they do not use a new skill, they take 25 mental damage (at the end of that turn).
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        apply(g, t, 'halfPower', 2, true, true);
        apply(g, t, 'genjutsuTax', 2, 1, true);
        const power = t.effects.halfPower;
        const start = g.turn;
        let lastCast = null;
        watchCasts(g, u, t, 2, (game) => { lastCast = game.turn; }, (game, target) => target.effects.halfPower === power);
        g.recurring.push({
          source: u,
          active: () => t.hp > 0 && g.turn <= start + 4,
          run: () => {
            // Their turn just ended: still under this Tsukuyomi (not removed or replaced) and no new skill used.
            if (t.effects.halfPower !== power || lastCast === g.turn - 1) return;
            itachiStrike(g, u, 'Tsukuyomi', 2, 'mental, instant, ranged.', () => hit(g, u, t, 25));
          },
        });
      }, { cost: (g, u, costs) => effect(g, u, 'itachiMangekyo') ? minusType(costs, 'genjutsu') : costs }),
      // Exploding Shadow Clone (invisible). On Itachi: for 1 turn he ignores the first new enemy skill used on him
      // (every one during Mangekyou), and the first enemy to try takes 20 piercing damage and is stunned.
      // On an enemy: after 1 turn (instantly during Mangekyou) they take 20 piercing damage and are stunned,
      // and the cooldown is 2 turns shorter.
      move('any', (g, u, t) => {
        const mangekyo = effect(g, u, 'itachiMangekyo');
        const explode = (game, target, rounds) => itachiStrike(game, u, 'Exploding Shadow Clone', 3, 'chakra, instant.', () => {
          const targetable = available(game, u, target);
          hit(game, u, target, 20, 'piercing');
          if (targetable) stun(game, target, 'all', rounds);
        });
        if (t === u) {
          let exploded = false;
          trap(g, u, u, 1, (game, source) => {
            if (!exploded) {
              exploded = true;
              explode(game, source, 2); // on the enemy's turn: the stun covers their next turn
            }
          }, { counter: true, repeatCounter: Boolean(mangekyo) });
          return;
        }
        u.cooldown[3] = Math.max(g.turn, u.cooldown[3] - 4);
        if (mangekyo) explode(g, t, 1);
        else later(g, u, 1, () => explode(g, t, 1));
      }, { validTarget: (_g, u, t) => t === u || t.side !== u.side }),
    ],
    'uzumaki-naruto-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 40, 'piercingIgnoresGuard');
        if (effect(g, u, 'kyuubiBoost')) stun(g, t, 'non-mental', 1, true);
        hit(g, u, u, 5, 'affliction');
        rageStack(g, u);
      }, { replace: (g, u) => effect(g, u, 'threeTails') ? tailSmash : null }),
      enemy((g, u, t) => {
        apply(g, u, 'immunity', 1);
        later(g, u, 1, () => hit(g, u, t, 20, 'piercing'));
      }, { replace: (g, u) => effect(g, u, 'threeTails') ? tailShockwave : null }),
      self((g, u) => {
        hit(g, u, u, 10, 'affliction');
        g.chakra[u.side].ninjutsu++;
        changedDamage(g, u, 3, 10);
        apply(g, u, 'kyuubiBoost', 3);
        when(g, u, 'stunImmune', 3, 3);
        when(g, u, 'empowered', 3, 3);
      }, {
        allow: (g, u) => !effect(g, u, 'threeTails'),
        replace: (g, u) => effect(g, u, 'empowered') && !effect(g, u, 'threeTails') ? empoweredRasengan : null,
      }),
      block,
    ],
    'haruno-sakura-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          t.shields = 0;
          t.barriers = [];
          delete t.effects.jacket;
        }
        hit(g, u, t, 25, 'piercing');
        u.blossom = (u.blossom ?? 0) + 1;
      }),
      move('ally', (g, u, t) => {
        heal(g, t, 25);
        cleanseAffliction(g, t);
        g.ticks = g.ticks.filter(entry => entry.removable?.target !== t);
        u.blossom = (u.blossom ?? 0) + 1;
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 25 + 10 * (u.blossom ?? 0), 'piercing'));
        u.blossom = 0;
      }),
      block,
    ],
    'sai-(s)': [
      enemy((g, u, t) => { hit(g, u, t, 30); barrier(g, u, 15, 1); }),
      enemy((g, u, t) => {
        stun(g, t, ['physical', 'chakra'], 1, true);
        apply(g, t, 'exposed', 1, true, true);
      }, { replace: (g, u) => effect(g, u, 'inkBird') ? inkBird : null }),
      self((g, u) => {
        apply(g, u, 'adaptivePainting', 3);
        when(g, u, 'inkBird', 3, 3);
      }),
      block,
    ],
    'inuzuka-kiba-(s)': Object.assign([
      move('ally', (g, u, t) => {
        u.beastPartner = t;
        changedDamage(g, u, Infinity, 5);
        if (u !== t) changedDamage(g, t, Infinity, 5);
      }, { validTarget: (_g, u, t) => u !== t, replace: (_g, u) => u.beastPartner ? garouga : null }),
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        when(g, u, 'stunImmune', 1, 1);
        when(g, u, 'discount', 1, 1);
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 20);
        mark(g, t, u, 'fangOver', 2);
      })),
      block,
    ], { damageBonus: (g, u, t) => marked(g, t, u, 'fangOver') ? 5 : 0 }),
    'aburame-shino-(s)': [
      enemy((g, u, t) => {
        mark(g, t, u, 'swarmInk', 6);
        afflictionOverTime(g, u, t, 3, 15);
        when(g, t, 'friendlyGuard', 3, 3);
        when(g, u, 'consumption', 3, 3);
      }, { replace: (g, u) => effect(g, u, 'consumption') ? consumption : null }),
      move('ally', (g, u, t) => {
        later(g, u, 1, () => {
          let used = false;
          trap(g, u, t, 1, (game, source) => {
            used = true;
            infestation(game, u, source);
            beetleBlast(game, u, source);
          }, { counter: true });
          later(g, u, 1, () => { if (!used) g.chakra[u.side].bloodline++; });
        });
      }),
      enemy(infestation),
      block,
    ],
    'hyuuga-hinata-(s)': [
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 30, 'piercing');
        if (targetable) disrupt(g, t, ['taijutsu', 'ninjutsu'], u);
        displayNextTurn(g, u);
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'non-mental', 1);
        hit(g, u, t, 30, 'piercing');
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          if (last(g, u, 0)) stun(g, t, 'non-mental', 1);
          if (last(g, u, 1)) disrupt(g, t, ['taijutsu', 'ninjutsu'], u);
        }
        hit(g, u, t, 20);
      }),
      block,
    ],
    'nara-shikamaru-(s)': [
      enemy((g, u, t) => sewing(g, u, t, 35), { replace: (g, u) => effect(g, u, 'sewHold') ? sewingHold : null }),
      self((g, u) => { apply(g, u, 'longRange', 4); when(g, u, 'finalBlast', 4, 4); },
        { replace: (g, u) => effect(g, u, 'finalBlast') ? finalExplosion : null }),
      enemy((g, u, t) => {
        mark(g, t, u, 'analysis', 3);
        trap(g, u, t, 3, game => {
          apply(game, t, 'ignoreHelpful', 1, true, true);
          if (t.effects.ignoreHelpful) t.effects.ignoreHelpful.until++;
          return false;
        }, { outgoing: true });
      }),
      block,
    ],
    'akimichi-chouji-(s)': [
      enemy(megaPalm, { replace: (g, u) => effect(g, u, 'expanded') ?
        enemies((game, source, targets) => targets.forEach(t => megaPalm(game, source, t))) : null }),
      move('any', (g, u, t) => {
        if (u.side === t.side) {
          spikedGuard(g, u, t);
          u.cooldown[1] = Math.max(u.cooldown[1], g.turn + 6);
        } else {
          hit(g, u, t, 25);
          guard(g, u);
        }
      }, { replace: (g, u) => effect(g, u, 'expanded') ? move('either team', (game, source, targets) => {
        if (targets[0]?.side === source.side) {
          targets.forEach(t => spikedGuard(game, source, t));
          source.cooldown[1] = Math.max(source.cooldown[1], game.turn + 6);
        } else {
          targets.forEach(t => hit(game, source, t, 25));
          guard(game, source);
        }
      }) : null }),
      self((g, u) => { barrier(g, u, 45, 3); when(g, u, 'expanded', 3, 3); }),
      block,
    ],
    'yamanaka-ino-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 25, 'piercing');
        g.ticks = g.ticks.filter(entry => entry.source !== t || !entry.delayedCast);
        stun(g, t, 'all', 1);
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'delayCast', 1, true, true);
      }),
      move('ally', (g, u, t) => heal(g, t, u.history.some(entry => entry.turn === g.turn - 2 && entry.index !== 2) ? 30 : 20)),
      block,
    ],
    'tenten-(s)': [
      self((g, u) => { barrier(g, u, 10, 1); when(g, u, 'weaponUpgrade', 1, 1); },
        { replace: (g, u) => effect(g, u, 'weaponUpgrade') ? explosiveWave : null }),
      enemy((g, u, t) => allEnemies(g, u).forEach(victim => {
        hit(g, u, victim, victim === t ? 15 : 10);
        if (victim.hp <= 35) hit(g, u, victim, 5, 'affliction');
      }), { cost: (g, u, base) => effect(g, u, 'weaponUpgrade') ? minusRandom(base) : base }),
      enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 30, 'piercing')),
        { cost: (g, u, base) => effect(g, u, 'weaponUpgrade') ? minusRandom(base) : base }),
      block,
    ],
    'hyuuga-neji-(s)': Object.assign([
      enemy((g, u, t) => {
        if (available(g, u, t)) trap(g, u, t, 1, game => {
          disrupt(game, t, chakraTypes.filter(type => type !== 'taijutsu'), u);
        }, { outgoing: true });
        hit(g, u, t, marked(g, t, u, 'crusher') ? 30 : 20);
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          t.shields = 0;
          t.barriers = [];
          delete t.effects.jacket;
          mark(g, t, u, 'crusher', 2);
          for (const type of ['taijutsu', 'genjutsu']) disrupt(g, t, [type], u);
        }
        hit(g, u, t, 30);
      }),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source, _target, classes) => {
        if (classes.includes('mental')) return false;
        mark(game, source, u, 'rotation', 3);
        return true;
      }, { counter: true })),
      block,
    ], { damageBonus: (g, u, t) => marked(g, t, u, 'rotation') ? 10 : 0 }),
    'rock-lee-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 25, 'piercing');
        hit(g, u, u, Math.min(5, u.hp - 1), 'affliction');
      }, { allow: (_g, u) => Boolean(u.powerOfYouth) }),
      enemy((g, u, t) => { hit(g, u, t, 35, 'piercing'); when(g, u, 'finalPunch', 1, 1); },
        { allow: (_g, u) => Boolean(u.powerOfYouth), replace: (g, u) => effect(g, u, 'finalPunch') ? finalPunch : null }),
      self((_g, u) => { u.powerOfYouth = true; }, { replace: (_g, u) => u.powerOfYouth ? fierySpirit : null }),
      block,
    ],
    'sarutobi-konohamaru-(s)': [
      enemy((g, u, t) => {
        if (effect(g, t, 'blind')) hit(g, u, t, 40);
        else later(g, u, 1, () => hit(g, u, t, t.acted === g.turn - 1 ? 40 : 25));
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        if (available(g, u, t)) apply(g, t, 'blind', 2, true, true);
      })),
      enemies((g, u, targets) => {
        targets.forEach(t => apply(g, t, 'barrageTrigger', 2, u, true));
        repeat(g, u, 2, () => targets.forEach(t => hit(g, u, t, 15)));
      }),
      block,
    ],
    'hatake-kakashi-(s)': Object.assign([
      lightningBeastFang,
      move('any', (g, u, target) => {
        const outgoing = target.side !== u.side;
        if (g.context?.noEffects || (outgoing && (!available(g, u, target) || g.context?.convert))) return;
        trap(g, u, target, 1, (game, attacker, _target, _classes, context) => {
          if (!context?.harmful) return false;
          strikeAs(game, u, 'Lightning Release: Shadow Clone', undefined, 'chakra, instant', () => {
            const canMark = available(game, u, attacker);
            hit(game, u, attacker, 25, 'piercing');
            if (canMark) mark(game, attacker, u, 'lightningShadowClone', Infinity);
          });
          return true;
        }, { counter: true, outgoing });
      }, { replace: (g, u) => effect(g, u, 'kakashiMangekyou') ? spaceTimeDefense : null }),
      self((g, u) => {
        if (g.context?.noEffects) return;
        if (effect(g, u, 'kakashiMangekyou')) delete u.effects.kakashiMangekyou;
        else apply(g, u, 'kakashiMangekyou', Infinity);
      }),
      block,
    ], {
      afterCast(g, u) {
        const move = g.context?.move;
        if (move === lightningBeastFang || move === lightningFangHelpful) u.kakashiFangHelpful = !u.kakashiFangHelpful;
        if (move === spaceTimeAmputation) u.kakashiMangekyouStrain = (u.kakashiMangekyouStrain ?? 0) + 2;
      },
      beforeTurn(g, u) {
        if (effect(g, u, 'kakashiMangekyou')) hit(g, u, u, 3 + (u.kakashiMangekyouStrain ?? 0), 'affliction');
      },
    }),
    'yamato-(s)': [
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 30, 'piercing');
        if (targetable) apply(g, t, 'ignoreHelpful', 1, true, true);
      }),
      move('any', (g, u, t) => {
        if (u.side === t.side) t.shields += 40;
        else {
          stun(g, t, 'non-mental', 2, true);
          apply(g, t, 'friendlyGuard', 2, true, true);
        }
      }),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source, _target, classes) => {
        if (!classes.includes('physical') && !classes.includes('chakra')) return false;
        hit(game, u, source, 20);
        t.shields += 20;
        return true;
      }, { counter: true })),
      block,
    ],
    'maito-gai-(s)': [
      enemy((g, u, t) => {
        mark(g, t, u, 'nunchaku', 3);
        repeat(g, u, 3, () => hit(g, u, t, 10));
        trap(g, u, u, 3, (game, enemy, _target, classes) => {
          if (classes.includes('physical')) hit(game, u, enemy, 15);
          return false;
        });
      }),
      enemy((g, u, t) => hit(g, u, t, marked(g, t, u, 'nunchaku') ? 35 : 25)),
      self((g, u) => {
        u.gatesOpened = true;
        apply(g, u, 'healBlock', 6);
        repeat(g, u, 6, () => {
          u.releasedGates = (u.releasedGates ?? 0) + 1;
          hit(g, u, u, 5, 'affliction');
        });
      }, { replace: (_g, u) => u.gatesOpened ? asakuujaku : null }),
      block,
    ],
    'sarutobi-asuma-(s)': [
      enemy((g, u, t) => {
        const defense = { points: 50, until: Infinity, origin: skillOrigin(g, u) };
        (u.barriers ??= []).push(defense);
        u.murderBarrier = defense;
        hit(g, u, t, 25);
      }, {
        replace: (g, u) => {
          if (!u.murderBarrier) return null;
          if (u.murderBarrier.points) return enemy((game, source, t) => hit(game, source, t, 25),
            { overrideCooldown: true, cost: () => ['random'] });
          return null;
        },
      }),
      enemies((g, u, targets) => {
        for (const t of targets) {
          setCount(t, u, 'ashPile', count(t, u, 'ashPile') + 1);
          apply(g, t, 'ashCloud', 2, true, true);
        }
        when(g, u, 'igniteAsh', 1, 2);
      }, { replace: (g, u) => effect(g, u, 'igniteAsh') ? igniteAsh : null }),
      enemy((g, _u, t) => { if (t.hp <= 25) defeat(g, t); }),
      block,
    ],
    'yamashiro-aoba-(s)': [
      enemies((g, u, targets) => {
        living(g, u.side).forEach(ally => changedDamage(g, ally, 4, 5));
        repeat(g, u, 4, () => targets.forEach(t => hit(g, u, t, 5)));
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'exposed', 1, true, true);
        hit(g, u, t, 30);
        apply(g, t, 'crowOpen', 3, true, true);
      }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        mark(g, t, u, 'imbuedKunai', 2);
        trap(g, u, t, 2, (game, _source, target, _classes, { harmful, skill }) => {
          if (harmful || !/counter|reflect|invulnerab/i.test(skill.description)) return false;
          apply(game, target, 'ignoreHelpful', 1, true, true);
          delete target.marks.get(u)?.imbuedKunai;
          return true;
        });
      }),
      block,
    ],
    'izumo-and-kotetsu-(s)': Object.assign([
      enemy((g, u, t) => hit(g, u, t, marked(g, t, u, 'starch') ? 40 : 30)),
      self((g, u) => allEnemies(g, u).forEach(t => trap(g, u, t, 2, (game, _source, target, classes) => {
        if (classes.includes('mental')) return false;
        const type = ['physical', 'chakra', 'affliction'].find(kind => classes.includes(kind));
        if (type) {
          stun(game, target, type, 1);
          if (target.effects.stun) target.effects.stun.until++;
          mark(game, target, u, 'starch', 1);
          if (target.marks.get(u)?.starch) target.marks.get(u).starch++;
        }
        return false;
      }, { outgoing: true }))),
      enemy(takedown('devastate', 'annihilate'), { replace: (_g, u) => u.kotetsu ? annihilate : null }),
      self((g, u) => {
        [u.hp, u.reserveHealth] = [u.reserveHealth, u.hp];
        u.kotetsu = !u.kotetsu;
        displayWhile(g, u, u, () => u.reserveHealth > 0 && u.kotetsu);
      }, { allow: (_g, u) => u.reserveHealth > 0 }),
    ], { initialize: u => { u.reserveHealth = 100; } }),
    'inuzuka-tsume-(s)': [
      self((g, u) => {
        when(g, u, 'kuromaru', 1, 4);
        later(g, u, 1, () => trap(g, u, u, 4, (game, source, _target, classes) => {
          if (!classes.includes('affliction')) hit(game, u, source, 10);
          return false;
        }));
      }, { replace: (g, u) => effect(g, u, 'kuromaru') ? fierceBite : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'stunShortened', 2, 2, true);
        repeat(g, u, 2, () => hit(g, u, t, effect(g, u, 'kuromaru') ? 20 : 15, 'piercing'));
      }),
      move('all allies', (g, u, targets) => {
        targets.forEach(t => guard(g, t));
        u.flashbangs = (u.flashbangs ?? 0) + 1;
      }, { allow: (_g, u) => (u.flashbangs ?? 0) < 3 }),
      block,
    ],
    'yamanaka-inoichi-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'non-mental', 1);
        hit(g, u, t, last(g, u, 1) ? 20 : 10, 'piercing');
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'mindShatter', 1, true, true);
        hit(g, u, t, 30, 'piercing');
      }),
      enemy((g, u, t) => { if (available(g, u, t)) apply(g, t, 'invasion', 1, true, true); }),
      block,
    ],
    'morino-ibiki-(s)': [
      enemy((g, u, t) => {
        u.payback = t;
        const active = () => u.hp > 0 && u.payback === t && t.hp > 0;
        displayWhile(g, u, u, active);
        displayWhile(g, u, t, active);
        hit(g, u, t, 5, 'affliction');
        recurring(g, u, () => u.payback === t && t.hp, () => hit(g, u, t, 5, 'affliction'));
      }, { allow: (_g, u) => !u.payback?.hp }),
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        u.shields += 20;
        if (t.hp) trap(g, u, t, 2, (game, _source, target, _classes, { harmful }) => {
          if (harmful) hit(game, u, target, 20, 'piercing');
          return false;
        }, { outgoing: true });
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        apply(g, t, 'tortureChamber', 2, u, true);
        u.shields += 20;
      }),
      block,
    ],
    'war-chouza': [
      self((g, u) => {
        apply(g, u, 'chouzaGiant', 4);
        changedDamage(g, u, 4, 15);
      }),
      enemy((g, u, t) => {
        const giant = effect(g, u, 'chouzaGiant');
        hit(g, u, t, giant ? 35 : 25);
        apply(g, t, 'chouzaGrapple', 1, true, true);
        if (giant) {
          stun(g, t, ['physical', 'chakra'], 1);
          if (t.effects.stun?.origin?.name === 'Titan Grapple') {
            t.effects.stun.lines = ['Physical and Chakra skills are stunned.'];
          }
        }
      }),
      enemies((g, u, targets) => {
        const giant = effect(g, u, 'chouzaGiant');
        for (const t of targets) {
          hit(g, u, t, giant ? 25 : 20);
          if (giant) apply(g, t, 'chouzaSweep', 1, 10, true);
        }
      }),
      move('ally', (g, u, t) => {
        apply(g, t, 'chouzaCover', 1, u);
        apply(g, u, 'chouzaGuard', 1);
      }, {
        validTarget: (_g, u, t) => u !== t,
        replace: (g, u) => effect(g, u, 'chouzaGiant') ? chouzaBarrier : null,
      }),
    ],
    'akimichi-chouza-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'classWeakness', 1, { classes: ['physical', 'chakra'], amount: 10 }, true);
        hit(g, u, t, 10);
        living(g, u.side).forEach(ally => barrier(g, ally, 10, 1));
      }),
      enemies((g, u, targets) => repeat(g, u, 2, () => {
        targets.forEach(t => hit(g, u, t, 15));
        living(g, u.side).forEach(ally => { ally.shields += 15; });
      })),
      move('any', (g, u, t) => trap(g, u, t, 1, (game, source, _target, classes, { harmful }) => {
        if (!harmful || classes.includes('mental')) return false;
        hit(game, u, source, 20);
        return true;
      }, { counter: true, outgoing: t.side !== u.side })),
      block,
    ],
    'hyuuga-hiashi-(s)': Object.assign([
      enemy((g, u, t) => {
        const cloaked = u.hiashiCloak > 0;
        hit(g, u, t, cloaked ? 25 : 20, cloaked ? 'piercing' : 'normal');
        const frozenUntil = t.effects.cooldownFreeze?.until ?? -1;
        const rounds = cloaked ? 2 : 1;
        if (frozenUntil < g.turn + 2 * rounds) apply(g, t, 'cooldownFreeze', rounds, true, true);
      }),
      enemy((g, u, t) => hidden(g, t, 'hiashiPalmWall', 1, { owner: u, origin: skillOrigin(g, u) }, true)),
      enemy((g, u, t) => {
        hit(g, u, t, 30, 'piercing');
        if (available(g, u, t) && !g.context?.noEffects) putReadySkillsOnCooldown(g, t, 2);
      }, { allow: (_g, u) => u.hiashiCloak > 0 }),
      self((g, u) => {
        guard(g, u);
        if (u.hiashiCloak > 0) {
          heal(g, u, 10);
          later(g, u, 1, () => heal(g, u, 10), [u]);
        }
      }),
    ], {
      initialize: u => { u.hiashiCloak = 3; },
      afterCast: (g, u) => {
        if (g.context.name === 'Kyuubi-Enhanced Air Vacuum Palm' && u.hiashiCloak > 0) u.hiashiCloak--;
      },
    }),
    'nara-shikaku-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          stun(g, t, 'non-mental', 2);
          mark(g, t, u, 'masterShadow', 2);
        }
        hit(g, u, t, 20);
        when(g, u, 'dispersion', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'dispersion') ? dispersion : null }),
      enemies((g, u, targets) => targets.forEach(t => {
        if (!available(g, u, t)) return;
        mark(g, t, u, 'blackLily', 3);
        trap(g, u, t, 3, (game, _source, target, _classes, { skill }) => {
          if (/stun/i.test(skill.description)) mark(game, target, u, 'lilyStun', 3);
          return false;
        }, { outgoing: true });
      })),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, _source, target, classes, { harmful, skill }) => {
        if (!harmful || classes.startsWith('affliction') || !dealsDamage(skill.description)) return false;
        (game.context.absorb ??= new Set()).add(target);
        return true;
      })),
      block,
    ],
    'shizune-(s)': [
      move('all allies', (g, u, targets) => targets.forEach(t => heal(g, t, effect(g, u, 'reinforced') ? 20 : 15))),
      move('ally', (g, u, t) => trap(g, u, t, 1, () => true, { counter: true })),
      self((g, u) => {
        apply(g, u, 'reinforced', 3);
        changedDamage(g, u, 3, 10);
        when(g, u, 'shizuneSeal', 3, 3);
      }, { replace: (g, u) => effect(g, u, 'shizuneSeal') ? sealingBarrier : null }),
      block,
    ],
    'edo-tensei-torune-aburame-(s)': Object.assign([
      enemy((g, u, t) => nanoDamage.forEach((_, tier) => addNanoInfection(g, u, t, tier))),
      enemy((g, u, t) => {
        const others = living(g, t.side).filter(target => target !== t);
        for (const target of others) hit(g, u, target, 15);
        // The chosen enemy pays 1 more random chakra for their skills for 1 turn.
        if (available(g, u, t)) apply(g, t, 'skillTax', 1, 1, true);
        const survivors = others.filter(target => target.hp);
        if (survivors.length && infections(t, u).some(spreadable)) {
          spreadNanoInfection(g, u, t, [survivors[Math.floor(g.random() * survivors.length)]]);
        }
      }),
      self((g, u) => {
        const armor = { points: 25, until: Infinity, origin: skillOrigin(g, u), onBreak: () => gainChakra(g, u.side) };
        u.barriers = [...(u.barriers ?? []).filter(barrier => barrier !== u.edoBeetleArmor), armor];
        u.edoBeetleArmor = armor;
        // The damage reduction stacks up to 2 times.
        if (u.modifiers.filter(entry => entry.edoBeetleArmor).length < 2) {
          u.modifiers.push({ until: Infinity, reduction: 5, edoBeetleArmor: true, origin: skillOrigin(g, u) });
        }
      }),
      move('any', (g, u, t) => {
        if (t.side === u.side) {
          for (const ally of t === u ? living(g, u.side) : [t]) {
            const removed = infections(ally, u).length;
            ally.nanoInfections?.delete(u);
            if (removed) heal(g, ally, removed * (t === u ? 6 : 12));
          }
          if (t === u) u.shields += 10;
          return;
        }
        const previous = infections(t, u);
        t.nanoInfections?.delete(u);
        for (const stack of previous) {
          if (stack.tier) addNanoInfection(g, u, t, stack.tier - 1, stack.remaining);
        }
        const primary = previous.filter(stack => stack.tier === 0).length;
        if (primary) hit(g, u, t, 8 * primary, 'affliction');
      }),
    ], {
      onInfectedCast: (g, owner, source, targets, prior) => {
        const active = infections(source, owner);
        for (const stack of prior.filter(stack => spreadable(stack) && active.includes(stack))) {
          for (const target of targets) addNanoInfection(g, owner, target, stack.tier + 1, stack.remaining);
        }
      },
      onTargeted: (g, u, source, classes) => {
        if (hasBeetleArmorReduction(u) && /physical|melee/.test(classes)) {
          addNanoInfection(g, u, source, 2);
        }
      },
      afterCast: (g, u) => {
        if (!hasBeetleArmorReduction(u) || g.context.index === 2 ||
            !/physical|melee/.test(g.context.classes)) return;
        for (const target of g.context.resolvedTargets ?? []) addNanoInfection(g, u, target, 1);
      },
      onEnemyDefeat: (g, u, target) => {
        if (!infections(target, u).length) return;
        const survivors = living(g, target.side);
        if (survivors.length) addNanoInfection(g, u, survivors[Math.floor(g.random() * survivors.length)], 1);
      },
    }),
    'aburame-torune-(s)': [
      enemy((g, u, t) => { venomBeetle(g, u, t); poisonArmor(g, u, 'venomArmor', 15); }, {
        replace: (_g, u) => u.venomArmor?.points ? enemy(venomBeetle, { overrideCooldown: true, cost: () => ['random'] }) : null,
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => venomBeetle(g, u, t));
        poisonArmor(g, u, 'venomJar', 35);
      }, { replace: (_g, u) => u.venomJar?.points ? enemies((g, u, targets) => targets.forEach(t => venomBeetle(g, u, t)),
        { overrideCooldown: true, cost: () => ['random', 'random'] }) : null }),
      enemy((g, u, t) => {
        for (let beetle = 0; beetle < count(t, u, 'venom'); beetle++) disrupt(g, t, chakraTypes, u);
      }, { validTarget: (_g, u, t) => count(t, u, 'venom') > 0 }),
      block,
    ],
    'yamanaka-fu-(s)': [
      enemy((g, u, t) => hit(g, u, t, 25 + (marked(g, t, u, 'puppetVictim') || marked(g, t, u, 'quickSwitch') ? 15 : 0))),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          apply(g, t, 'friendlyGuard', 1, true, true);
          mark(g, t, u, 'quickSwitch', 2);
        }
        hit(g, u, t, 20, 'piercing');
      }),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source, _target, classes) => {
        if (!classes.includes('physical') && !classes.includes('chakra')) return false;
        mark(game, source, u, 'puppetVictim', 3);
        const puppet = enemy((g, caster, victim) => hit(g, caster, victim, 15),
          { copiedSkill: u.fighter.skills[4], cost: () => [], overrideCooldown: true });
        source.effects.puppetMove = { value: puppet, from: game.turn + 2, until: game.turn + 4 };
        return true;
      }, { counter: true })),
      block,
    ],
    'shimura-danzo-(s)': [
      self((g, u) => {
        u.sharinganStock = (u.sharinganStock ?? 10) - 2;
        u.izanagi = 2;
        displayWhile(g, u, u, () => u.izanagi > 0);
      }, { replace: (g, u) => effect(g, u, 'kotoCopy') || (u.izanagi ? borrowedKoto : u.sharinganStock === 0 ? reverseSeal : null) }),
      enemy((g, u, t) => repeat(g, u, 5, () => hit(g, u, t, 10, 'affliction'), undefined,
        { target: t, type: 'affliction', onRemove: () => apply(g, t, 'harmStun', 1, true, true) })),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'halfPower', 2, true, true);
        hit(g, u, t, 25, 'piercing');
      }),
      block,
    ],
    'chiyo-(s)': [
      self((g, u) => {
        const targets = allEnemies(g, u);
        if (!targets.length) return;
        const first = targets[Math.floor(g.random() * targets.length)];
        hit(g, u, first, 20);
        const others = targets.filter(t => t !== first);
        const next = others[Math.floor(g.random() * others.length)] ?? first;
        later(g, u, 1, () => hit(g, u, next, 20));
        u.sanbouBonus = (u.sanbouBonus ?? 0) + 5;
      }, { harmful: true }),
      enemy((g, u, t) => {
        stun(g, t, ['physical', 'chakra'], 1, true);
        hit(g, u, t, 20 + (u.sanbouBonus ?? 0), 'piercingIgnoresGuard');
        u.sanbouBonus = 0;
        apply(g, t, 'poisonFragile', 1, 5, true);
      }),
      move('ally', (g, u, t) => {
        apply(g, t, 'puppetry', 3);
        let triggered = -1;
        trap(g, u, t, 3, (game, _source, target, classes) => {
          if (triggered === game.turn || (!classes.includes('physical') && !classes.includes('chakra'))) return false;
          triggered = game.turn;
          (game.context.nullify ??= new Set()).add(target);
          return false;
        });
        when(g, u, 'reincarnate', 3, 2);
      }, { replace: (g, u) => effect(g, u, 'reincarnate') ? lifeReincarnation : null }),
      block,
    ],
    'kankuro-(s)': [
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
        if (!harmful) return false;
        mark(game, target, u, 'kuroari', 2);
        return true;
      }, { outgoing: true, counter: true })),
      enemy((g, u, t) => {
        hit(g, u, t, marked(g, t, u, 'kuroari') ? 40 : 25);
        later(g, u, 1, () => hit(g, u, t, 10, 'affliction'));
        when(g, u, 'finishingKnife', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'finishingKnife') ? finishingKnife : null }),
      self((g, u) => {
        for (const ally of living(g, u.side)) {
          changedDamage(g, ally, 3, 5);
          apply(g, ally, 'afflictionGuard', 3);
        }
        apply(g, u, 'salamander', 3);
      }, { replace: (g, u) => effect(g, u, 'salamander') ? salamander : null }),
      block,
    ],
    'kazekage-gaara-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 15, true);
        hit(g, u, t, 10 + 15 * (u.sandSummons ?? 0), 'piercing');
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        hit(g, u, t, 10 + 20 * (u.sandSummons ?? 0), 'piercing');
      }),
      self((g, u) => {
        u.sandSummons = (u.sandSummons ?? 0) + 1;
        displayWhile(g, u, u, () => u.sandSummons > 0);
        const start = g.turn;
        recurring(g, u, () => true, () => {
          if ((g.turn - start) % 6 === 0) living(g, u.side).forEach(t => { t.shields += 5; });
        });
      }, { allow: (_g, u) => (u.sandSummons ?? 0) < 2 }),
      block,
    ],
    'temari-(s)': [
      self((g, u) => {
        u.fanMoons = (u.fanMoons ?? 0) + 1;
        changedDamage(g, u, Infinity, 5);
        apply(g, u, 'power', Infinity, 5 * u.fanMoons);
      }, { replace: (_g, u) => u.fanMoons === 3 ? fanInterception : null }),
      enemy((g, u, t) => hit(g, u, t, 20, 'piercing')),
      enemies((g, u, targets) => targets.forEach(t => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 10, true);
        hit(g, u, t, 20);
      })),
      block,
    ],
    'maki-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'harmStun', 1, true, true);
        hit(g, u, t, 20 + (marked(g, t, u, 'clothSeal') ? 20 : 0) + (effect(g, u, 'weightedNet') ? 10 : 0), 'piercing');
      }),
      enemy((g, u, t) => {
        stun(g, t, ['physical', 'chakra'], 1, true);
        mark(g, t, u, 'clothSeal', 2);
      }),
      self((g, u) => {
        apply(g, u, 'halfGuard', 1);
        when(g, u, 'weightedNet', 1, 1);
        trap(g, u, u, 1, (game, source) => {
          apply(game, source, 'halfPower', 1, true, true);
          return false;
        });
      }),
      block,
    ],
    'uzuki-yugao': [
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        apply(g, t, 'moonVeil', 2, new Set([u]), true);
      }),
      enemy((g, u, t) => hit(g, u, t, last(g, u, 0) ? 30 : 15, 'piercing')),
      enemy((g, u, t) => {
        hit(g, u, t, 10, 'affliction');
        apply(g, t, 'friendlyGuard', 2, true, true);
        apply(g, t, 'harmStun', 2, true, true);
        apply(g, t, 'poisonFragile', 2, 5, true);
      }),
      block,
    ],
    'dodai-(s)': [
      move('all allies', (g, _u, targets) => targets.forEach(t => {
        apply(g, t, 'hardGuard', 3, 10);
        apply(g, t, 'afflictionGuard', 3);
        apply(g, t, 'stunImmune', 3);
      })),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          if (marked(g, t, u, 'rubberRope')) stun(g, t, 'all', 1);
          else apply(g, t, 'stunSkillBlock', 1, true, true);
        }
        hit(g, u, t, 20, 'piercing');
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 35);
        mark(g, t, u, 'rubberRope', 4);
        later(g, u, 4, () => {
          const allies = living(g, u.side);
          if (allies.length) guard(g, allies[Math.floor(g.random() * allies.length)]);
        });
      }),
      block,
    ],
    'akatsuchi-(s)': [
      enemy((g, u, t) => hit(g, u, t, attackBoost(g, u, 'assaultBoost', 25, 15)), {
        cost: (g, u, costs) => effect(g, u, 'assaultBoost') ? [...costs, 'random'] : costs,
      }),
      enemies((g, u, targets) => {
        const damage = attackBoost(g, u, 'golemBoost', 15, 10);
        targets.forEach(t => hit(g, u, t, damage));
      }, { cost: (g, u, costs) => effect(g, u, 'golemBoost') ? [...costs, 'random'] : costs }),
      enemy((g, u, t) => {
        if (available(g, u, t)) disrupt(g, t, chakraTypes, u, true);
        hit(g, u, t, 10, 'piercing');
        when(g, u, 'discount', 1, 2);
      }, { cost: (g, u, costs) => ['assaultBoost', 'golemBoost'].reduce((price, key) =>
        effect(g, u, key) ? minusRandom(price) : price, costs) }),
      block,
    ],
    'kurotsuchi-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, last(g, u, 1) ? 30 : 25);
        apply(g, u, 'halfGuard', 1);
      }),
      enemy((g, u, t) => {
        if (last(g, u, 0) && available(g, u, t)) stun(g, t, 'non-mental', 1);
        hit(g, u, t, 20, 'piercing');
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 20);
        if (available(g, u, t)) {
          apply(g, t, 'friendlyGuard', 1, true, true);
          mark(g, t, u, 'earthSpears', 2);
        }
      })),
      block,
    ],
    'ittan-(s)': [
      enemies((g, u, targets) => targets.forEach(t => {
        if (!available(g, u, t)) return;
        apply(g, t, 'poisonFragile', 2, 5, true);
        apply(g, t, 'weakness', 2, 5, true);
      })),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 10, true);
        allEnemies(g, u).forEach(enemy => hit(g, u, enemy, enemy === t ? 30 : 5));
      }),
      move('ally', (g, u, t) => {
        apply(g, u, 'nonMentalGuard', 1);
        apply(g, t, 'nonMentalGuard', 1);
      }),
      block,
    ],
    'kitsuchi-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'granite', 1, true, true);
        hit(g, u, t, 20);
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 10));
        living(g, u.side).forEach(t => {
          apply(g, t, 'hardGuard', 1, 10);
          apply(g, t, 'stunImmune', 1);
        });
      }, { cost: (g, u, costs) => last(g, u, 2) ? ['random'] : costs }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'non-mental', 2);
        hit(g, u, t, 40, 'piercing');
      }),
      block,
    ],
    'nii-yugito-(s)': [
      self((g, u) => {
        u.nibi = true;
        changedDamage(g, u, Infinity, 5);
        allEnemies(g, u).forEach(t => trap(g, u, t, Infinity, (game, _source, _target, _classes, { harmful }) => {
          if (harmful) u.effects.power = { value: (effect(game, u, 'power') ?? 0) + 5, until: game.turn + 2 };
          return false;
        }, { outgoing: true }));
      }, { replace: (_g, u) => u.nibi ? self((g, source) => {
        heal(g, source, 20);
        apply(g, source, 'halfGuard', 1);
      }) : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'supportTax', 2, true, true);
        repeat(g, u, 2, () => hit(g, u, t, 15));
      }, { allow: (_g, u) => Boolean(u.nibi) }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'damageCap', 1, true, true);
        hit(g, u, t, 30, 'piercing');
      }, { allow: (_g, u) => Boolean(u.nibi) }),
      block,
    ],
    'killer-bee-(s)': [
      self((g, u) => {
        apply(g, u, 'kenjutsu', 4);
        trap(g, u, u, 4, (game, source, _target, classes) => {
          if (!classes.includes('mental')) hit(game, u, source, 10, 'piercing');
          return false;
        });
      }, { replace: (g, u) => effect(g, u, 'kenjutsu') ? finalKenjutsu : null }),
      enemy((g, u, t) => hit(g, u, t, effect(g, u, 'kenjutsu') ? 40 : 20, 'piercing')),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source) => {
        hit(game, u, source, 15, 'piercing');
        return true;
      }, { counter: true })),
      block,
    ],
    'hachibi-bee-(s)': [
      self((g, u) => {
        u.hachibi = Math.min(3, (u.hachibi ?? 0) + 1);
        if (u.hachibi === 3) heal(g, u, 5);
      }),
      enemy((g, u, t) => {
        heal(g, u, 10);
        if (u.hachibi === 2) allEnemies(g, u).filter(enemy => enemy !== t).forEach(enemy => {
          if (available(g, u, enemy)) apply(g, enemy, 'harmStun', 1, true, true);
        });
        // A copied or mirrored use (no tails of its own) hits as the first tail.
        const tails = u.hachibi || 1;
        hit(g, u, t, [0, 30, 40, 65][tails], tails === 3 ? 'piercingIgnoresGuard' : 'normal');
      }, { allow: (_g, u) => Boolean(u.hachibi), ignoresInvulnerability: (_g, u) => u.hachibi === 3 }),
      enemies((g, u, targets) => {
        heal(g, u, 10);
        if (u.hachibi === 2) targets.forEach(t => afflictionOverTime(g, u, t, 2, 20));
        else targets.forEach(t => hit(g, u, t, u.hachibi === 3 ? 40 : 20));
      }, { allow: (_g, u) => Boolean(u.hachibi) }),
      block,
    ],
    'shinobi-alliance-a-(s)': Object.assign([
      self((g, u) => {
        u.allianceLightningCloak = true;
        displayWhile(g, u, u, () => u.allianceLightningCloak);
      },
        { replace: (g, u) => lightningCloakActive(g, u) ? lightningStraight : null }),
      enemy((g, u, t) => {
        stun(g, t, 'non-affliction', 1);
        hit(g, u, t, 25, 'piercing');
      }, { allow: lightningCloakActive }),
      enemy((g, u, t) => hit(g, u, t, 25, 'piercingIgnoresGuard'), { allow: lightningCloakActive }),
      enemy((g, u, t) => {
        destroyDestructibleDefense(g, t);
        hit(g, u, t, 10 + (u.thundercutBonus ?? 0));
      }, { allow: lightningCloakActive }),
    ], { afterCast: (g, u) => {
      if (!u.allianceLightningCloak || g.context.move.target !== 'enemy') return;
      if (g.context.index === 3) {
        u.thundercutBonus = 0;
        u.allianceDodgeStacks = 0;
        delete u.effects.allianceLightningDodge;
        return;
      }
      u.thundercutBonus = (u.thundercutBonus ?? 0) + 10;
      const stacks = u.allianceLastHarm === g.turn - 2 ? u.allianceDodgeStacks : 0;
      u.allianceDodgeStacks = Math.min(4, stacks + 1);
      u.allianceLastHarm = g.turn;
      apply(g, u, 'allianceLightningDodge', 1, u.allianceDodgeStacks * .1);
    } }),
    'shinobi-alliance-ohnoki-(s)': Object.assign([
      enemy((g, u, t) => {
        const previous = t.history.findLast(entry => entry.turn === g.turn - 1);
        if (previous && available(g, u, t)) apply(g, t, 'golemSmashStun', 1, previous.index, true);
        hit(g, u, t, 25);
      }, { replace: (_g, u) => u.stoneGolem ? null : rebuildSmallGolem }),
      move('ally', (g, u, t) => {
        apply(g, t, 'stoneGolemGuardian', 2, u);
        apply(g, u, 'halfGuard', 2);
      }, { replace: (_g, u) => u.stoneGolem ? null : rebuildGuardianGolem }),
      enemies((g, u, targets) => {
        const damage = u.stoneGolem ? 30 : 25;
        targets.forEach(t => {
          destroyDestructibleDefense(g, t);
          hit(g, u, t, damage, 'irreduciblePiercing');
        });
        when(g, u, 'skyscraperDiscount', 1, 1);
      }),
      enemy((g, u, t) => {
        when(g, u, 'ohnokiReconstruction', 1, 2);
        mark(g, t, u, 'dustSkyscraper', 2);
        later(g, u, 1, () => {
          if (!t.hp || !marked(g, t, u, 'dustSkyscraper')) return;
          delete t.marks.get(u).dustSkyscraper;
          // A Control skill: it is cancelled if the enemy went invulnerable or Ohnoki was stunned meanwhile.
          if (damageFlags(g, u, t).blocked || skyscraperStunned(g, u)) {
            g.log.push('Dust Release: Skyscraper was cancelled.');
            return;
          }
          destroyDestructibleDefense(g, t);
          hit(g, u, t, 65, 'irreduciblePiercing');
          if (!t.hp && u.hp) u.stoneGolem = Math.max(u.stoneGolem ?? 0, 15);
        });
      }, {
        cost: (g, u, costs) => effect(g, u, 'skyscraperDiscount') ? ['bloodline', 'ninjutsu', 'random'] : costs,
        replace: (g, u) => window(g, u, 'ohnokiReconstruction') ? dustReconstruction : null,
      }),
    ], { initialize: u => { u.stoneGolem = 15; } }),
    // Uchiha Obito (S) (obito-content.js).
    'uchiha-obito-(s)': [
      enemy((g, u, t) => {
        const protectedTarget = effect(g, t, 'invulnerable') || effect(g, t, 'obitoKamuiTransport');
        if (protectedTarget) disrupt(g, t, chakraTypes, u, true);
        heal(g, u, hit(g, u, t, 20, 'afflictionIgnoresGuard'));
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 25, 'piercingIgnoresGuard');
        apply(g, t, 'obitoKamuiTransport', 2, u, true);
      }),
      enemy((g, u, t) => {
        const protectedTarget = effect(g, t, 'invulnerable') || effect(g, t, 'obitoKamuiTransport');
        hit(g, u, t, 20 + (protectedTarget ? 15 : 0), 'afflictionIgnoresGuard');
      }),
      move('ally', (g, u, t) => {
        apply(g, t, 'obitoStyleBarrier', 2, (game, attacker) => {
          delete t.effects.obitoStyleBarrier;
          strikeAs(game, u, 'Uchiha Style Barrier', 3, 'affliction, instant.', () => {
            guard(game, t);
            hit(game, u, attacker, 20, 'affliction');
          });
        });
      }),
    ],
    // Rehabilitated Obito (S) (rehabilitated-obito-content.js). Space-Time Rift is catalog skill 5.
    'rehabilitated-obito-(s)': [
      // Left-Eye Kamui advances the existing Rift or opens one on the enemy's last used skill.
      // Mangekyo Overexertion: Obito takes 5 affliction; every use after the first: +1 random, +10 damage,
      // +5 self-damage (does not stack further).
      enemy((g, u, t) => {
        const again = Boolean(u.leftKamuiUsed);
        u.leftKamuiUsed = true;
        hit(g, u, t, again ? 30 : 20, 'piercingIgnoresGuard');
        if (t.hp && !accelerateRift(g, t)) rift(g, u, t, t.lastUsedIndex, u.fighter.skills[5]);
        harm(g, u, u, again ? 10 : 5, 'affliction');
      }, { cost: (g, u, costs) => (u.leftKamuiUsed ? [...costs, 'random'] : costs) }),
      // Right-Eye Kamui (invisible): counters the first new harmful enemy skill on the target for 1 turn and sends
      // that skill into a Space-Time Rift.
      move('ally', (g, u, t) => {
        trap(g, u, t, 1, (game, source, _target, _classes, context) => {
          if (source.side === t.side || context?.harmful === false) return false;
          rift(game, u, source, context?.index, u.fighter.skills[5]);
        }, { counter: true });
      }),
      // Abandoned and Forgotten treats a character who lost a skill to the Rift as dead for 2 turns.
      move('any', (g, u, t) => {
        const rounds = 2;
        const until = g.turn + rounds * 2 - 1;
        apply(g, t, 'forgotten', rounds, true, t.side !== u.side);
        if (!(t.effects.forgotten?.until >= until)) t.effects.forgotten = { until, value: true };
        g.log.push(`${t.fighter.name} was abandoned in another dimension.`);
      }, { validTarget: (_g, _u, t) => [...(t.rifts?.values() ?? [])].some(entry => entry.permanent) }),
      // Kamui Save: for 1 turn the target ignores the first new enemy skill used on them; Obito takes 5
      // affliction; each use in a row costs 1 more random (stacks).
      move('ally', (g, u, t) => {
        const again = u.kamuiSaveTurn === g.turn - 2;
        u.kamuiSaveStreak = again ? (u.kamuiSaveStreak ?? 0) + 1 : 0;
        u.kamuiSaveTurn = g.turn;
        trap(g, u, t, 1, (_game, source) => {
          if (source.side === t.side) return false;
        }, { counter: true });
        harm(g, u, u, 5, 'affliction');
      }, { cost: (g, u, costs) => (u.kamuiSaveTurn === g.turn - 2
        ? [...costs, ...Array((u.kamuiSaveStreak ?? 0) + 1).fill('random')] : costs) }),
    ],
    'shinobi-alliance-darui-(s)': Object.assign([
      enemy((g, u, t) => {
        changedDamage(g, u, 1, 5);
        if (effect(g, t, 'immunity') || effect(g, t, 'perfectSusanoo')) return;
        trap(g, u, t, 1, game => {
          gainChakra(game, u.side);
          mark(game, t, u, 'daruiExposedSoul', 2);
          apply(game, t, 'daruiSoulNullification', 2, true, true);
        }, { outgoing: true });
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 20);
        if (!marked(g, t, u, 'daruiExposedSoul')) return;
        delete t.marks.get(u).daruiExposedSoul;
        hit(g, u, t, 10, 'affliction');
        mark(g, t, u, 'daruiSoulCutter', 3);
        apply(g, t, 'daruiSoulNullification', 3, true, true);
      }),
      enemy((g, u, t) => {
        const cut = marked(g, t, u, 'daruiSoulCutter');
        hit(g, u, t, cut ? 40 : 25, 'affliction');
        if (cut) {
          disrupt(g, t, chakraTypes, u);
          stun(g, t, 'all', 1, true);
        }
      }),
      self((g, u) => {
        guard(g, u);
        u.panthersReady = true;
      }, { replace: (_g, u) => u.panthersReady ? blackLightningPanthers : null }),
    ], { afterCast: (g, u) => {
      if (g.context.move !== blackLightningPanthers) return;
      u.panthersReady = false;
      u.cooldown[3] = Math.max(u.cooldown[3], g.turn + 6);
    } }),
    'darui-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 1);
        allEnemies(g, u).filter(enemy => enemy !== t).forEach(enemy =>
          hit(g, u, enemy, marked(g, enemy, u, 'electricWall') ? 20 : 15, 'piercing'));
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        if (!available(g, u, t)) return;
        mark(g, t, u, 'electricWall', 2);
        trap(g, u, t, 1, game => hit(game, u, t, 5, 'affliction'), { outgoing: true });
      })),
      enemy((g, u, t) => {
        hit(g, u, t, marked(g, t, u, 'electricWall') ? 40 : 35, 'piercingIgnoresGuard');
        apply(g, t, 'lightningTax', 1, 2, true);
      }),
      block,
    ],
    'omoi-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'noInvulnerability', 1, true, true);
        hit(g, u, t, 20, 'piercing');
        living(g, u.side).forEach(ally => cleanseHarmful(g, ally));
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          apply(g, t, 'supportStun', 1, true, true);
          apply(g, t, 'friendlyGuard', 1, true, true);
        }
        hit(g, u, t, 20, 'piercing');
      }),
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful, skill }) => {
        if (!harmful || !dealsDamage(skill.description)) return false;
        hit(game, u, target, 10, 'piercing');
        stun(game, target, 'physical', 1);
        return true;
      }, { outgoing: true, counter: true })),
      block,
    ],
    'shee-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 25);
        trap(g, u, u, 1, (game, _source, target) => guard(game, target));
      }),
      move('ally', (g, _u, t) => heal(g, t, 25)),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'friendlyGuard', 1, true, true);
        hit(g, u, t, 35);
      }),
      block,
    ],
    'atsui-(s)': [
      self((g, u) => trap(g, u, u, 4, (game, source, _target, classes) => {
        if (!classes.includes('mental')) hit(game, u, source, 10, 'affliction');
        u.cooldown[1] = u.cooldown[2] = 0;
        return false;
      })),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'forcedTarget', 1, u, true);
        hit(g, u, t, 25, 'piercing');
        cinders(g, u, t);
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 20, 'affliction');
        cinders(g, u, t);
      })),
      block,
    ],
    'ao-(s)': [
      enemy((g, u, t) => trap(g, u, t, 3, (game, _source, target, _classes, { skill }) => {
        target.effects.rangedExposure = { until: game.turn + 1, value: true };
        if (/invisible/i.test(skill.description)) game.log.push(`${target.fighter.name}'s ${skill.name} was revealed.`);
        return false;
      }, { outgoing: true })),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'exposed', 1, true, true);
        hit(g, u, t, marked(g, t, u, 'sensingBarrier') ? 25 : 20);
        mark(g, t, u, 'sensingBarrier', 2);
        if (u.aoSealUsed) aoSeal(g, u);
      }),
      self((g, u) => {
        u.aoSealUsed = true;
        aoSeal(g, u);
        later(g, u, 3, () => aoSeal(g, u));
      }, { allow: (_g, u) => !u.aoSealUsed }),
      block,
    ],
    'chojuro-(s)': [
      enemies((g, u, targets) => {
        targets.forEach(t => strider(g, u, t, 10));
        when(g, u, 'striderSingle', 1, 2);
      }, { replace: (g, u) => effect(g, u, 'striderSingle') ? enemy((game, source, t) => strider(game, source, t, 20),
        { overrideCooldown: true }) : null }),
      enemy((g, u, t) => {
        if (t.shields || t.barriers?.some(layer => layer.points && layer.until >= g.turn) ||
            t.modifiers.some(entry => entry.until >= g.turn) || effect(g, t, 'hardGuard') || effect(g, t, 'jacket')) {
          strider(g, u, t, effect(g, u, 'striderSingle') ? 20 : 10);
        }
        hit(g, u, t, 40, 'piercing');
      }),
      self((g, u) => trap(g, u, u, 1, (game, source, _target, classes) => {
        if (classes.includes('chakra')) return false;
        mark(game, source, u, 'hiramekarei', Infinity);
        return true;
      }, { counter: true, repeatCounter: true })),
      block,
    ],
    'fuuton-naruto-(s)': [
      windRasengan(25, 1),
      windRasengan(40, 2),
      self((_g, u) => { u.windClones = 5; }, { allow: (_g, u) => !u.windClones }),
      block,
    ],
    'four-tail-kyuubi-naruto-(s)': [
      self((g, u) => {
        u.fourTails = true;
        changedDamage(g, u, Infinity, 15);
        u.shields += 20;
        apply(g, u, 'stunImmune', Infinity);
      }, { replace: (_g, u) => u.fourTails ? gatherKyuubi : null }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, last(g, u, 2) ? 20 : 15, 'piercing'));
        displayNextTurn(g, u);
      }, { allow: (_g, u) => Boolean(u.fourTails) }),
      enemy((g, u, t) => {
        hit(g, u, t, 50 + 5 * (u.bombGathers ?? 0), 'piercing');
        displayNextTurn(g, u);
      }, {
        allow: (_g, u) => Boolean(u.fourTails),
        cost: (g, u, costs) => last(g, u, 1) ? minusRandom(costs) : costs,
      }),
      block,
    ],
    'jiraiya-(s)': [
      enemies((g, u, targets) => {
        for (const t of targets) {
          hit(g, u, t, 10, 'affliction');
          (t.oilOwners ??= new Set()).add(u);
          displayWhile(g, u, t, () => t.oilOwners?.has(u));
          if (marked(g, t, u, 'lionMane')) {
            g.ticks = g.ticks.filter(entry => entry.source !== t || !/action|control/.test(entry.context?.classes ?? ''));
          }
        }
        u.readyKaton = true;
      }, { replace: (_g, u) => u.readyKaton ? katon : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 10, true);
        hit(g, u, t, marked(g, t, u, 'lionMane') ? 45 : 35);
      }),
      move('ally', (g, u, t) => trap(g, u, t, 2, (game, source) => {
        hit(game, u, source, 10, 'piercing');
        apply(game, source, 'weakness', 1, 15, true);
        mark(game, source, u, 'lionMane', 2);
        return false;
      })),
      block,
    ],
    'sennin-jiraiya-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'shortCounters', 1, true, true);
        hit(g, u, t, 20, 'piercing');
        hit(g, u, t, 15);
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 15, 'piercing'));
        apply(g, u, 'nonMentalDamageGuard', 1);
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'exposed', 1, true, true);
        hit(g, u, t, 45);
      }, { cost: (g, u, costs) => last(g, u, 0) ? ['ninjutsu', 'random']
        : last(g, u, 1) ? ['taijutsu', 'random'] : costs }),
      block,
    ],
    // Fukasaku (S) and Shima (S) always fight together (see fukasaku-shima-content.js).
    'fukasaku-(s)': [
      enemy((g, u, t) => {
        const bound = Boolean(sagePartner(g, u) && marked(g, t, sagePartner(g, u), 'fightingTongueBind'));
        const targetable = available(g, u, t);
        hit(g, u, t, bound ? 25 : 20, bound ? 'piercing' : undefined);
        if (bound && targetable) removeHelpful(g, t);
      }),
      enemy(frogDuet),
      enemies(toadConfrontation(['supportStun', 'exposed'])),
      self(chakraReplenishment),
    ],
    'shima-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercingIgnoresGuard');
        if (t.hp) {
          mark(g, t, u, 'fightingTongueBind', 1);
          // For 1 turn their active cooldowns are paralyzed and new cooldowns are increased by 2.
          apply(g, t, 'cooldownFreeze', 1, true, true);
          apply(g, t, 'lightningTax', 1, Math.max(2, effect(g, t, 'lightningTax') || 0), true);
        }
      }),
      enemy(frogDuet),
      enemies(toadConfrontation(['harmStun'])),
      self(chakraReplenishment),
    ],
    'sennin-naruto-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        hit(g, u, t, 25);
        when(g, u, 'sageShuriken', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'sageShuriken') ? sageShuriken : null }),
      self((g, u) => { cleanseHarmful(g, u); heal(g, u, 25); }),
      enemies((g, u, targets) => {
        for (const t of targets) if (available(g, u, t) && !effect(g, t, 'stunImmune')) {
          apply(g, t, 'stunSkillBlock', 1, true, true);
          apply(g, t, 'drainSkillBlock', 1, true, true);
        }
        when(g, u, 'sageBarrage', 1, 2);
      }, { replace: (g, u) => effect(g, u, 'sageBarrage') ? sageBarrage : null }),
      block,
    ],
    'orochimaru-(s)': [
      enemy(extensiveKusanagi),
      enemy(snakeHorde),
      enemy((g, u, t) => {
        extensiveKusanagi(g, u, t);
        snakeHorde(g, u, t);
        const layer = { points: 20, until: g.turn + 5, onBreak: () => delete u.effects.stunImmune };
        (u.barriers ??= []).push(layer);
        apply(g, u, 'stunImmune', 3);
      }),
      block,
    ],
    'yakushi-kabuto-(s)': [
      move('any', (g, u, t) => {
        const bonus = 10 * (u.deadSoul ?? 0);
        if (u.side !== t.side) {
          heal(g, u, 5 + bonus);
          if (available(g, u, t)) apply(g, t, 'stunSkillBlock', 1, true, true);
          hit(g, u, t, 20 + bonus, 'piercing');
        } else {
          heal(g, t, 20 + bonus);
          cleanseAffliction(g, t);
          apply(g, t, 'stunImmune', 1);
        }
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 25);
        allEnemies(g, u).filter(other => other !== t && available(g, u, other))
          .forEach(other => apply(g, other, 'healSkillBlock', 2, true, true));
        u.deadSoul = (u.deadSoul ?? 0) + 1;
      }),
      self((g, u) => apply(g, u, 'cellsTakeover', 2)),
      block,
    ],
    'uchiha-sasuke-(s)': Object.assign([
      self((g, u) => {
        u.lightningStarted = true; u.lightningStacks = 1;
        displayWhile(g, u, u, () => u.lightningStarted);
      }, { allow: (_g, u) => !u.lightningStarted }),
      enemy(lightningWave(15, 5), { replace: (g, u) => effect(g, u, 'sasukeCurse')
        ? enemy(lightningWave(25, 15, 'affliction'), { catalogIndex: 5 }) : null }),
      enemy(lightningBlade(20, 10), { replace: (g, u) => effect(g, u, 'sasukeCurse')
        ? enemy(lightningBlade(35, 20), { catalogIndex: 6 }) : null }),
      block,
    ], { onLowHealth: (g, u) => {
      if (u.sasukeCurseUsed) return;
      u.sasukeCurseUsed = true;
      const context = g.context;
      g.context = null;
      cleanseAffliction(g, u);
      barrier(g, u, 30, 3);
      when(g, u, 'sasukeCurse', 3, 3);
      g.context = context;
    } }),
    'hozuki-suigetsu-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 20);
        u.shields += 10;
        barrier(g, u, 5, 1);
        u.hydroBonus = (u.hydroBonus ?? 0) + 5;
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 40 + (u.hydroBonus ?? 0), 'piercing');
        u.hydroBonus = 0;
        u.shields += 15;
        barrier(g, u, 10, 1);
      }),
      self((g, u) => repeat(g, u, 3, () => { gainChakra(g, u.side); u.shields += 10; })),
      block,
    ],
    'karin-(s)': [
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
        if (!harmful) {
          target.effects.skillTax = { value: 1, from: game.turn + 2, until: game.turn + 4 };
          return true;
        }
        target.effects.harmStun = { value: true, from: game.turn + 2, until: game.turn + 2 };
        return true;
      }, { outgoing: true, counterWhen: ({ harmful }) => harmful })),
      enemy((g, u, t) => {
        if (!effect(g, t, 'stunImmune')) apply(g, t, 'stunSkillBlock', 2, true, true);
        hit(g, u, t, 30, 'ignoresGuard');
      }),
      move('ally', (g, u, t) => { heal(g, t, 35); hit(g, u, u, 5, 'affliction'); },
        { validTarget: (_g, u, t) => u !== t }),
      block,
    ],
    'juugo-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        hit(g, u, t, 35);
      }, { cost: (g, u, base) => effect(g, u, 'killerImpulse') ? ['random', 'random'] : base }),
      self((g, u) => {
        apply(g, u, 'killerImpulse', 3);
        repeat(g, u, 3, () => {
          for (let index = 0; index < 3; index++) {
            const enemies = allEnemies(g, u);
            if (!enemies.length) break;
            hit(g, u, enemies[Math.floor(g.random() * enemies.length)], 25, 'piercingIgnoresGuard');
          }
        });
      }, { harmful: true }),
      move('ally', (g, u, t) => {
        heal(g, t, 25);
        t.shields += 10;
        u.fusionTax = (u.fusionTax ?? 0) + 1;
      }),
      block,
    ],
    'cursed-seal-juugo-(s)': [
      enemy((g, u, t) => {
        afflictionOverTime(g, u, t, 3, 10, true);
        trap(g, u, t, 3, (game, _source, _target, _classes, { harmful }) => {
          if (harmful) u.effects.psychotic = { value: true, until: game.turn + 2 };
          return false;
        }, { outgoing: true });
      }),
      enemy((g, u, t) => hit(g, u, t, 45),
        { cost: (g, u, base) => effect(g, u, 'psychotic') ? ['random', 'random'] : base }),
      enemy((g, u, t) => {
        heal(g, u, hit(g, u, t, 15, 'affliction'));
        apply(g, t, 'exposed', 2, true, true);
        apply(g, u, 'immunity', 1);
      }, { cost: (g, u, base) => effect(g, u, 'psychotic') ? ['random'] : base }),
      block,
    ],
    'hebi-sasuke-(s)': [
      enemy((g, u, t) => { hit(g, u, t, 20, 'piercing'); when(g, u, 'power', 1, 3, 10); }),
      self((g, u) => trap(g, u, u, 1, (game, source) => {
        hit(game, u, source, 10, 'piercing');
        u.shields += 10;
        return true;
      }, { counter: true })),
      execution(35, 15),
      block,
    ],
    // Mangekyou Sasuke (S) rework (December 19, kito's kit sheet; text in mangekyou-sasuke-rework-content.js).
    'akatsuki-sasuke': (() => {
      const mastered = (g, u) => effect(g, u, 'akatsukiAmaterasuMastery');
      const burnout = (g, u, target) => strikeAs(g, u, 'Amaterasu Burnout', 4, 'affliction, instant', () => {
        if (available(g, u, target)) apply(g, target, 'healingReduction', 2, .75, true);
        afflictionOverTime(g, u, target, 2, 5);
      });
      return [
        enemy((g, u, target) => {
          const damage = 10 + (u.wildAmaterasuBonus ?? 0);
          hit(g, u, target, damage, 'affliction');
          u.wildAmaterasuBonus = damage;
          if (target.hp && mastered(g, u) && !g.context.noEffects && !g.context.convert) burnout(g, u, target);
        }, { randomTarget: (g, u) => !mastered(g, u) }),
        enemy((g, u, target) => {
          if (!available(g, u, target)) return;
          stun(g, target, 'all', 1);
          apply(g, target, 'cooldownFreeze', 1, true, true);
          apply(g, target, 'akatsukiAfflictionExposure', 2, 5, true);
        }),
        self((g, u) => {
          if (g.context.noEffects) return;
          barrier(g, u, 25, Infinity);
          apply(g, u, 'akatsukiAmaterasuMastery', 3);
          if (u.effects.akatsukiAmaterasuMastery) u.effects.akatsukiAmaterasuMastery.from = g.turn + 2;
        }),
        self((g, u) => {
          if (g.context.noEffects) return;
          trap(g, u, u, 1, (game, attacker) => {
            strikeAs(game, u, 'Channeled Chidori', 3, 'chakra, instant', () => hit(game, u, attacker, 15, 'piercing'));
            u.cooldown = u.cooldown.map(until => until > game.turn ? Math.max(game.turn, until - 2) : until);
            return true;
          }, { counter: true, repeatCounter: true });
        }),
      ];
    })(),
    'mangekyou-sasuke-(s)': (() => {
      // Amaterasu stacks on one enemy share one status ('sasukeAmaterasu'); each stack burns 5 a turn on Sasuke's turns
      // (they keep burning if he dies: Amaterasu is Instant). Only the stacks Sasuke puts on with the skill spread.
      const amaterasu = (g, t) => effect(g, t, 'sasukeAmaterasu');
      const burning = (g, t) => Boolean(amaterasu(g, t)?.stacks.size);
      const flameBurned = t => (t.sasukeFlameBurns ?? 0) > 0;
      const spreading = (g, t, value) => amaterasu(g, t) === value && [...value.stacks].some(stack => stack.spreads);
      const addAmaterasu = (g, u, t, spreads) => {
        const rounds = 3;
        const previous = amaterasu(g, t);
        const value = previous ?? { stacks: new Set() };
        const before = previous ? t.effects.sasukeAmaterasu.until : -1;
        apply(g, t, 'sasukeAmaterasu', rounds, value, true);
        if (t.effects.sasukeAmaterasu?.value !== value) return;
        // Burns on Sasuke's next 3 turns; the status lasts until the last of them.
        const first = g.turn % 2 === u.side ? g.turn + 2 : g.turn + 1;
        const last = first + (rounds - 1) * 2;
        const entry = t.effects.sasukeAmaterasu;
        entry.until = Math.max(before, last);
        Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true,
          get: () => (value.stacks.size > 1 ? [`${value.stacks.size} stacks of Amaterasu.`] : []) });
        const stack = { spreads };
        value.stacks.add(stack);
        let left = rounds;
        g.recurring.push({
          source: u, persistsAfterDefeat: true,
          active: () => left > 0 && t.hp > 0 && amaterasu(g, t) === value && value.stacks.has(stack),
          run: () => {
            left--;
            if (!left) value.stacks.delete(stack);
            hit(g, u, t, 5, 'affliction');
          },
        });
        if (!spreads || value.watching) return;
        // A new helpful skill the enemy uses on their allies gives each of those allies a stack of Amaterasu.
        value.watching = true;
        (t.castWatchers ??= []).push({
          origin: skillOrigin(g, u),
          until: Infinity,
          active: () => t.hp > 0 && spreading(g, t, value),
          run(game, caster, { harmful, target } = {}) {
            if (harmful) return;
            const chosen = target === 'all allies' ? living(game, caster.side) : Array.isArray(target) ? target : [target];
            const allies = chosen.filter(ally => ally && ally !== caster && ally.side === caster.side && ally.hp > 0);
            for (const ally of allies) {
              strikeAs(game, u, 'Amaterasu', 2, 'affliction, instant, ranged.', () => addAmaterasu(game, u, ally, false));
              game.log.push(`Amaterasu spread to ${ally.fighter.name}.`);
            }
          },
        });
      };
      // Susanoo Unleashed (invisible until triggered): Dark Genjutsu or Amaterasu gives 40 destructible defense for
      // 1 turn, and Sasuke's next turn swaps Susanoo Unleashed for Susanoo Squish or Susanoo Arrow.
      const unleash = (g, u, kind) => {
        if (!effect(g, u, 'susanooUnleashedReady')) return;
        delete u.effects.susanooUnleashedReady;
        barrier(g, u, 40, 1);
        u.susanooAlternate = { kind, turn: g.turn };
        const before = g.statusContext;
        g.statusContext = { source: u, index: 1, name: 'Susanoo Unleashed' };
        try { apply(g, u, 'susanooUnleashed', 1); } finally { if (before) g.statusContext = before; else delete g.statusContext; }
        g.log.push(`${u.fighter.name}'s Susanoo was unleashed.`);
      };
      // Susanoo Squish: a stun the enemy already has lasts 1 more turn (kito); no cooldown (kito).
      const squish = enemy((g, u, t) => {
        const reach = available(g, u, t);
        const stunned = Boolean(effect(g, t, 'stun')?.length);
        if (reach && !g.context?.noEffects) {
          apply(g, t, 'exposed', 1, true, true);
          if (stunned && t.effects.stun) t.effects.stun.until += 2;
        }
        hit(g, u, t, 20);
      }, { catalogIndex: 4, cooldownSlot: 4 });
      // Susanoo Arrow: Bypassing; affliction damage against an enemy burning from Amaterasu or Susanoo Flame Control.
      const arrow = enemy((g, u, t) => {
        hit(g, u, t, 35, burning(g, t) || flameBurned(t) ? 'affliction' : 'ignoresGuard');
      }, { catalogIndex: 5, cooldownSlot: 5, ignoresInvulnerability: true });
      return [
        // Dark Genjutsu
        enemy((g, u, t) => {
          if (available(g, u, t)) {
            stun(g, t, 'all', 1);
            // A turn and a half (kito): the stun stays on into Sasuke's next turn, where Susanoo Squish can extend it.
            if (t.effects.stun?.value?.includes('all')) t.effects.stun.until = Math.max(t.effects.stun.until, g.turn + 2);
            apply(g, t, 'afflictionFragile', 1, true, true);
          }
          hit(g, u, t, 20, 'piercing');
          unleash(g, u, 'squish');
        }),
        // Susanoo Unleashed, then Susanoo Squish or Susanoo Arrow for the turn after it triggers.
        self((g, u) => hidden(g, u, 'susanooUnleashedReady', Infinity), {
          allow: (g, u) => !effect(g, u, 'susanooUnleashedReady'),
          replace: (g, u) => u.susanooAlternate?.turn === g.turn - 2 ? (u.susanooAlternate.kind === 'squish' ? squish : arrow) : null,
        }),
        // Amaterasu: not on an enemy already burning from it, unless Susanoo Flame Control burns them too.
        enemy((g, u, t) => {
          const reach = available(g, u, t);
          hit(g, u, t, 15, 'affliction');
          if (reach && t.hp && !g.context?.noEffects) addAmaterasu(g, u, t, true);
          unleash(g, u, 'arrow');
        }, { validTarget: (g, _u, t) => !burning(g, t) || flameBurned(t) }),
        // Susanoo Flame Control: 20 damage reduction for 1 turn; enemies who use a new non-mental skill on Sasuke
        // meanwhile take 5 affliction damage each turn for the rest of the game (stacks).
        self((g, u) => {
          changedDamage(g, u, 1, 20);
          apply(g, u, 'sasukeFlameControl', 1);
          trap(g, u, u, 1, (game, source, _target, classes) => {
            if (source.side === u.side || classes.includes('mental')) return false;
            source.sasukeFlameBurns = (source.sasukeFlameBurns ?? 0) + 1;
            apply(game, source, 'sasukeFlameBurn', Infinity, source.sasukeFlameBurns, true);
            hit(game, u, source, 5, 'affliction');
            game.recurring.push({ source: u, persistsAfterDefeat: true, active: () => source.hp > 0,
              run: () => hit(game, u, source, 5, 'affliction') });
            return false;
          });
        }),
      ];
    })(),
    'susanoo-sasuke-(s)': [
      self((g, u) => {
        u.susanooMangekyo = false;
        u.susanoo = { points: 50, until: Infinity, origin: skillOrigin(g, u), onBreak: () => {
          u.susanooMangekyo = false;
          stun(g, u, 'all', 2, true);
        } };
        (u.barriers ??= []).push(u.susanoo);
      }, { replace: (_g, u) => u.susanoo?.points ? susanooSharingan : null }),
      enemy((g, u, t) => {
        removeDefense(t);
        hit(g, u, t, 20 + 5 * Math.floor((u.susanoo?.points ?? 0) / 10), 'piercing');
      }, { allow: (_g, u) => Boolean(u.susanoo?.points) }),
      enemy((g, u, t) => {
        let damage = 2;
        hit(g, u, t, damage, 'affliction');
        recurring(g, u, () => {
          if (t.hp) return true;
          u.cooldown[2] = 0;
          return false;
        }, () => hit(g, u, t, damage, 'affliction'));
        trap(g, u, t, Infinity, () => { damage = Math.min(100, damage * 2); return false; }, { outgoing: true });
      }, { allow: (_g, u) => Boolean(u.susanoo?.points) }),
      block,
    ],
    'raikage-(s)': [
      self((g, u) => {
        u.raikageUses = (u.raikageUses ?? 0) + 1;
        u.raikageCharge = u.raikageUses;
        displayWhile(g, u, u, () => u.raikageCharge > 0);
      }, { cost: (_g, u, costs) => [...costs, ...Array(u.raikageUses ?? 0).fill('random')] }),
      enemy((g, u, t) => {
        hit(g, u, t, 30);
        if (available(g, u, t)) {
          apply(g, t, 'weakness', 1, 15, true);
          later(g, u, 1, () => stun(g, t, 'all', 1));
        }
      }),
      enemy((g, u, t) => { removeDefense(t); hit(g, u, t, 20, 'piercing'); }),
      block,
    ],
    'mizukage-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        hit(g, u, t, effect(g, u, 'prisonLava') ? 35 : 25, 'affliction');
      }, { cost: (g, u, costs) => effect(g, u, 'prisonLava') ? [...costs, 'random'] : costs }),
      enemies((g, u, targets) => {
        apply(g, u, 'prisonLava', 3);
        repeat(g, u, 3, () => {
          targets.forEach(t => hit(g, u, t, 5, 'affliction'));
          const enemies = allEnemies(g, u);
          if (enemies.length) apply(g, enemies[Math.floor(g.random() * enemies.length)], 'friendlyGuard', 1, true, true);
        });
      }),
      enemies((g, u, targets) => {
        targets.forEach(removeDefense);
        const damage = effect(g, u, 'prisonLava') ? 20 : 15;
        repeat(g, u, 2, () => targets.forEach(t => hit(g, u, t, damage, 'affliction')));
      }),
      block,
    ],
    'tsuchikage-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 10, 'affliction');
        apply(g, t, 'friendlyGuard', 1, true, true);
        apply(g, t, 'harmStun', 1, true, true);
        mark(g, t, u, 'dust', 2);
        when(g, u, 'dustImplode', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'dustImplode') ? dustImplode : null }),
      enemy((g, u, t) => { if (available(g, u, t)) apply(g, t, 'harmTax', 2, true, true); }),
      enemy((g, u, t) => { hit(g, u, t, 30); u.shields += 15; }),
      block,
    ],
    'tsunade-(s)': [
      enemy((g, u, t) => { stripGuards(t); hit(g, u, t, 25); }),
      self((_g, u) => { u.katsuyuHealth = 80; }, { replace: (_g, u) => u.katsuyuHealth > 0 ? networkHealing : null }),
      move('ally', (g, u, t) => { heal(g, u, 35); t.hp = u.hp; }, { validTarget: (_g, u, t) => u !== t }),
      block,
    ],
    'mifune-(s)': [
      enemies((g, u, targets) => {
        targets.forEach(t => {
          if (available(g, u, t)) apply(g, t, 'weakness', 1, 5, true);
          hit(g, u, t, 5, 'piercing');
        });
        living(g, u.side).forEach(t => when(g, t, 'samuraiMelee', 1, 1));
        (u.flashSlots ??= new Set()).add(0);
      }, { replace: (_g, u) => u.flashSlots?.has(0) ? flashes[0] : null }),
      enemy((g, u, t) => {
        hit(g, u, t, 15, 'piercing');
        apply(g, u, 'classGuard', 1, ['physical']);
        (u.flashSlots ??= new Set()).add(1);
      }, { replace: (_g, u) => u.flashSlots?.has(1) ? flashes[1] : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'friendlyGuard', 1, true, true);
        hit(g, u, t, 15, 'piercing');
        (u.flashSlots ??= new Set()).add(2);
      }, { replace: (_g, u) => u.flashSlots?.has(2) ? flashes[2] : null }),
      block,
    ],
    'senju-hashirama': [
      woodForm('woodDragon', 'chakra', (g, u, t) => disrupt(g, t, chakraTypes, u, true), (g, u, t) => {
        u.shields += t.shields;
        t.shields = 0;
        u.modifiers.push(...t.modifiers.filter(entry => entry.until >= g.turn));
        t.modifiers = [];
        for (const key of ['invulnerable', 'classGuard', 'hardGuard', 'stunImmune', 'afflictionGuard', 'absoluteGuard']) {
          if (!effect(g, t, key)) continue;
          u.effects[key] = t.effects[key];
          delete t.effects[key];
        }
      }),
      woodForm('woodHuman', 'physical', (g, u, t) => hit(g, u, t, 20), (g, u, t) => hit(g, u, t, 20)),
      self((g, u) => {
        living(g, u.side).forEach(t => { t.shields += 35; });
        apply(g, u, 'thousandHands', 3);
      }),
      block,
    ],
    'uchiha-madara': [
      self((g, u) => apply(g, u, 'eternalMangekyou', 4), {
        replace: (g, u) => effect(g, u, 'eternalMangekyou') ?
          self((game, source) => apply(game, source, 'immunity', 1), { overrideCooldown: true, cost: () => [] }) : null,
      }),
      enemy((g, u, target) => {
        const enemies = allEnemies(g, u);
        repeat(g, u, 3, () => enemies.forEach(t => hit(g, u, t, t === target ? 10 : 5, 'affliction')));
        for (const t of enemies) trap(g, u, t, 3, (game, _source, target, _classes, { harmful }) => {
          if (!harmful) hit(game, u, target, 10, 'affliction');
          return false;
        }, { outgoing: true });
        if (effect(g, u, 'eternalMangekyou')) u.cooldown[1] = g.turn + 2;
      }),
      self((g, u) => {
        u.madaraArmor = { points: 70, until: Infinity, start: g.turn };
        (u.barriers ??= []).push(u.madaraArmor);
      }, { replace: (_g, u) => u.madaraArmor?.points ? armoredSusanoo : null }),
      block,
    ],
    'uchiha-shisui-(s)': [
      self((g, u) => {
        u.shisuiArmor = { points: 45, until: Infinity, start: g.turn };
        (u.barriers ??= []).push(u.shisuiArmor);
      }, { replace: (_g, u) => u.shisuiArmor?.points ? tsukumo : null }),
      self((g, u) => {
        let triggered = -1;
        trap(g, u, u, 2, (game, source) => {
          if (triggered === game.turn) return false;
          triggered = game.turn;
          hit(game, u, source, 15);
          game.context.afterAction ??= [];
          game.context.afterAction.push(() => guard(game, u));
          return false;
        });
      }),
      enemy((g, u, t) => {
        apply(g, t, 'shisuiKoto', 1, u, true);
        later(g, u, 1, () => hit(g, u, t, 25, 'piercingIgnoresGuard'));
      }),
      block,
    ],
    'utakata-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 10, 'piercing');
        u.bubbleDiscount = false;
        u.bubbles = (u.bubbles ?? 0) + 1;
        setCount(t, u, 'bubble', count(t, u, 'bubble') + 1);
        hit(g, u, t, 5, 'affliction');
        recurring(g, u, () => t.hp && count(t, u, 'bubble') > 0,
          () => hit(g, u, t, (effect(g, t, 'drowningBubble') ? 10 : 5), 'affliction'));
        trap(g, u, t, Infinity, (_g, _source, _target, _classes, { harmful }) => {
          if (!harmful) return false;
          u.bubbleDiscount = true;
          return true;
        }, { outgoing: true });
      }, { cost: (_g, u, costs) => u.bubbleDiscount ? ['random'] : costs }),
      enemies((g, u, targets) => targets.filter(t => count(t, u, 'bubble')).forEach(t => {
        stun(g, t, 'non-mental', 1, true);
        apply(g, t, 'drowningBubble', 2, true, true);
        for (let index = 0; index < count(t, u, 'bubble'); index++) disrupt(g, t, chakraTypes, u);
      })),
      self((g, u) => {
        heal(g, u, 10 * (u.bubbles ?? 0));
        apply(g, u, 'classGuard', 2, ['physical', 'chakra']);
        u.bubbles = 0;
        allEnemies(g, u).forEach(t => setCount(t, u, 'bubble', 0));
      }),
      block,
    ],
    'karatachi-yagura': [
      enemy((g, u, t) => {
        const restored = Math.min(100 - u.hp, 5 + (u.bloodshedHeal ?? 0));
        heal(g, u, restored);
        hit(g, u, t, 20 + 10 * Math.floor(Math.max(0, restored - 5) / 15));
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 10, 'piercing');
        for (let round = 1; round <= 2; round++) later(g, u, round, () => {
          if (!t.hp) return;
          if (t.acted === g.turn - 1) u.bloodshedHeal = (u.bloodshedHeal ?? 0) + 5;
          else t.effects.bloodshedTax = { value: true, until: g.turn + 1 };
        });
      }), { cost: (g, u, costs) => effect(g, u, 'isobuDiscount') ? ['random'] : costs }),
      self((g, u) => {
        u.isobu = true;
        apply(g, u, 'stunImmune', 1);
        when(g, u, 'isobuDiscount', 1, 1);
      }),
      block,
    ],
    'guren-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 1);
        hit(g, u, t, 35);
        mark(g, t, u, 'crystalDragon', 2);
        u.crystalBarrage = true;
      }, { replace: (_g, u) => u.crystalBarrage ? crystalBarrage : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'friendlyGuard', 1, true, true);
        mark(g, t, u, 'crystalPrison', 2);
        when(g, u, 'crystalBreak', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'crystalBreak') ? crystalBreak : null }),
      self((g, u) => trap(g, u, u, 1, (game, source) => {
        hit(game, u, source, 20, 'piercing');
        return true;
      }, { counter: true })),
      block,
    ],
    'deidara-(s)': [
      self((g, u) => {
        apply(g, u, 'clayPhase', 1, 2);
        u.clayPhaseLast = 2;
        u.shields += 5;
        for (const phase of [3, 4]) later(g, u, phase - 2, () => {
          apply(g, u, 'clayPhase', 1, phase);
          u.clayPhaseLast = phase;
          u.shields += 5;
        });
        later(g, u, 3, () => gainChakra(g, u.side));
      }, { allow: (g, u) => !effect(g, u, 'clayPhase') }),
      enemies((g, u, targets) => {
        const phase = clayPhaseOf(g, u);
        const eligible = targets.filter(t => available(g, u, t));
        const stunned = phase === 3 ? eligible[Math.floor(g.random() * eligible.length)] : null;
        targets.forEach(t => {
          if ((phase === 4 && eligible.includes(t)) || t === stunned) apply(g, t, 'harmStun', 1, true, true);
          hit(g, u, t, phase === 2 ? 20 : phase === 3 ? 25 : 15, 'piercing');
        });
      }, { allow: (g, u) => Boolean(effect(g, u, 'clayPhase')) }),
      enemy((g, u, t) => {
        const phase = clayPhaseOf(g, u);
        const duration = 5 - phase;
        if (available(g, u, t)) apply(g, t, 'drainSuppressed', duration, true, true);
        if (phase === 3) apply(g, u, 'nonMentalGuard', 1);
        repeat(g, u, duration, () => hit(g, u, t, phase === 4 ? 30 : 10, phase === 4 ? 'piercing' : 'normal'));
      }, { allow: (g, u) => Boolean(effect(g, u, 'clayPhase')) }),
      block,
    ],
    'true-art-deidara-(s)': [
      self((g, u) => {
        const armor = { points: 15, until: Infinity };
        (u.barriers ??= []).push(armor);
        const attack = () => {
          const targets = allEnemies(g, u);
          if (!targets.length) return;
          const t = targets[Math.floor(g.random() * targets.length)];
          hit(g, u, t, 10);
          mark(g, t, u, 'clayDoll', 2);
        };
        attack();
        recurring(g, u, () => armor.points > 0, attack);
      }, { harmful: true }),
      self((g, u) => {
        barrier(g, u, 20, 3);
        apply(g, u, 'c2Dragon', 3);
        allEnemies(g, u).forEach(t => trap(g, u, t, 3, (game, _source, target, _classes, { harmful }) => {
          if (harmful) hit(game, u, target, 10, 'piercing');
          return false;
        }, { outgoing: true }));
      }, { replace: (g, u) => effect(g, u, 'c2Dragon') ? dragonMissile : null }),
      enemy((g, u, t) => {
        let damage = 3;
        hit(g, u, t, damage, 'affliction');
        displayWhile(g, u, t, () => u.hp > 0 && t.hp > 0);
        recurring(g, u, () => t.hp, () => { damage = Math.min(100, damage * 2); hit(g, u, t, damage, 'affliction'); });
      }),
      self(guard, { replace: (_g, u) => u.history.length >= 5 ? finalArt : null }),
    ],
    'hiruko-sasori-(s)': Object.assign([
      enemy((g, u, t) => {
        const stacks = count(t, u, 'tailVenom');
        hit(g, u, t, 15 + 5 * stacks, 'affliction');
        venomStack(g, u, t);
        if (stacks) allEnemies(g, u).filter(other => other !== t).forEach(other => venomStack(g, u, other));
      }, { cost: (g, u, base) => last(g, u, 0) ? ['random'] : base }),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source) => {
        hit(game, u, source, 10, 'affliction');
        venomStack(game, u, source);
        return true;
      }, { counter: true }), { replace: (g, u) => effect(g, u, 'puppetExposed') ? needleWaves : null }),
      self((g, u) => {
        u.puppetReveal = true;
        if (u.hp <= 50) kits['hiruko-sasori-(s)'].onLowHealth(g, u);
      }, { allow: (_g, u) => !u.puppetReveal, replace: (g, u) => effect(g, u, 'puppetExposed') ? prostheticSenbon : null }),
      block,
    ], { onLowHealth: (g, u) => {
      if (!u.puppetReveal || u.puppetRevealed) return;
      u.puppetRevealed = true;
      barrier(g, u, 20, 3);
      apply(g, u, 'puppetExposed', 3);
    } }),
    'kisame-body-double-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 2, 10, true);
        repeat(g, u, 2, () => hit(g, u, t, 25));
      }, { cost: (g, u, base) => effect(g, u, 'waterShock') ? minusRandom(base) : base }),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          stun(g, t, 'non-mental', 1);
          apply(g, t, 'friendlyGuard', 1, true, true);
        }
        hit(g, u, t, 15, 'affliction');
      }, { cost: (g, u, base) => effect(g, u, 'waterShock') ? ['random'] : base }),
      self((g, u) => {
        apply(g, u, 'waterShock', 4);
        living(g, u.side).forEach(t => apply(g, t, 'chakraShelter', 4));
        allEnemies(g, u).forEach(t => apply(g, t, 'waterShockTax', 4, true, true));
      }),
      block,
    ],
    'itachi-body-double-(s)': [
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
        if (!harmful) return false;
        hit(game, u, target, 10);
        game.chakra[u.side].genjutsu++;
        return true;
      }, { outgoing: true, counter: true })),
      self((g, u) => apply(g, u, 'reversal', 2)),
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'affliction');
        later(g, u, 1, () => allEnemies(g, u).forEach(target => hit(g, u, target, 10, 'affliction')), allEnemies(g, u));
      }),
      block,
    ],
    // Kazekage Puppeteer Sasori (S): Thousand Hands, Chakra Overload, Five Sun Nails, Iron Sand Block (skills 1 to 4),
    // Poison Gas Trap and Iron Sand World Method (the skills they turn into) and Passive: Iron Sand.
    'sasori-of-the-red-sand-(s)': Object.assign([
      // Thousand Hands: 5 Barrier to every enemy each turn for 2 turns (+1 cooldown while they have it), and the
      // skill is Poison Gas Trap for those 2 turns.
      enemies((g, u, targets) => {
        const until = g.turn + 3;
        u.sasoriHandsUntil = until;
        const caught = targets.filter(t => available(g, u, t));
        caught.forEach(t => {
          mark(g, t, u, 'sasoriThousandHands', 2);
          apply(g, t, 'sasoriThousandHands', 2, true, true);
        });
        repeat(g, u, 2, () => caught.forEach(t =>
          giveSasoriBarrier(g, u, t, 'sasoriThousandHands', 5, until, { cooldownTax: true })));
      }, { replace: (g, u) => (u.sasoriHandsUntil ?? -1) >= g.turn ? poisonGasTrap : null }),
      // Chakra Overload: 20 more stacks for 2 turns, and no limit of 30 meanwhile.
      self((g, u) => {
        settleIronSand(g, u);
        u.sasoriOverloadUntil = g.turn + 3;
        u.sasoriOverload = 20;
        apply(g, u, 'sasoriChakraOverload', 2);
      }),
      // Five Sun Nails: piercing equal to Iron Sand stacks plus the target's Barrier from Sasori, +10 when only one
      // of the two counts.
      enemy((g, u, t) => {
        const stacks = ironSandStacks(g, u);
        const barrier = sasoriBarrierOn(g, t, u);
        hit(g, u, t, stacks + barrier + (stacks && barrier ? 0 : 10), 'piercing');
      }),
      // Iron Sand Block: 15 permanent Barrier, then damage equal to the target's Barrier from Sasori plus his stacks;
      // uses up 5 stacks. At 30 stacks or more it is Iron Sand World Method.
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          apply(g, t, 'sasoriIronSandBlock', Infinity, true, true);
          giveSasoriBarrier(g, u, t, 'sasoriIronSandBlock', 15, Infinity);
        }
        hit(g, u, t, sasoriBarrierOn(g, t, u) + ironSandStacks(g, u));
        spendIronSand(g, u, 5);
      }, { replace: (g, u) => ironSandStacks(g, u) >= 30 ? ironSandWorld : null }),
    ], {
      // Passive: Iron Sand. 1 stack at the start of each of his turns; 1 unpierceable damage reduction per stack (30 at
      // most, even past 30 stacks).
      startTurn(g, u) {
        gainIronSand(g, u, 1);
        showIronSand(g, u);
        clearSpentBarrier(g, u);
      },
      damageReduction: (g, u) => Math.min(30, ironSandStacks(g, u)),
      afterCast(g, u) { clearSpentBarrier(g, u); },
    }),
    'true-form-sasori': Object.assign([
      enemy((g, u, t) => {
        spendJetCharge(g, u);
        // Marked first, so a stun that this hit's affliction damage sets off (Poison-Drenched Wire) is longer too.
        if (available(g, u, t)) apply(g, t, 'nextStunLonger', 1, true, true);
        hit(g, u, t, 20, 'affliction');
      }, { replace: (_g, u) => u.sasoriWaterJets ? highPressureWaterJets : null }),
      enemy(poisonWire),
      self((g, u) => {
        u.sasoriJetCharges = jetCharges(u) + 2;
        const lost = (u.sasoriDamageLog ?? []).filter(entry => entry.turn > g.turn - 4)
          .reduce((sum, entry) => sum + entry.damage, 0);
        if (lost) heal(g, u, lost);
      }, { usableWhileStunned: true, allow: (g, u) => !danceActive(g, u) }),
      self((g, u) => {
        const dance = { points: 100, until: g.turn + 7, shown: true };
        (u.barriers ??= []).push(dance);
        u.sasoriDance = dance;
        apply(g, u, 'sasoriDance', 4, true);
        if (u.effects.sasoriDance) {
          // The icon goes when the defense is gone.
          Object.defineProperty(u.effects.sasoriDance, 'until', { enumerable: true, configurable: true,
            get: () => danceActive(g, u) && u.sasoriDance === dance ? dance.until : -1 });
          Object.defineProperty(u.effects.sasoriDance, 'lines', { enumerable: true, configurable: true,
            get: () => [`${dance.points} destructible defense left.`] });
        }
        puppetDanceStrike(g, u, dance);
        recurring(g, u, () => u.sasoriDance === dance && danceActive(g, u), () => puppetDanceStrike(g, u, dance));
      }, { harmful: true }),
    ], {
      startTurn(g, u) { showJetCharges(g, u); },
      // Core Shift heals the health Sasori lost over the previous 2 turns.
      onDamageTaken(g, u, damage) {
        u.sasoriDamageLog = (u.sasoriDamageLog ?? []).filter(entry => entry.turn > g.turn - 4);
        u.sasoriDamageLog.push({ turn: g.turn, damage });
      },
    }),
    // Hidan (S) (December 17 rework). His first box cycles: Blood Symbol, then Blood Curse Ritual, then (while the
    // ritual lasts) Jashin's Sacrifice, then Blood Symbol again. Most of his skills please Jashin; every 2 pleasings
    // (in one turn, or on his own turns in a row) give an immortality stack (Passive: Gift of Immortality), used up in
    // combat.js's defeat. The ritual's sharing of damage, healing, stuns and other effects is in combat.js too.
    'hidan-(s)': (() => {
      const silenced = g => Boolean(g.context?.noEffects);
      const cursed = (g, u) => {
        const link = u.bloodCurse;
        return link?.owner && link.until >= g.turn && u.hp > 0 && link.partner.hp > 0 ? link.partner : null;
      };
      const showGift = u => {
        if (u.effects.jashinGift) return;
        const entry = { value: true,
          origin: { side: u.side, slot: u.slot, index: 6, name: 'Passive: Gift of Immortality', harmful: false } };
        Object.defineProperty(entry, 'until', { enumerable: true, configurable: true,
          get: () => (u.immortality > 0 ? Infinity : -1) });
        Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true,
          get: () => [`${u.immortality} immortality stack${u.immortality === 1 ? '' : 's'}.`] });
        u.effects.jashinGift = entry;
      };
      // Jashin is pleased `times` times. The count carries over only from Hidan's own previous turn.
      const please = (g, u, times = 1) => {
        if (u.jashinTurn !== g.turn) {
          if (u.jashinTurn !== g.turn - 2) u.jashinCount = 0;
          u.jashinTurn = g.turn;
        }
        u.jashinCount = (u.jashinCount ?? 0) + times;
        while (u.jashinCount >= 2) {
          u.jashinCount -= 2;
          u.immortality = (u.immortality ?? 0) + 1;
          g.log.push(`Jashin is pleased: ${u.fighter.name} gained an immortality stack.`);
        }
        showGift(u);
      };
      // Prayer removes these enemy effects even when they carry no record of who put them there.
      const enemyEffectKeys = ['stun', 'weakness', 'exposed', 'ignoreHelpful', 'friendlyGuard', 'harmStun', 'supportStun',
        'nonMentalHarmStun', 'stunSkillBlock', 'halfPower', 'harmTax', 'skillTax', 'genjutsuTax', 'forcedTarget', 'blind',
        'delayCast', 'classWeakness', 'classTax', 'supportTax', 'stunShortened', 'granite', 'daruiSoulNullification',
        'gyukiSilence', 'rangedExposure', 'poisonFragile'];
      const bloodSymbol = self((g, u) => {
        if (silenced(g)) return;
        gainChakra(g, u.side);
        heal(g, u, 15);
        u.hidanSymbol = true;
        please(g, u);
      });
      const ritual = enemy((g, u, t) => {
        if (silenced(g)) return;
        const until = g.turn + 3 * 2 - 1;
        u.bloodCurse = { partner: t, until, owner: true };
        t.bloodCurse = { partner: u, until };
        u.hidanSymbol = false;
        for (const [unit, harmful] of [[u, false], [t, true]]) {
          const link = unit.bloodCurse;
          const entry = { value: true,
            origin: { side: u.side, slot: u.slot, index: 4, name: 'Blood Curse Ritual', harmful } };
          Object.defineProperty(entry, 'until', { enumerable: true, configurable: true,
            get: () => (unit.bloodCurse === link && u.hp > 0 && t.hp > 0 ? until : -1) });
          unit.effects.bloodCurse = entry;
        }
        g.log.push(`${u.fighter.name} linked himself to ${t.fighter.name}.`);
        please(g, u);
      }, { catalogIndex: 4, cooldownSlot: 4, cannotReflect: true,
        validTarget: (g, u, t) => marked(g, t, u, 'hidanBleed') });
      const sacrifice = self((g, u) => {
        const partner = cursed(g, u);
        hit(g, u, u, 45, 'piercing');
        if (silenced(g)) return;
        please(g, u, 2);
        if (partner && !partner.hp) {
          please(g, u, 2);
          gainChakra(g, u.side);
        }
      }, { catalogIndex: 5, cooldownSlot: 5 });
      return [
        // Blood Symbol, then Blood Curse Ritual, then Jashin's Sacrifice while the ritual lasts.
        { ...bloodSymbol, replace: (g, u) => (cursed(g, u) ? sacrifice : u.hidanSymbol ? ritual : null) },
        // Bloodletting: the bleed is 10 affliction damage now and on the next turn.
        enemy((g, u, t) => {
          const canApply = available(g, u, t);
          hit(g, u, t, 10, 'piercing');
          if (canApply) mark(g, t, u, 'hidanBleed', 2);
          const bleed = () => hit(g, u, t, 10, 'affliction');
          bleed();
          tick(g, u, 2, bleed);
        }),
        // Self-Mutilate: during Blood Curse Ritual the stun is also received by the cursed enemy.
        self((g, u) => {
          hit(g, u, u, 30, 'piercing');
          if (silenced(g) || !u.hp) return;
          stun(g, u, 'non-mental', 1, true);
          please(g, u);
        }),
        // Prayer: what it removes from Hidan is also removed from the cursed enemy.
        self((g, u) => {
          if (silenced(g)) return;
          const partner = cursed(g, u);
          const removed = [];
          for (const [key, entry] of Object.entries(u.effects)) {
            const fromEnemy = entry?.origin ? entry.origin.side !== u.side && entry.origin.harmful : enemyEffectKeys.includes(key);
            if (fromEnemy || (key === 'stun' && entry)) {
              removed.push(key);
              delete u.effects[key];
            }
          }
          u.traps = u.traps.filter(entry => entry.owner.side === u.side);
          for (const [source] of u.marks) if (source.side !== u.side) u.marks.delete(source);
          if (partner) for (const key of removed) delete partner.effects[key];
          heal(g, u, 15);
          please(g, u);
        }, { usableWhileStunned: true }),
      ];
    })(),
    'monster-form-kakuzu-(s)': Object.assign([
      enemies((g, u, targets) => {
        if (g.context?.noEffects) return;
        barrier(g, u, 20, 1);
        for (const target of targets) {
          if (available(g, u, target)) apply(g, target, 'monsterTaunt', 1, u, true);
        }
      }),
      enemy((g, u, target) => {
        const damage = g.context.monsterThreadsDamage ?? monsterThreadsDamage(u);
        const dealt = hit(g, u, target, damage);
        if (dealt && !target.hp && target.side !== u.side && !g.context.noEffects) heal(g, u, damage);
      }, { monsterThreads: true }),
      enemy((g, u, target) => {
        hit(g, u, target, 20, 'piercing');
        apply(g, u, 'monsterMasks', 3, { retaliation: 0, ownCast: 0 });
      }, { monsterMasks: true }),
      block,
    ], {
      afterReceivingHarmfulSkill(g, u, attacker) {
        monsterMaskStrike(g, u, attacker, 'retaliation');
      },
      afterCast(g, u) {
        if (g.context.move?.monsterThreads) {
          g.context.monsterThreadsDamage = monsterThreadsDamage(u);
          u.monsterThreadsUses = (u.monsterThreadsUses ?? 0) + 1;
        }
        if (!u.hp || !effect(g, u, 'monsterMasks') || g.context.move?.monsterMasks) return;
        const targets = living(g, 1 - u.side);
        if (targets.length) monsterMaskStrike(g, u, targets[Math.floor(g.random() * targets.length)], 'ownCast');
      },
    }),
    'kakuzu-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra', 'mental'], 1);
        hit(g, u, t, 30);
        when(g, u, 'zukokku', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'zukokku') ? zukokku : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'skillTax', 1, 1, true);
        hit(g, u, t, 35);
        when(g, u, 'infernoGust', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'infernoGust') ? infernoGust : null }),
      enemy((g, u, t) => { if (!effect(g, t, 'survival')) { defeat(g, t); heal(g, u, 35); } },
        { validTarget: (_g, _u, t) => t.hp <= 35 }),
      block,
    ],
    'hoshigaki-kisame-(s)': Object.assign([
      self((g, u) => {
        u.hungrySharks = true;
        apply(g, u, 'hardGuard', Infinity, 5);
      }, { replace: (_g, u) => u.hungrySharks ? samehadaRavage : null }),
      enemy((g, u, t) => {
        if (marked(g, t, u, 'sharkBomb')) {
          hit(g, u, t, 20, 'piercing');
          if (available(g, u, t)) disrupt(g, t, ['taijutsu', 'genjutsu'], u);
          return;
        }
        if (!available(g, u, t)) return;
        mark(g, t, u, 'sharkBomb', 2);
        trap(g, u, t, 2, (game, _source, target, _classes, { harmful }) => {
          if (!harmful || !u.hp || !marked(game, target, u, 'sharkBomb')) return false;
          hit(game, u, target, 20);
          disrupt(game, target, ['taijutsu', 'genjutsu'], u);
          return false;
        }, { outgoing: true });
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => {
          hit(g, u, t, 20, 'piercing');
          if (available(g, u, t)) disrupt(g, t, ['bloodline', 'ninjutsu', 'genjutsu'], u);
        });
        apply(g, u, 'nonPhysicalGuard', 1);
      }),
      self((g, u) => {
        guard(g, u);
        if ((u.sharkDrainTurn ?? -Infinity) >= g.turn - 2) heal(g, u, 15);
      }),
    ], {
      // 1000 Hungry Sharks: 10 piercing to an enemy who uses a new harmful skill on Kisame or loses a chakra.
      onTargeted(game, kisame, attacker) {
        if (kisame.hungrySharks && attacker.hp) hit(game, kisame, attacker, 10, 'piercing');
      },
      onChakraLoss(game, kisame, victim, source) {
        if (source === kisame) kisame.sharkDrainTurn = game.turn;
        if (kisame.hungrySharks && victim.hp) hit(game, kisame, victim, 10, 'piercing');
      },
    }),
    'samehada-fusion-kisame-(s)': Object.assign([
      enemy((g, u, t) => {
        const fused = marked(g, t, u, 'samehadaFusion');
        hit(g, u, t, 20, 'piercing');
        if (fused) {
          heal(g, u, 5);
          when(g, u, 'predatoryDiscount', 1, 1);
        }
        mark(g, t, u, 'samehadaFusion', 2);
      }, { cost: (g, u, base) => window(g, u, 'predatoryDiscount') ? ['random'] : base }),
      enemy((g, u, t) => {
        const fused = marked(g, t, u, 'samehadaFusion');
        heal(g, u, hit(g, u, t, 30, 'affliction'));
        if (!t.hp || effect(g, t, 'immunity')) return;
        stealHelpful(g, u, t, fused);
        apply(g, t, 'drainSkillBlock', fused ? 2 : 1, true, true);
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        const fused = marked(g, t, u, 'samehadaFusion');
        hit(g, u, t, 5, 'affliction');
        if (!t.hp) return;
        apply(g, t, 'delayCast', fused ? 2 : 1, 1, true);
        if (fused) mark(g, t, u, 'samehadaFusion', 2);
      }), { replace: (_g, u) => u.predatorHuntingReady ? predatorHunting : null }),
      move('any', (g, u, t) => {
        if (t.side === u.side) {
          clearHarmful(g, t);
          if (t !== u) clearHarmful(g, u);
        } else {
          const moved = clearHarmful(g, u);
          if (available(g, u, t)) for (const [key, value] of moved) apply(g, t, key, 1, value, true);
        }
        apply(g, u, 'whirlwindGuard', 1);
      }),
    ], {
      // Super Explosive Water Shockwave and Predator Hunting share a slot but keep their own cooldowns.
      afterCast(game, kisame) {
        const { index, move } = game.context;
        if (index !== 2) return;
        if (move === predatorHunting) {
          kisame.predatorHuntingReady = false;
          kisame.predatorCooldown = kisame.cooldown[2];
          kisame.cooldown[2] = kisame.shockwaveCooldown ?? 0;
        } else {
          kisame.predatorHuntingReady = true;
          kisame.shockwaveCooldown = kisame.cooldown[2];
          kisame.cooldown[2] = kisame.predatorCooldown ?? 0;
        }
      },
      // Passive: Samehada Fusion.
      chakraShelter: true,
      onTargeted(game, kisame, attacker) {
        if (!attacker.hp) return;
        asPassive(game, kisame, 4, () => {
          if (marked(game, attacker, kisame, 'samehadaFusion')) samehadaSteal(game, kisame, attacker);
          mark(game, attacker, kisame, 'samehadaFusion', 2);
        });
      },
      onHarmfulCast(game, kisame, targets) {
        for (const t of targets) if (t.hp && marked(game, t, kisame, 'samehadaFusion')) samehadaSteal(game, kisame, t);
      },
    }),
    'uchiha-itachi-(s)': [
      self((g, u) => {
        for (const ally of living(g, u.side)) trap(g, u, ally, 1, (game, source) => {
          const damage = () => hit(game, u, source, marked(game, source, u, 'fieldOverexertion') ? 10 : 5, 'affliction');
          damage();
          recurring(game, u, () => source.hp, damage);
          return false;
        });
        when(g, u, 'burnOverexertion', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'burnOverexertion') ? burnOverexertion : null }),
      enemy((g, u, t) => {
        trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
          if (!harmful) return false;
          target.effects.skillTax = { value: 1, until: Infinity };
          trap(game, u, target, Infinity, () => { delete target.effects.skillTax; }, { outgoing: true });
          return true;
        }, { outgoing: true, counter: true });
        when(g, u, 'healOverexertion', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'healOverexertion') ? healOverexertion : null }),
      enemy((g, u, t) => {
        trap(g, u, t, 1, game => {
          if (!game.context || !['any', 'enemy', 'ally'].includes(game.context.move?.target)) return false;
          const others = living(game, t.side).filter(other => other !== t);
          if (!others.length) return false;
          game.context.redirectTarget = others[Math.floor(game.random() * others.length)];
          return true;
        }, { outgoing: true });
        when(g, u, 'cleanseOverexertion', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'cleanseOverexertion') ? cleanseOverexertion : null }),
      block,
    ],
    'susanoo-itachi-(s)': [
      self((g, u) => {
        hit(g, u, u, 20, 'affliction');
        u.itachiSusanoo = true;
        u.shields += 5;
        recurring(g, u, () => u.itachiSusanoo, () => { u.shields += 5; });
      }, { allow: (_g, u) => !u.itachiSusanoo }),
      enemy((g, u, t) => {
        disrupt(g, t, ['genjutsu', 'bloodline'], u);
        hit(g, u, t, 25, 'piercing');
      }, { allow: (_g, u) => Boolean(u.itachiSusanoo) }),
      self((g, u) => {
        apply(g, u, 'immunity', 1);
        trap(g, u, u, 1, (game, source) => {
          source.effects.skillTax = { from: game.turn + 2, until: game.turn + 2, value: 1 };
          return false;
        });
      }, { allow: (_g, u) => Boolean(u.itachiSusanoo) }),
      block,
    ],
    'yahiko-(s)': [
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 25));
        living(g, u.side).forEach(t => { heal(g, t, 5); apply(g, t, 'afflictionGuard', 1); });
      }),
      move('ally', (g, u, t) => apply(g, t, 'waterPillar', Infinity, u), {
        validTarget: (g, u, t) => u !== t && !effect(g, t, 'waterPillar')?.hp,
      }),
      move('ally', (g, u, t) => {
        defeat(g, u);
        apply(g, t, 'power', 2, 15);
        apply(g, t, 'stunImmune', 2);
        gainChakra(g, t.side);
        later(g, t, 1, () => gainChakra(g, t.side));
      }, { allow: (_g, u) => u.hp <= 25, validTarget: (_g, u, t) => u !== t }),
      self((g, u) => {
        living(g, u.side).filter(t => t !== u).forEach(t => apply(g, t, 'reflectTo', 1, u));
        apply(g, u, 'hardGuard', 1, 15);
        apply(g, u, 'afflictionGuard', 1);
      }),
    ],
    'nagato-(s)': [
      enemies((g, u, targets) => {
        targets.forEach(t => { hit(g, u, t, 15); mark(g, t, u, 'statue', 2); });
        u.shields += 10;
      }),
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, marked(g, t, u, 'statue') ? 30 : 20);
        if (targetable && t.hp <= 30) stun(g, t, ['physical', 'mental'], 1);
      }),
      self((g, u) => {
        for (const t of g.teams[u.side].filter(t => t !== u)) {
          if (t.hp) heal(g, t, 40);
          else {
            t.hp = 30;
            guard(g, t);
            u.hp = Math.max(1, Math.ceil(u.hp / 2));
          }
        }
      }),
      block,
    ],
    'konan-(s)': [
      enemy((g, u, t) => {
        const damage = hit(g, u, t, effect(g, t, 'stun') ? 35 : 25, 'piercing');
        if (damage && t.hp <= 5 && t.hp && !effect(g, t, 'survival')) defeat(g, t);
      }),
      enemy((g, u, t) => repeat(g, u, 2, () => {
        if (available(g, u, t)) {
          apply(g, t, 'harmStun', 1, true, true);
          apply(g, t, 'friendlyGuard', 1, true, true);
        }
        hit(g, u, t, 15);
      })),
      enemy((g, u, t) => {
        hit(g, u, t, 25);
        const others = allEnemies(g, u).filter(other => other !== t);
        if (others.length) hit(g, u, others[Math.floor(g.random() * others.length)], 25);
        guard(g, u);
      }),
      block,
    ],
    'animal-path-pein-(s)': [
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 20);
        if (t.hp) trap(g, u, t, 2, (game, _source, target) => { hit(game, u, target, 15, 'piercing'); return false; },
          { outgoing: true });
      }), { cost: (g, u, base) => last(g, u, 1) ? ['ninjutsu', 'random'] : base }),
      enemy((g, u, t) => repeat(g, u, 2, () => {
        hit(g, u, t, 20);
        const others = allEnemies(g, u).filter(other => other !== t);
        if (others.length) hit(g, u, others[Math.floor(g.random() * others.length)], 20);
      })),
      move('ally', (g, _u, t) => { apply(g, t, 'stunImmune', 4); apply(g, t, 'halfGuard', 4); }),
      move('ally', (g, _u, t) => guard(g, t)),
    ],
    'female-animal-path-pein-(s)': [
      self((g, u) => {
        u.animalLocks ??= new Map();
        for (const key of u.selectedAnimals ?? []) {
          u.animalLocks.set(key, g.turn + 8);
          u.shields += 5;
          const index = { buffalo: 1, centipede: 2, crab: 3, rhino: 4 }[key];
          credited(g, { source: u, index, name: u.fighter.skills[index]?.name }, () => {
            if (key === 'buffalo') {
              u.preferRhino = true;
              const summoned = g.turn;
              repeat(g, u, 3, () => allEnemies(g, u).forEach(t =>
                hit(g, u, t, g.turn > summoned && t.acted !== g.turn - 1 ? 20 : 10)));
            } else if (key === 'rhino') {
              u.preferRhino = false;
              for (const t of allEnemies(g, u)) displayWhile(g, u, t, () => u.hp > 0, g.turn + 4);
              repeat(g, u, 3, () => {
                const targets = allEnemies(g, u);
                const target = targets[Math.floor(g.random() * targets.length)];
                if (!target) return;
                stun(g, target, 'non-mental', 1);
                hit(g, u, target, 20);
              });
            } else if (key === 'centipede') {
              living(g, u.side).forEach(t => (t.barriers ??= []).push({
                points: 15, until: g.turn + 5, origin: skillOrigin(g, u),
                onBreak: source => hit(g, u, source, 5, 'affliction'),
              }));
            } else if (key === 'crab') living(g, u.side).forEach(t => guard(g, t));
          });
        }
        u.selectedAnimals?.clear();
      }, { harmful: true, allow: (_g, u) => Boolean(u.selectedAnimals?.size),
        cost: (_g, u, base) => [...base, ...Array(u.selectedAnimals?.size ?? 0).fill('random')] }),
      selectAnimal('buffalo', { replace: (_g, u) => u.preferRhino ? selectRhino : null }),
      selectAnimal('centipede'),
      selectAnimal('crab'),
    ],
    'asura-path-pein-(s)': [
      enemy((g, u, t) => {
        apply(g, t, 'exposed', 1, true, true);
        hit(g, u, t, 20);
        trap(g, u, u, 1, (game, source) => { hit(game, u, source, 10); return false; });
        u.crownReady = true;
      }, { replace: (_g, u) => u.crownReady ? crownShockwave : null }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 20, 'piercing');
        if (t.hp) trap(g, u, t, 1, (game, _source, target, classes, { harmful }) => {
          if (harmful && (classes.includes('physical') || classes.includes('chakra'))) hit(game, u, target, 10, 'piercing');
          return false;
        }, { outgoing: true });
      })),
      enemy((g, u, t) => later(g, u, 3, () => hit(g, u, t, 25, 'piercing'))),
      block,
    ],
    'human-path-pein-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'harmStun', 1, true, true);
        hit(g, u, t, 20, 'piercing');
        mark(g, t, u, 'mindInvasion', 2);
        when(g, u, 'soulSteal', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'soulSteal') ? soulSteal : null }),
      enemy((g, u, t) => {
        heal(g, u, hit(g, u, t, 10, 'affliction'));
        mark(g, t, u, 'brainPlunder', 2);
        when(g, u, 'brainPlunderSoulSteal', 1, 1);
        apply(g, t, 'exposed', 1, true, true);
        trap(g, u, t, 3, (game, _source, target, _classes, { skill }) => {
          if (/invisible/i.test(skill.description)) game.log.push(`${target.fighter.name}'s ${skill.name} was revealed.`);
          return false;
        }, { outgoing: true });
        later(g, u, 1, () => trap(g, u, u, 1, (game, _source, _target, _classes, { harmful }) => {
          if (harmful) apply(game, t, 'supportStun', 1, true, true);
          return harmful;
        }, { outgoing: true }));
      }, { replace: (g, u) => effect(g, u, 'brainPlunderSoulSteal') ? brainPlunderSoulSteal : null }),
      enemy((g, u, t) => hit(g, u, t, 25, 'piercingIgnoresGuard')),
      block,
    ],
    'preta-path-pein-(s)': Object.assign([
      enemy((g, u, t) => {
        const blast = g.context?.pretaBlast ?? {
          bonus: u.pretaBlastBonus ?? 0,
          teamDrain: window(g, u, 'pretaTeamDrain'),
          stealHealth: window(g, u, 'pretaStealHealth'),
        };
        const enemyTeam = living(g, 1 - u.side);
        if (blast.teamDrain && enemyTeam.length) {
          disrupt(g, t.side === u.side ? enemyTeam[0] : t, chakraTypes, u);
        }
        const amount = 5 + blast.bonus;
        if (blast.stealHealth) heal(g, u, hit(g, u, t, amount, 'affliction'));
        else hit(g, u, t, amount, 'piercing');
      }),
      enemy((g, u, t) => {
        apply(g, t, 'pretaNinjutsuTax', 2, true, true);
        when(g, u, 'pretaTeamDrain', 1, 1);
      }),
      enemy((g, u, t) => {
        apply(g, t, 'pretaBloodlineTax', 2, true, true);
        when(g, u, 'pretaStealHealth', 1, 1);
      }),
      move('ally', (g, u, t) => {
        hidden(g, t, 'pretaEnergyReversal', 1, ({ harmful, source }) => {
          if (harmful && source.side !== t.side && u.hp) u.pretaBlastBonus = (u.pretaBlastBonus ?? 0) + 10;
        });
      }),
    ], { afterCast: (g, u) => {
      if (g.context.index === 0) {
        g.context.pretaBlast = {
          bonus: u.pretaBlastBonus ?? 0,
          teamDrain: window(g, u, 'pretaTeamDrain'),
          stealHealth: window(g, u, 'pretaStealHealth'),
        };
        u.pretaBlastBonus = 0;
      } else if (g.context.index === 1 || g.context.index === 2) {
        u.pretaBlastBonus = (u.pretaBlastBonus ?? 0) + 10;
      }
    } }),
    'naraka-path-pein-(s)': [
      enemies((g, u, targets) => targets.forEach(t => {
        mark(g, t, u, 'outerPath', 3);
        afflictionOverTime(g, u, t, 3, 10);
      })),
      enemy((g, u, t) => {
        heal(g, u, hit(g, u, t, 35, 'affliction'));
        apply(g, t, 'healBlock', 1, true, true);
      }, { validTarget: (g, u, t) => marked(g, t, u, 'outerPath') }),
      move('ally', (g, u, t) => {
        const amount = 25 + 15 * (u.narakaRevives ?? 0);
        if (t.hp) heal(g, t, amount);
        else {
          t.hp = Math.min(100, amount);
          u.narakaRevives = (u.narakaRevives ?? 0) + 1;
        }
        cleanseAffliction(g, t);
      }, { allowDefeated: true, cost: (_g, u, base) => [...base, ...Array(u.narakaRevives ?? 0).fill('genjutsu')] }),
      block,
    ],
    'deva-path-pein-(s)': [
      enemy((g, u, t) => trap(g, u, t, Infinity, (game, _source, target) => {
        hit(game, u, target, 15, 'piercing');
        disrupt(game, target, ['bloodline', 'ninjutsu'], u);
      }, { outgoing: true })),
      enemies((g, u, targets) => {
        targets.forEach(t => apply(g, t, 'nonMentalTax', 1, true, true));
        changedDamage(g, u, 1, 15);
        when(g, u, 'chibakuTensei', 1, 2);
      }, { replace: (g, u) => effect(g, u, 'chibakuTensei') ? chibakuTensei : null }),
      enemy((g, u, t) => {
        trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
          if (!harmful) return false;
          hit(game, u, target, 20);
          apply(game, target, 'weakness', 1, 10, true);
          return true;
        }, { outgoing: true, counter: true });
        when(g, u, 'shinraTensei', 1, 2);
      }, { replace: (g, u) => effect(g, u, 'shinraTensei') ? shinraTensei : null }),
      block,
    ],
    'zetsu-(s)': [
      move('ally', (g, u, t) => {
        const spores = { points: 10, until: Infinity, onBreak: () => {
          delete t.effects.immunity;
          gainChakra(g, t.side);
        } };
        (t.barriers ??= []).push(spores);
        apply(g, t, 'immunity', Infinity);
      }),
      enemy((g, u, t) => { stun(g, t, ['physical', 'chakra'], 1, true); hit(g, u, t, 30, 'piercingIgnoresGuard'); }),
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        apply(g, t, 'weakness', Infinity, 10, true);
        trap(g, u, t, Infinity, (game, _source, target, _classes, { harmful, skill }) => {
          if (!harmful || !game.context?.move) return false;
          delete target.effects.weakness;
          u.effects.parasiteCopy = { from: game.turn + 1, until: game.turn + 1, value: {
            ...game.context.move, copiedSkill: skill, allow: undefined, validTarget: undefined, overrideCooldown: true,
          } };
          return true;
        }, { outgoing: true });
      }, { replace: (g, u) => effect(g, u, 'parasiteCopy') ?? null }),
      block,
    ],
    'white-zetsu-(s)': Object.assign([
      null,
      enemy((g, u, t) => hit(g, u, t, u.whiteClones >= 9 ? 65 : u.whiteClones >= 6 ? 45 : 25, 'piercing'),
        { allow: (_g, u) => u.whiteClones >= 3, cost: (_g, u, base) =>
          [...base, ...Array(Math.floor(u.whiteClones / 3)).fill('random')] }),
      self((g, u) => {
        repeat(g, u, 4, () => {
          const enemies = allEnemies(g, u);
          const allies = living(g, u.side);
          if (enemies.length) hit(g, u, enemies[Math.floor(g.random() * enemies.length)], 10);
          if (allies.length) changedDamage(g, allies[Math.floor(g.random() * allies.length)], 1, 10);
        });
        apply(g, u, 'massReproduction', 4);
      }, { harmful: true, replace: (g, u) => effect(g, u, 'massReproduction') ? parasiticGrab : null }),
      enemies((g, u, targets) => targets.forEach(t => {
        apply(g, t, 'friendlyGuard', 2, true, true);
        mark(g, t, u, 'assimilation', 2);
      })),
    ], { initialize: u => { u.whiteClones = 3; } }),
    'masked-man': [
      enemy((g, u, t) => {
        apply(g, u, 'isolatedWith', 3, t);
        apply(g, t, 'isolatedWith', 3, u);
        mark(g, t, u, 'strangeJutsu', 3);
        repeat(g, u, 3, () => hit(g, u, t, 15, 'ignoresGuard'));
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 10, true);
        hit(g, u, t, marked(g, t, u, 'strangeJutsu') ? 30 : 20);
      }),
      self((_g, u) => {
        u.maskedKyuubi = { points: 40, until: Infinity };
        (u.barriers ??= []).push(u.maskedKyuubi);
      }, { allow: (_g, u) => u.hp <= 50, replace: (_g, u) => u.maskedKyuubi?.points ? bijuudama : null }),
      block,
    ],
    'chiriku-(s)': Object.assign([
      enemy((g, u, target) => ragingFist(g, u, [target]), {
        replace: (g, u) => effect(g, u, 'chirikuMurder') ? wideRagingFist : null,
      }),
      move('ally', peacefulPalm, {
        replace: (g, u) => {
          if (effect(g, u, 'chirikuMurder')) return widePeacefulPalm;
          return effect(g, u, 'chirikuTranquility') ? offensivePeacefulPalm : null;
        },
      }),
      self((g, u) => {
        apply(g, u, 'chirikuMurder', 4);
        chirikuStance(g, u, false);
      }),
      block,
    ], {
      beforeTurn(g, u) {
        if (effect(g, u, 'chirikuTranquility')) heal(g, u, 5);
      },
    }),
    'bird-mask-anbu-captain': [
      enemy((g, u, target) => {
        hit(g, u, target, 20, 'piercing');
        if (available(g, u, target)) apply(g, target, 'windShear', 1, true, true);
      }),
      windGuillotine,
      self(anbuSeal),
      block,
    ],
    'boar-masked-anbu-captain': [
      stickyEarthDrop,
      droppingLid,
      self(anbuSeal),
      self((g, u) => {
        if (g.context?.noEffects) return;
        guard(g, u);
        when(g, u, 'boarPortal', 1, 1);
      }),
    ],
    'zo': [
      sixteenPillarBind,
      enemy((g, u, target) => {
        if (g.context?.noEffects || !available(g, u, target)) return;
        apply(g, target, 'brickOven', Infinity, (effect(g, target, 'brickOven') ?? 0) + 35, true);
        const pending = pendingAnbuTechnique(g, u);
        if (pending?.target === target) activateAnbuTechnique(g, u, pending);
      }),
      friedPottery,
      self(anbuSeal),
    ],
    'ten-tailed-obito-(s)': Object.assign([
      tenTailsRod,
      tenTailsFormation,
      self((g, u) => {
        if (g.context?.noEffects) return;
        const baseRandom = u.fighter.skills[0].images.filter(ref =>
          ref.kind === 'page-energy' && chakraIcons[ref.asset] === 'random').length;
        const rodCost = baseRandom + (u.tenTailsRodUses ?? 0);
        u.tenTailsRodDiscount = Math.min(rodCost, (u.tenTailsRodDiscount ?? 0) + 3);
        barrier(g, u, 15, Infinity);
      }),
      tenTailsShield,
    ], {
      afterCast(g, u) {
        if (g.context.move?.tenTailsRod) {
          u.tenTailsRodUses = (u.tenTailsRodUses ?? 0) + 1;
        }
        if (g.context.move?.tenTailsShield) {
          u.tenTailsShieldUses = last(g, u, 3) ? (u.tenTailsShieldUses ?? 0) + 1 : 1;
        }
      },
      startTurn(g, u) {
        if (g.turn !== 14 + u.side) return;
        strikeAs(g, u, 'Divine Flower', 5, 'passive instant', () => heal(g, u, u.hpCap ?? 100));
        for (let i = 0; i < 5; i++) gainChakra(g, u.side);
      },
    }),
    'goofy-tobi-(s)': [
      enemy((g, u, t) => {
        const transfer = takeGoofyHarmfulEffect(g, u);
        hit(g, u, t, 25);
        if (transfer && hasGoofyMine(g, u, t) && available(g, u, t) && !g.context?.noEffects && !g.context?.convert) {
          transfer(t);
        }
      }),
      enemy((g, u, t) => hidden(g, u, 'goofyBodySlip', 1, t), { harmful: false }),
      enemy((g, u, t) => {
        const type = g.context?.randomPayment?.[0];
        if (!type || !available(g, u, t)) return;
        disrupt(g, t, [type], u, hasGoofyMine(g, u, t));
        apply(g, t, 'goofyLizardTax', 1, type, true);
      }),
      self(goofyHiding, { replace: (g, u) => window(g, u, 'goofyWack') ? goofyWack : null }),
    ],
    'tobi-(s)': [
      move('any', (g, u, t) => {
        if (u.side === t.side) {
          if (effect(g, u, 'tobiSharingan')) cleanseHarmful(g, t);
          guard(g, t);
        } else {
          const damage = 20 + (damageFlags(g, u, t).blocked ? 10 : 0) + (effect(g, u, 'tobiSharingan') ? 15 : 0);
          hit(g, u, t, damage, 'piercingIgnoresGuard');
          apply(g, u, 'kamuiEnemy', 2, t);
        }
      }),
      enemy((g, u, t) => {
        const improved = effect(g, u, 'tobiSharingan');
        hit(g, u, t, improved ? 15 : 10, 'piercing');
        apply(g, t, 'friendlyGuard', 1, true, true);
        trap(g, u, t, improved ? 2 : 1, (game, _source, _target, _classes, { harmful }) => {
          if (!harmful) return false;
          game.context.noEffects = true;
          return true;
        }, { outgoing: true });
      }),
      self((g, u) => {
        u.tobiStoredHealth = u.hp;
        apply(g, u, 'hardGuard', 4, 10);
        apply(g, u, 'tobiSharingan', 4);
      }, { replace: (g, u) => effect(g, u, 'tobiSharingan') ? hiddenIzanagi : null }),
      block,
    ],
    'konan-of-the-rain-(s)': [
      enemy((g, u, t) => { hit(g, u, t, 35, 'piercing'); when(g, u, 'discount', 1, 1); }),
      enemies((g, u, targets) => {
        apply(g, u, 'paperOcean', 3);
        targets.forEach(t => mark(g, t, u, 'paperOcean', 3));
      }, { replace: (g, u) => effect(g, u, 'paperOcean') ? detonatePaper : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 3);
        repeat(g, u, 3, () => hit(g, u, t, 15));
      }),
      block,
    ],
    'shinobi-alliance-naruto-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 30);
        const others = allEnemies(g, u).filter(other => other !== t);
        if (others.length) hit(g, u, others[Math.floor(g.random() * others.length)], 20);
        when(g, u, 'planetary', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'planetary') ? planetary : null }),
      enemies((g, u, targets) => {
        u.rasenkyugan = u.rasenkyugan ?? 0;
        targets.forEach(t => hit(g, u, t, 15 + 5 * u.rasenkyugan, 'piercing'));
        u.rasenkyugan++;
        when(g, u, 'miniBijuudama', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'miniBijuudama') ? miniBijuudama : null }),
      self((g, u) => {
        trap(g, u, u, 1, (game, source) => { mark(game, source, u, 'mayhem', Infinity); return true; }, { counter: true });
        when(g, u, 'miniShuriken', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'miniShuriken') ? miniShuriken : null }),
      block,
    ],
    'shinobi-alliance-sakura-(s)': [
      enemy((g, u, target) => allEnemies(g, u).forEach(t =>
        hit(g, u, t, t === target ? (u.hundredSeals ? 35 : 20) : (u.hundredSeals ? 15 : 10)))),
      move('ally', superiorHealing, { replace: (_g, u) => u.hundredSeals ? move('ally', superiorHealing,
        { overrideCooldown: true, cost: () => ['random'] }) : null }),
      self((g, u) => {
        u.hundredSeals = 3;
        displayWhile(g, u, u, () => u.hundredSeals > 0);
      },
        { preserveSeals: true, replace: (_g, u) => u.hundredSeals ? hundredHeal : null }),
      block,
    ],
    'shinobi-alliance-sai-(s)': [
      enemy((g, u, t) => {
        const seal = { active: true };
        if (available(g, u, t)) apply(g, t, 'harmStun', Infinity, true, true);
        hit(g, u, t, 25);
        recurring(g, u, () => t.hp && seal.active, () => hit(g, u, t, 25));
        trap(g, u, t, Infinity, game => {
          seal.active = false;
          delete t.effects.harmStun;
          game.chakra[u.side].genjutsu++;
        }, { outgoing: true });
      }, { cost: (g, u, base) => effect(g, u, 'tigerDiscount') ? ['random'] : base }),
      enemy((g, u, t) => {
        const birds = { active: true };
        apply(g, t, 'poisonFragile', Infinity, 5, true);
        hit(g, u, t, 10, 'piercing');
        recurring(g, u, () => t.hp && birds.active, () => hit(g, u, t, 10, 'piercing'));
        trap(g, u, t, Infinity, game => {
          birds.active = false;
          delete t.effects.poisonFragile;
          hit(game, u, t, 20, 'piercing');
        }, { outgoing: true });
      }, { cost: (g, u, base) => effect(g, u, 'birdDiscount') ? [] : base }),
      move('ally', (g, u, t) => {
        for (const recipient of [u, t]) {
          (recipient.barriers ??= []).push({ points: 20, until: Infinity, origin: skillOrigin(g, u), onBreak: () => {
            u.effects[recipient === u ? 'tigerDiscount' : 'birdDiscount'] = { until: g.turn + 2, value: true };
          } });
        }
      }, { validTarget: (_g, u, t) => u !== t }),
      block,
    ],
    'shinobi-alliance-kakashi-(s)': [
      enemy((g, u, t) => {
        removeDefense(t);
        hit(g, u, t, 15, 'piercing');
        heal(g, u, hit(g, u, t, 5, 'affliction'));
        cableLeech(g, u, t);
        displayNextTurn(g, u);
      }),
      enemy((g, u, t) => {
        hit(g, u, t, effect(g, u, 'lightningReset') ? 50 : 40, 'piercing');
        cableLeech(g, u, t);
        if (!t.hp) {
          u.cooldown[1] = 0;
          when(g, u, 'lightningReset', 1, 1);
        }
      }, { cost: (g, u, base) => effect(g, u, 'lightningReset') ? ['random', 'random']
        : last(g, u, 0) ? ['ninjutsu', 'random'] : base }),
      self((g, u) => {
        changedDamage(g, u, 3, 15);
        trap(g, u, u, 3, (game, source, _t, classes) => {
          if (!classes.includes('mental')) hit(game, u, source, 10, 'piercing');
          return false;
        });
        for (const t of allEnemies(g, u)) trap(g, u, t, 3, (_game, _source, target, _classes, { harmful, skill }) => {
          if (harmful && dealsDamage(skill.description)) {
            setCount(target, u, 'cableLeech', count(target, u, 'cableLeech') + 1);
          }
          return false;
        }, { outgoing: true });
      }),
      block,
    ],
    'shinobi-alliance-shikamaru-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'mental', 'affliction'], 1);
        hit(g, u, t, effect(g, u, 'tacticalBind') ? 45 : 30, 'piercing');
        later(g, u, 1, () => { if (t.acted !== g.turn - 1) hit(g, u, t, 15, 'piercing'); });
      }),
      self((g, u) => {
        apply(g, u, 'damageGuard', 1);
        for (const t of allEnemies(g, u)) trap(g, u, t, 1, game => mark(game, t, u, 'tacticalRange', 2),
          { outgoing: true });
        when(g, u, 'tacticalBind', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'tacticalBind') ? tacticalBind : null }),
      move('ally', (g, u, t) => {
        u.shadowAlly = t;
        apply(g, u, 'shadowAllyLink', 3);
        apply(g, t, 'teamTactics', 3);
      }, { validTarget: (_g, u, t) => u !== t }),
      block,
    ],
    'shinobi-alliance-chouji-(s)': [
      enemy((g, u, t) => {
        apply(g, u, 'immunity', 1);
        hit(g, u, t, 30);
        u.extraRandomCost = (u.extraRandomCost ?? 0) + 2;
      }),
      enemy((g, u, t) => {
        repeat(g, u, 2, () => { hit(g, u, t, 15); u.extraRandomCost = (u.extraRandomCost ?? 0) + 1; });
        trap(g, u, u, 2, (_g, _source, _t, classes) => classes.includes('physical') || classes.includes('chakra'),
          { counter: true, repeatCounter: true });
      }),
      self((g, u) => {
        u.butterflyControl = true;
        displayWhile(g, u, u, () => u.butterflyControl);
      },
        { replace: (_g, u) => u.butterflyControl ? superPunch : null }),
      block,
    ],
    'shinobi-alliance-ino-(s)': [
      enemy((g, u, t) => {
        later(g, u, 1, () => {
          hit(g, u, t, 15, 'piercing');
          if (!t.hp) return;
          trap(g, u, t, 1, (game, _source, _target, _classes, { harmful, skill }) => {
            if (!harmful || !game.context?.move) return false;
            u.interferenceCopy = { ...game.context.move, copiedSkill: skill, allow: undefined,
              validTarget: undefined, overrideCooldown: true };
            return true;
          }, { outgoing: true, counter: true });
        });
      }, { replace: (_g, u) => u.interferenceCopy ? {
        ...u.interferenceCopy,
        // The copy is kept with the skill itself, so a second run of it (Shisui (S)'s Kotoamatsukami) still works.
        action: ((copied) => (g, source, target) => {
          source.interferenceCopy = null;
          copied.action(g, source, target);
        })(u.interferenceCopy),
      } : null }),
      enemies((g, _u, targets) => targets.forEach(t => apply(g, t, 'surveillance', 4, true, true))),
      self((g, u) => living(g, u.side).filter(t => t !== u).forEach(t => apply(g, t, 'immunity', 3))),
      block,
    ],
    'shinobi-alliance-shino-(s)': [
      enemy(insectAssault.action, { validTarget: insectAssault.validTarget,
        replace: (g, u) => u.bugBarrier ? move('any', (game, source, target) => {
          if (target.side === source.side) repeat(game, source, 3, () => heal(game, target, 10));
          else insectAssault.action(game, source, target);
        }, { validTarget: (game, source, target) => target.side === source.side ||
          insectAssault.validTarget(game, source, target) }) : null }),
      enemy((g, u, t) => {
        apply(g, t, 'exposed', 3, true, true);
        apply(g, t, 'insectCoffin', 3, true, true);
        mark(g, t, u, 'insectCoffin', 3);
        afflictionOverTime(g, u, t, 3, 15);
      }, { validTarget: (g, u, t) => !marked(g, t, u, 'insectCoffin') }),
      self((g, u) => {
        living(g, u.side).forEach(t => { heal(g, t, 15); t.shields += 15; });
        if (!u.bugBarrier) recurring(g, u, () => true, () => living(g, u.side).forEach(t => heal(g, t, 5)));
        u.bugBarrier = true;
      }),
      block,
    ],
    'shinobi-alliance-hinata-(s)': [
      enemy((g, u, t) => {
        const improved = effect(g, u, 'enhancedVision');
        if (improved || available(g, u, t)) stun(g, t, improved ? 'non-mental' : 'chakra', 1, Boolean(improved));
        hit(g, u, t, 25, 'piercing');
      }),
      enemy((g, u, t) => {
        lionStrike(30, 35)(g, u, t);
        when(g, u, 'chakraLionAttack', 1, 2);
      }, { replace: (g, u) => effect(g, u, 'chakraLionAttack') ? chakraLionAttack : null }),
      self((g, u) => {
        apply(g, u, 'enhancedVision', 4);
        allEnemies(g, u).forEach(t => trap(g, u, t, 4, (game, _source, target, _classes, { skill }) => {
          if (/invisible/i.test(skill.description)) game.log.push(`${target.fighter.name}'s ${skill.name} was revealed.`);
          return false;
        }, { outgoing: true }));
      }),
      block,
    ],
    'shinobi-alliance-kiba-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 10, true);
        hit(g, u, t, effect(g, u, 'threeWolves') ? 40 : 30, 'piercing');
      }),
      self((g, u) => {
        apply(g, u, 'threeWolves', 3);
        g.ticks = g.ticks.filter(entry => entry.source.side === u.side ||
          !/physical|mental/.test(entry.context?.classes ?? ''));
        for (const t of living(g, u.side)) {
          const stuns = effect(g, t, 'stun')?.filter(type => !['physical', 'mental'].includes(type));
          if (stuns) t.effects.stun.value = stuns;
        }
        allEnemies(g, u).forEach(t => trap(g, u, t, 3, (game, _source, target, _classes, { harmful }) => {
          if (harmful) {
            hit(game, u, target, 5, 'piercing');
            apply(game, target, 'wolfExposure', Infinity, true, true);
          }
          return false;
        }, { outgoing: true }));
      }, { replace: (g, u) => effect(g, u, 'threeWolves') ? tailRotatingFang : null }),
      move('ally', (g, u, t) => {
        for (const ally of [u, t]) {
          apply(g, ally, 'manAnimalPower', 2, 5);
          trap(g, u, ally, 2, (game, _source, target) => {
            target.effects.discount = { value: true, until: game.turn + 1 };
            return false;
          });
        }
      }, { validTarget: (_g, u, t) => u !== t }),
      block,
    ],
    'shinobi-alliance-tenten-(s)': [
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 15);
        hit(g, u, t, 15, 'affliction');
        for (const turn of [1, 2, 3]) later(g, u, turn, () => hit(g, u, t, 5, 'affliction'), [t]);
      })),
      self((g, u) => living(g, u.side).forEach(t => when(g, t, 'reflectNonMental', 1, 1))),
      move('any', (g, u, t) => {
        if (u.side === t.side) {
          t.shields += 15;
          if (last(g, u, 1)) apply(g, t, 'reflectNonMental', 1);
        } else {
          hit(g, u, t, 15, 'affliction');
          if (last(g, u, 0)) recurring(g, u, () => t.hp, () => hit(g, u, t, 5, 'affliction'));
        }
      }),
      block,
    ],
    'shinobi-alliance-lee-(s)': [
      enemy((g, u, t) => {
        const allies = fallenAllies(g, u);
        if (available(g, u, t)) apply(g, t, 'weakness', 2 + allies, 15, true);
        hit(g, u, t, 15 + 10 * allies);
      }),
      enemy((g, u, t) => {
        u.leeFollowUp = false;
        hit(g, u, t, 25 + 10 * fallenAllies(g, u));
        changedDamage(g, u, 1, 10);
      }, { replace: (g, u) => last(g, u, 1) && !u.leeFollowUp ? enemy((game, source, target) => {
        hit(game, source, target, 35 + 10 * fallenAllies(game, source));
        changedDamage(game, source, 1, 20);
        source.leeFollowUp = true;
      }, { overrideCooldown: true }) : null }),
      enemy((g, u, t) => hit(g, u, t, 20 + 20 * fallenAllies(g, u) + 20 * Math.floor((100 - u.hp) / 30))),
      block,
    ],
    'shinobi-alliance-neji-(s)': Object.assign([
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 20));
        if (u.history.length < 6) guard(g, u);
      }),
      enemy((g, u, t) => {
        if (u.history.length < 6 && available(g, u, t)) disrupt(g, t, chakraTypes, u);
        hit(g, u, t, 30);
      }),
      self((g, u) => { cleanseHarmful(g, u); when(g, u, 'discount', 1, 1); }),
      self(guard, { replace: (_g, u) => u.history.length >= 6 ? fateOfHisOwn : null }),
    ], { cooldownTax: (_g, u) => u.history.length + 1 }),
    'shinobi-alliance-gaara-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'non-mental', effect(g, u, 'motherDefense') ? 2 : 1);
        hit(g, u, t, effect(g, u, 'imperialSeal') ? 40 : 30, 'piercing');
      }),
      enemies((g, u, targets) => {
        delete u.effects.motherDefense;
        apply(g, u, 'imperialSeal', 2);
        targets.forEach(t => {
          hit(g, u, t, 15, 'piercing');
          trap(g, u, t, 2, (game, _source, target, _classes, { harmful }) => {
            if (harmful && effect(game, u, 'imperialSeal')) hit(game, u, target, 5, 'piercing');
            return false;
          }, { outgoing: true });
        });
      }),
      self((g, u) => {
        delete u.effects.imperialSeal;
        apply(g, u, 'motherDefense', 2);
        for (const t of living(g, u.side)) {
          t.shields += 15;
          trap(g, u, t, 2, game => {
            if (effect(game, u, 'motherDefense')) t.shields += 5;
            return false;
          });
        }
      }),
      block,
    ],
    'shinobi-alliance-temari-(s)': [
      self((g, u) => {
        apply(g, u, 'discount', 4);
        trap(g, u, u, 4, (game, source) => { mark(game, source, u, 'thirdMoon', Infinity); return false; });
      }),
      enemy((g, u, t) => {
        apply(g, u, 'nonMentalGuard', 1);
        if (available(g, u, t)) stun(g, t, 'non-mental', 1);
        hit(g, u, t, 15, 'piercing');
        later(g, u, 1, () => hit(g, u, t, 15));
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 40, 'piercing');
        if (!t.hp) gainChakra(g, u.side);
      }),
      block,
    ],
    'shinobi-alliance-kankuro-(s)': Object.assign([
      self((g, u) => {
        u.puppetMastery = 25;
        displayWhile(g, u, u, () => u.puppetMastery !== undefined);
      }),
      enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 5 + (u.puppetMastery ?? 0))),
        { cost: (_g, u, costs) => (u.puppetMastery ?? 0) <= 15 ? minusRandom(costs) : costs }),
      move('ally', (_g, u, t) => { t.shields += 2 * (u.puppetMastery ?? 0); },
        { cost: (_g, u, costs) => (u.puppetMastery ?? 0) <= 15 ? minusRandom(costs) : costs }),
      block,
    ], { startTurn: (_g, u) => {
      if (u.puppetMastery !== undefined) u.puppetMastery = Math.min(25, u.puppetMastery + 5);
    } }),
    'shinobi-alliance-bee-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 15, 'piercing');
        mark(g, t, u, 'stingPierce', 3);
        trap(g, u, u, 1, (game, _source, target, classes) => {
          if (!classes.includes('physical') && !classes.includes('chakra')) return false;
          (game.context.nullify ??= new Set()).add(target);
        });
      }, { validTarget: (g, u, t) => !marked(g, t, u, 'stingPierce') }),
      enemies((g, u, targets) => targets.filter(t => marked(g, t, u, 'stingPierce')).forEach(t => {
        disrupt(g, t, ['bloodline', 'ninjutsu'], u, true);
        heal(g, u, hit(g, u, t, 15, 'affliction'));
      }), { allow: (g, u) => allEnemies(g, u).some(t => marked(g, t, u, 'stingPierce')) }),
      self((g, u) => {
        const cloak = { points: 20, until: Infinity, origin: skillOrigin(g, u), onBreak: () => living(g, u.side).forEach(t => {
          t.effects.manAnimalPower = { value: 5, until: g.turn + 1 };
        }) };
        (u.barriers ??= []).push(cloak);
        u.beeCloak = cloak;
        heal(g, u, 10);
        recurring(g, u, () => cloak.points > 0, () => heal(g, u, 10));
      }, { replace: (_g, u) => u.beeCloak?.points ? fatalSting : null }),
      self((g, u) => {
        apply(g, u, 'beeVersionOne', 3);
        apply(g, u, 'hardGuard', 3, 15);
        apply(g, u, 'stunImmune', 3);
        apply(g, u, 'stunIgnore', 3);
      }, { replace: (g, u) => effect(g, u, 'beeVersionOne') ? versionOneLariat : null }),
    ],
    'shinobi-alliance-tsunade-(s)': [
      enemy((g, u, t) => {
        removeDefense(t);
        if (available(g, u, t)) apply(g, t, 'classWeakness', 1, { classes: ['physical'], amount: 15 }, true);
        hit(g, u, t, u.tsunadeEmpowered ? 40 : 20, 'piercing');
      }),
      move('ally', (g, u, t) => {
        heal(g, t, u.tsunadeEmpowered ? 40 : 30);
        for (let round = 1; round <= (u.tsunadeEmpowered ? 3 : 2); round++) later(g, u, round, () => heal(g, t, 10), [t]);
      }),
      self((g, u) => {
        if (u.tsunadeEmpowered) {
          heal(g, u, 30);
          gainChakra(g, u.side);
          u.tsunadeEmpowered = false;
        } else {
          if (u.hp <= 75) heal(g, u, 15);
          u.tsunadeEmpowered = true;
        }
      }),
      block,
    ],
    'shinobi-alliance-mei-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 1);
        hit(g, u, t, 25);
        allEnemies(g, u).filter(other => other !== t).forEach(other => apply(g, other, 'harmTax', 1, true, true));
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 10, 'affliction');
        if (!t.hp) return;
        apply(g, t, 'weakness', Infinity, (effect(g, t, 'weakness') ?? 0) + 5, true);
        trap(g, u, t, Infinity, (_game, _source, target, classes, { harmful, skill }) => {
          if (!harmful || classes.startsWith('affliction') || !dealsDamage(skill.description)) return false;
          const weakness = target.effects.weakness;
          if (weakness) {
            const expire = () => {
              if (target.effects.weakness !== weakness) return;
              weakness.value -= 5;
              if (weakness.value <= 0) delete target.effects.weakness;
            };
            (_game.context.afterAction ??= []).push(expire);
          }
          return true;
        }, { outgoing: true });
      })),
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, classes, { harmful }) => {
        if (!harmful) return false;
        const primary = mainClasses.find(type => classes.startsWith(type));
        if (primary) {
          stun(game, target, primary, 1, true);
          if (target.effects.stun) target.effects.stun.until++;
        }
        return true;
      }, { outgoing: true })),
      block,
    ],
    // Edo Tensei Pakura (rework, December 11): Orb Conjuration (1)-(4) heal her, permanently add an orb (which
    // powers Incinerate and Extremely Steaming Murder) and, for 1 turn, burn enemies who use a new non-mental skill
    // on her. After the fourth orb the slot becomes Great Steaming Explosive Blast.
    'edo-tensei-pakura-(s)': [
      // Incinerate: 15 affliction, +5 per orb, and the heal and burn of the orb Pakura is on (Orb Conjuration (4)'s
      // once the slot is Great Steaming Explosive Blast), without making a new orb.
      enemy((g, u, t) => {
        hit(g, u, t, 15 + 5 * (u.scorchOrbs ?? 0), 'affliction');
        scorchOrbEffects(g, u, Math.min(4, (u.scorchOrbs ?? 0) + 1));
      }),
      // Orb Conjuration (1): the replacements below take over as orbs are made.
      self((g, u) => scorchOrb(g, u, 1), {
        replace: (_g, u) => [null, scorchOrbMoves[2], scorchOrbMoves[3], scorchOrbMoves[4], steamingBlast][u.scorchOrbs ?? 0],
      }),
      // Extremely Steaming Murder: 40 affliction; kills a target left at 5 health or less (+5 per orb), and caps a
      // survivor's maximum health at what they have left, permanently.
      enemy((g, u, t) => {
        const damage = hit(g, u, t, 40, 'affliction');
        if (damage && t.hp && t.hp <= 5 + 5 * (u.scorchOrbs ?? 0) && !effect(g, t, 'survival')) defeat(g, t);
        if (damage && t.hp && !g.context?.noEffects) {
          t.hpCap = Math.min(t.hpCap ?? 100, t.hp);
          apply(g, t, 'scorchedCap', Infinity, t.hpCap, true);
        }
      }),
      block,
    ],
    'edo-tensei-chukichi-(s)': [
      self((g, u) => {
        const veil = () => apply(g, u, 'classGuard', 1, [mainClasses[Math.floor(g.random() * mainClasses.length)]]);
        veil();
        u.frozenVeil = true;
        recurring(g, u, () => u.frozenVeil, veil);
      }, { replace: (_g, u) => u.frozenVeil ? self((g, source) => apply(g, source, 'survival', 1),
        { overrideCooldown: true }) : null }),
      enemies((g, _u, targets) => targets.forEach(t => {
        apply(g, t, 'skillTax', 1, 1, true);
        if (t.traps.some(trap => !trap.spent && trap.until >= g.turn)) g.log.push(`${t.fighter.name}'s hidden effects were detected.`);
      })),
      enemy((g, u, t) => {
        hit(g, u, t, 35, 'piercingIgnoresGuard');
        u.cooldown[1] = Math.max(0, u.cooldown[1] - 2);
      }),
      block,
    ],
    'edo-tensei-haku-(s)': [
      enemy((g, u, t) => {
        disrupt(g, t, ['bloodline', 'ninjutsu'], u);
        hit(g, u, t, 20, 'piercing');
        later(g, u, 1, () => hit(g, u, t, 10, 'piercing'), [t]);
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 20);
        let reflected = false;
        trap(g, u, t, 1, (game, _source, target, classes, { harmful }) => {
          if (!harmful || classes.includes('mental') || game.context.move?.target !== 'enemy') return false;
          const others = living(game, target.side).filter(other => other !== target);
          if (!others.length) return false;
          game.context.redirectTarget = others[Math.floor(game.random() * others.length)];
          reflected = true;
        }, { outgoing: true });
        later(g, u, 1, () => { if (!reflected) disrupt(g, t, ['bloodline'], u, true); });
      }),
      self((g, u) => {
        barrier(g, u, 15, 2);
        when(g, u, 'power', 2, 2, 5);
        for (const round of [2, 3]) later(g, u, round, () => gainChakra(g, u.side));
      }),
      block,
    ],
    'edo-tensei-zabuza-(s)': [
      enemies((g, u, targets) => targets.forEach(t => {
        if (!available(g, u, t)) return;
        apply(g, t, 'harmTax', 1, true, true);
        setCount(t, u, 'demonShroud', count(t, u, 'demonShroud') + 1);
      })),
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        apply(g, t, 'lightningTax', 1, 1, true);
      }),
      enemy((g, u, t) => {
        heal(g, u, hit(g, u, t, 10, 'affliction'));
        apply(g, t, 'bloodlineTax', 1, true, true);
      }),
      block,
    ],
    'edo-tensei-mangetsu-(s)': [
      enemy((g, u, t) => {
        const sword = u.mistSword;
        heal(g, u, hit(g, u, t, sword === 0 ? 30 : 20, 'affliction'));
        const type = mainClasses[Math.floor(g.random() * (mainClasses.length + 1))];
        if (type) apply(g, u, 'classGuard', 1, [type]);
        if (sword === 1) u.shields += 10;
        if (sword === 2) disrupt(g, t, chakraTypes, u, true);
        if (sword === 3) stun(g, t, 'non-mental', 1);
        if (sword === 4) recurring(g, u, () => t.hp, () => hit(g, u, t, 5, 'affliction'));
        if (sword === 5) { removeDefense(t); hit(g, u, t, 15, 'piercing'); }
        if (sword === 6) allEnemies(g, u).filter(other => other !== t).forEach(other => hit(g, u, other, 20, 'affliction'));
      }),
      self((g, u) => {
        u.impureRegen = (u.impureRegen ?? 0) + 1;
        displayWhile(g, u, u, () => u.impureRegen > 0);
        if (u.impureRegen === 1) recurring(g, u, () => true, () => heal(g, u, 2 * u.impureRegen));
      }, { allow: (_g, u) => (u.impureRegen ?? 0) < 5 }),
      self((g, u) => {
        const roll = () => { u.mistSword = Math.floor(g.random() * 7); };
        roll();
        displayWhile(g, u, u, () => u.mistSword !== undefined);
        recurring(g, u, () => true, roll);
      }, { allow: (_g, u) => u.mistSword === undefined }),
      block,
    ],
    'edo-tensei-jinpachi-(s)': [
      explosionCharge('explosivePrimer', silentPrimer),
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 5, true);
        hit(g, u, t, 20, 'piercing');
        if (u.explosivePrimer?.points) { silentPrimer(g, u, t); u.explosivePrimer = null; }
        if (u.explosiveChain?.points) { silentChain(g, u, t); u.explosiveChain = null; }
      }, { cost: (g, u, costs) => last(g, u, 0) ? [...costs, 'random'] : costs }),
      explosionCharge('explosiveChain', silentChain),
      block,
    ],
    'edo-tensei-jinin-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          const rounds = marked(g, t, u, 'jininHammer') ? 3 : 2;
          mark(g, t, u, 'jininAxe', rounds);
          apply(g, t, 'exposed', rounds, true, true);
        }
        hit(g, u, t, 20, 'piercing');
      }),
      enemy((g, u, t) => {
        const open = available(g, u, t);
        hit(g, u, t, 20);
        if (!open) return;
        const rounds = marked(g, t, u, 'jininAxe') ? 2 : 1;
        stun(g, t, 'non-mental', 1);
        mark(g, t, u, 'jininHammer', rounds);
        apply(g, t, 'poisonFragile', rounds, 5, true);
      }),
      enemy((g, u, t) => {
        const axe = marked(g, t, u, 'jininAxe');
        const hammer = marked(g, t, u, 'jininHammer');
        let bonus = 0;
        if (axe) removeDefense(t);
        if (hammer) {
          bonus = t.modifiers.filter(entry => entry.until >= g.turn).reduce((sum, entry) => sum + entry.reduction, 0)
            + (effect(g, t, 'hardGuard') || 0);
          if (bonus) apply(g, t, 'exposed', 1, true, true);
        }
        if (axe && hammer) { bonus += 10; stun(g, t, 'all', 1); }
        hit(g, u, t, 30 + bonus);
      }),
      block,
    ],
    'edo-tensei-ameyuri-(s)': (() => {
      const key = 'ameyuriElectricity';
      const electrified = (g, u, t) => count(t, u, key) && marked(g, t, u, key);
      const chargedEnemies = (g, u) => living(g, 1 - u.side).filter(t => electrified(g, u, t));
      const asElectricity = (g, u, run) => strikeAs(g, u, 'Electricity', 4, 'chakra, instant', run);
      const refresh = (g, u, t) => mark(g, t, u, key, count(t, u, key).maxRounds);

      function addElectricity(g, u, t, rounds) {
        const current = electrified(g, u, t) ? count(t, u, key) : null;
        const oldExpiry = current ? t.marks.get(u)[key] : g.turn - 1;
        const expiry = oldExpiry + rounds * 2;
        const before = g.statusContext;
        g.statusContext = { source: u, index: 4, name: 'Electricity' };
        try { mark(g, t, u, key, (expiry - g.turn + 1) / 2); } finally {
          if (before) g.statusContext = before; else delete g.statusContext;
        }
        if (t.marks.get(u)?.[key] !== expiry) return;
        if (current) {
          current.maxRounds += rounds;
          return;
        }
        const charge = { maxRounds: rounds };
        setCount(t, u, key, charge);
        asElectricity(g, u, () => watchCasts(g, u, t, Infinity, game => asElectricity(game, u, () => {
          refresh(game, u, t);
          const frozenUntil = t.effects.cooldownFreeze?.until ?? -1;
          if (frozenUntil < game.turn + 1) apply(game, t, 'cooldownFreeze', 1, true, true);
          for (const enemy of chargedEnemies(game, u)) hit(game, u, enemy, 5, 'piercingIgnoresGuard');
        }), () => electrified(g, u, t) && count(t, u, key) === charge));
      }

      return [
        enemies((g, u, targets) => targets.forEach(t => addElectricity(g, u, t, 2))),
        enemy((g, u, t) => {
          hit(g, u, t, 30, electrified(g, u, t) ? 'affliction' : 'normal');
          if (g.context?.noEffects || g.context?.convert || effect(g, u, 'ignoreHelpful')) return;
          apply(g, u, 'ameyuriThunderGate', 1);
          trap(g, u, u, 1, (game, source) => {
            if (source.side !== u.side) asElectricity(game, u, () => addElectricity(game, u, source, 1));
            return false;
          });
        }),
        enemy((g, u, t) => {
          const charged = chargedEnemies(g, u);
          hit(g, u, t, 40 + charged.length * 5, 'piercingIgnoresGuard');
          if (!g.context?.noEffects && !g.context?.convert) asElectricity(g, u, () => {
            charged.forEach(target => refresh(g, u, target));
          });
        }, { ignoresInvulnerability: true }),
        block,
      ];
    })(),
    'edo-tensei-fuguki-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 20 + 5 * count(t, u, 'hairSpikes'), 'piercing');
        const seen = new Set();
        living(g, u.side).forEach(ally => trap(g, u, ally, 1, (game, source) => {
          if (!seen.has(source)) { hairSpikes(game, u, source); seen.add(source); }
          return false;
        }));
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => hairSpikes(g, u, t));
        living(g, u.side).forEach(t => (t.barriers ??= []).push({
          points: 15, until: g.turn + 3, origin: skillOrigin(g, u), onBreak: source => hairSpikes(g, u, source),
        }));
      }),
      enemy((g, u, target) => {
        repeat(g, u, 3, () => {
          allEnemies(g, u).forEach(t => hit(g, u, t, 5, 'piercing'));
          hairSpikes(g, u, target);
        });
        allEnemies(g, u).forEach(t => trap(g, u, t, 3, (game, _source, target, _classes, { harmful }) => {
          if (harmful) hairSpikes(game, u, target);
          return false;
        }, { outgoing: true }));
      }),
      block,
    ],
    // Kushimaru Kuriarare (Reanimated) (December 19 rework, kito's kit sheet). His "1 turn" marks and Wire Crucifixion's
    // effects last through his own next turn, so his other skills can still find them then (the sheet's combos:
    // Wire Crucifixion on Needle Sewing targets, Stitching Spider extending both by 1 turn). Each enemy a combination
    // reaches gains a Wire Strings stack: 5 more damage from his skills per stack, no cap (kito).
    'edo-tensei-kuriarare-(s)': (() => {
      const throughNextTurn = g => g.turn + 2;
      const sewn = (g, u, t) => marked(g, t, u, 'needleSewing');
      const crucified = (g, u, t) => count(t, u, 'crucifiedUntil') >= g.turn;
      const wireStrings = (g, u, t) => {
        if (!t.hp) return;
        setCount(t, u, 'wireStrings', count(t, u, 'wireStrings') + 1);
        // The stack's icon goes under the passive (slot 4), not the skill that made it.
        const before = g.statusContext;
        g.statusContext = { source: u, index: 4, name: 'Wire Strings' };
        try { mark(g, t, u, 'wireStrings', Infinity); } finally {
          if (before) g.statusContext = before; else delete g.statusContext;
        }
      };
      const stretch = (t, key, until) => {
        if (t.effects[key]?.until >= 0) t.effects[key].until = Math.max(t.effects[key].until, until);
      };
      const needleSewing = enemy((g, u, t) => {
        const othersMarked = allEnemies(g, u).some(other => other !== t && sewn(g, u, other));
        const canMark = available(g, u, t);
        hit(g, u, t, 20, 'piercing');
        if (!canMark || !t.hp) return;
        mark(g, t, u, 'needleSewing', 1);
        const marks = t.marks.get(u);
        if (!marks?.needleSewing) return;
        marks.needleSewing = throughNextTurn(g);
        if (!t.kushimaruSewnBy?.has(u)) {
          (t.kushimaruSewnBy ??= new Set()).add(u);
          (t.cannotTarget ??= []).push({ target: u, active: game => u.hp > 0 && sewn(game, u, t) });
        }
        // A new mark while another enemy is marked refreshes every mark of Needle Sewing for 1 turn.
        if (othersMarked) {
          for (const other of allEnemies(g, u)) {
            const entry = other.marks.get(u);
            if (other !== t && entry?.needleSewing >= g.turn) entry.needleSewing = throughNextTurn(g);
          }
        }
      }, { validTarget: (g, u, t) => !sewn(g, u, t) });
      const stitchingSpider = enemies((g, u, targets) => targets.forEach(t => {
        const reachable = available(g, u, t);
        const wasSewn = sewn(g, u, t);
        const wasCrucified = crucified(g, u, t);
        hit(g, u, t, 15, 'piercing');
        if (!reachable || !t.hp || (!wasSewn && !wasCrucified)) return;
        if (wasSewn) t.marks.get(u).needleSewing += 2;
        if (wasCrucified) {
          const until = count(t, u, 'crucifiedUntil') + 2;
          setCount(t, u, 'crucifiedUntil', until);
          if (effect(g, t, 'stun')?.includes?.('all')) stretch(t, 'stun', until);
          if (effect(g, t, 'exposed')) stretch(t, 'exposed', until);
        }
        wireStrings(g, u, t);
      }));
      const wireCrucifixion = enemies((g, u, targets) => targets.filter(t => sewn(g, u, t)).forEach(t => {
        if (!available(g, u, t)) return;
        const until = throughNextTurn(g);
        apply(g, t, 'exposed', 1, true, true);
        stretch(t, 'exposed', until);
        stun(g, t, 'all', 1);
        if (effect(g, t, 'stun')?.includes?.('all')) stretch(t, 'stun', until);
        setCount(t, u, 'crucifiedUntil', until);
        hit(g, u, t, 15);
        wireStrings(g, u, t);
      }), {
        allow: (g, u) => allEnemies(g, u).some(t => sewn(g, u, t)),
        cost: (g, u) => allEnemies(g, u).filter(t => sewn(g, u, t)).map(() => 'random'),
      });
      return Object.assign([needleSewing, stitchingSpider, wireCrucifixion, block], {
        damageBonus: (g, u, t) => (u !== t && g.context?.source === u ? 5 * count(t, u, 'wireStrings') : 0),
      });
    })(),
    'edo-tensei-chiyo-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        const targets = allEnemies(g, u);
        const puppetTarget = targets[Math.floor(g.random() * targets.length)];
        if (puppetTarget) repeat(g, u, 2, () => hit(g, u, puppetTarget, 20));
      }),
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
        if (!harmful) return false;
        hit(game, u, target, 20);
        stun(game, target, 'physical', 1);
        return true;
      }, { outgoing: true, counter: true })),
      enemy((g, u, t) => { hit(g, u, t, 25); apply(g, u, 'absoluteGuard', 1); apply(g, u, 'immunity', 1); }),
      block,
    ],
    'edo-tensei-hanzo-(s)': Object.assign([
      enemy((g, u, t) => {
        hit(g, u, t, 10);
        hit(g, u, t, 10, 'affliction');
        trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
          if (!harmful) return false;
          hit(game, u, target, 10);
          return true;
        }, { outgoing: true });
      }),
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, classes, { harmful }) => {
        if (!harmful || classes.includes('mental')) return false;
        game.context.noEffects = true;
        game.context.shorter = 1;
        hit(game, u, target, 20, 'affliction');
        return true;
      }, { outgoing: true })),
      self((g, u) => {
        apply(g, u, 'halfGuard', 1);
        apply(g, u, 'afflictionGuard', 1);
        trap(g, u, u, 1, (game, source) => {
          afflictionOverTime(game, u, source, 3, 5);
          return false;
        });
      }),
      block,
    ], { toxicField: true }),
    'edo-tensei-kinkaku-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, marked(g, t, u, 'koukinjou') ? 35 : 25, 'affliction');
        trap(g, u, u, 1, (game, source, _target, classes) => {
          if (!classes.includes('mental')) hit(game, u, source, 10, 'affliction');
          return false;
        });
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        const burning = { active: true };
        hit(g, u, t, 15, 'affliction');
        apply(g, t, 'lightningTax', Infinity, 2, true);
        recurring(g, u, () => burning.active && t.hp, () => hit(g, u, t, 15, 'affliction'));
        trap(g, u, t, Infinity, () => {
          burning.active = false;
          delete t.effects.lightningTax;
        }, { outgoing: true });
      })),
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
        if (!harmful) return false;
        hit(game, u, target, 35);
        mark(game, target, u, 'koukinjou', 2);
        return true;
      }, { outgoing: true, counter: true })),
      block,
    ],
    'edo-tensei-ginkaku-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 20 + 5 * count(t, u, 'benihisago'), 'piercing');
        if (available(g, u, t)) apply(g, t, 'longerStun', 2, true, true);
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) {
          stun(g, t, 'all', 1);
          apply(g, t, 'friendlyGuard', 1, true, true);
          apply(g, t, 'meleeFragile', 1, 5, true);
        }
        hit(g, u, t, 10, 'piercing');
      }),
      enemy((g, u, t) => {
        const index = Math.floor(g.random() * 4);
        trap(g, u, t, 3, (game, _source, target) => {
          if (game.context.index !== index) return false;
          setCount(target, u, 'benihisago', count(target, u, 'benihisago') + 1);
          return true;
        }, { outgoing: true, counter: true });
      }),
      block,
    ],
    'edo-tensei-deidara-(s)': [
      enemies((g, u, targets) => {
        guard(g, u);
        for (const t of targets) {
          hit(g, u, t, 5 + count(t, u, 'katsu'), 'piercing');
          setCount(t, u, 'katsu', 0);
        }
        u.bombCycle = (u.bombCycle ?? 0) + 1;
      }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, last(g, u, 2) ? 15 : 10, 'affliction');
        markBomb(t, u, 5);
        const cycle = u.bombCycle;
        trap(g, u, t, 1, () => {
          if (cycle === u.bombCycle) markBomb(t, u, 10);
        }, { outgoing: true });
      })),
      enemy((g, u, t) => {
        hit(g, u, t, last(g, u, 1) ? 30 : 25, 'piercing');
        markBomb(t, u, 10);
        const cycle = u.bombCycle;
        trap(g, u, t, 1, () => {
          if (cycle === u.bombCycle) markBomb(t, u, 10);
        }, { outgoing: true });
      }),
      enemy((g, u, t) => trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
        if (!harmful) return false;
        hit(game, u, target, 10, 'piercing');
        markBomb(target, u, 10);
        return true;
      }, { outgoing: true, counter: true })),
    ],
    'edo-tensei-sasori-(s)': [
      self((g, u) => { barrier(g, u, 10, 3); apply(g, u, 'chakraThreads', 3); }),
      enemy((g, u, t) => {
        const open = available(g, u, t);
        hit(g, u, t, effect(g, u, 'chakraThreads') ? 20 : 15);
        if (!open) return;
        apply(g, t, 'weakness', 1, 10, true);
        if (t.hp <= 35) stun(g, t, ['physical', 'chakra'], 1);
      }),
      move('ally', (g, u, t) => apply(g, t, effect(g, u, 'chakraThreads') ? 'reflectAll' : 'reversal', 1)),
      block,
    ],
    'edo-tensei-kakuzu-(s)': Object.assign([
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, ['physical', 'mental'], 1);
        hit(g, u, t, 25);
      }),
      enemy((g, u, t) => {
        u.jionguHearts--;
        if (available(g, u, t)) stun(g, t, ['physical', 'chakra'], 1);
        hit(g, u, t, 60);
      }, { allow: (_g, u) => u.jionguHearts > 0 }),
      enemy((g, u, t) => {
        heal(g, u, hit(g, u, t, 15, 'affliction'));
        u.modifiers.push(...t.modifiers.filter(entry => entry.until >= g.turn));
        t.modifiers = [];
        if (effect(g, t, 'hardGuard')) {
          u.effects.hardGuard = t.effects.hardGuard;
          delete t.effects.hardGuard;
        }
      }),
      block,
    ], { initialize: u => { u.jionguHearts = 4; } }),
    'edo-tensei-nagato-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'harmStun', 1, true, true);
        heal(g, u, hit(g, u, t, 15, 'affliction'));
        hit(g, u, t, 20, effect(g, u, 'animalBoost') ? 'piercing' : 'normal');
      }),
      enemy((g, u, t) => {
        const improved = Boolean(effect(g, u, 'animalBoost'));
        disrupt(g, t, ['taijutsu', 'ninjutsu'], u, improved);
        const damage = hit(g, u, t, 10, 'affliction');
        if (improved) heal(g, u, damage);
      }),
      enemies((g, u, targets) => {
        repeat(g, u, 2, () => targets.forEach(t => hit(g, u, t, 15)));
        trap(g, u, u, 2, (game, source) => { hit(game, u, source, 10, 'piercing'); return false; });
        when(g, u, 'animalBoost', 1, 1);
      }),
      block,
    ],
    'edo-tensei-itachi-(s)': Object.assign([
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 10, 'affliction');
        trap(g, u, t, 1, (game, _source, target, _classes, { harmful }) => {
          if (!harmful) return false;
          hit(game, u, target, 10, 'affliction');
          return true;
        }, { outgoing: true });
      })),
      enemy((g, u, t) => {
        apply(g, t, 'exposed', 2, true, true);
        apply(g, u, 'kamuiEnemy', 2, t);
        repeat(g, u, 2, () => hit(g, u, t, 15));
      }),
      self(() => {}, { allow: () => false, replace: (_g, u) =>
        u.sharinganUsed?.has(u.edoSharingan) ? null : edoSharingan[u.edoSharingan] }),
      block,
    ], { startTurn: (g, u) => {
      u.sharinganUsed ??= new Set();
      const unused = [4, 5, 6].filter(index => !u.sharinganUsed.has(index));
      u.edoSharingan = unused[Math.floor(g.random() * unused.length)];
    } }),
    'et-susanoo-itachi-(s)': Object.assign([
      enemy((g, u, t) => {
        hit(g, u, t, 20, 'piercing');
        apply(g, t, 'skeletalWound', Infinity, true, true);
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 15, 'piercing');
        if (available(g, u, t)) apply(g, t, 'weakness', Infinity, 5, true);
      }),
      enemy((g, u, t) => {
        disrupt(g, t, ['bloodline', 'genjutsu'], u);
        if (available(g, u, t)) apply(g, t, 'harmStun', 1, true, true);
        hit(g, u, t, 35, 'affliction');
      }),
      self((g, u) => apply(g, u, 'edoSusanoo', 3), { replace: (g, u) => effect(g, u, 'yasakaForm') ? yasaka : null }),
    ], { onLowHealth: (g, u) => {
      if (u.hp > 35 || !effect(g, u, 'edoSusanoo')) return;
      delete u.effects.edoSusanoo;
      u.effects.yasakaForm = { value: true, until: g.turn + 6 };
    } }),
    'et-sandaime-raikage-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 25);
        changedDamage(g, u, Infinity, 5);
        if (!u.nukiteStage) u.nukiteStage = 1;
      }, { replace: (_g, u) => u.nukiteStage === 1 ? threeFinger : null }),
      enemy((g, u, t) => {
        hit(g, u, t, 30);
        const targets = allEnemies(g, u);
        if (targets.length) hit(g, u, targets[Math.floor(g.random() * targets.length)], 30, 'ignoresGuard');
      }),
      enemy((g, u, t) => hit(g, u, t, 50, 'piercing'), { allow: (_g, u) => u.nukiteStage === 2 }),
      block,
    ],
    'edo-tensei-muu-(s)': [
      move('ally', (g, u, t) => {
        apply(g, t, 'halfGuard', 1);
        trap(g, u, t, 1, (game, source) => { apply(game, source, 'poisonFragile', Infinity, 5, true); return false; });
      }),
      enemy((g, u, t) => {
        hit(g, u, t, 20);
        hit(g, u, t, 15, 'piercing');
        const detachment = { active: true };
        apply(g, t, 'skillTax', 1, 1, true);
        trap(g, u, t, 1, () => { detachment.active = false; }, { outgoing: true });
        later(g, u, 1, () => { if (detachment.active) hit(g, u, t, 10, 'piercing'); });
      }, { cost: (g, u, base) => effect(g, u, 'chameleonDiscount') ? ['random', 'random'] : base }),
      move('ally', (g, u, t) => {
        apply(g, t, 'immunity', 1);
        trap(g, u, t, 1, game => { u.effects.chameleonDiscount = { value: true, until: game.turn + 1 }; });
      }),
      block,
    ],
    'edo-tensei-rasa-(s)': [
      self((g, u) => {
        changedDamage(g, u, 4, 5);
        apply(g, u, 'afflictionGuard', 4);
        apply(g, u, 'magnetRelease', 4);
      }),
      enemy((g, u, t) => {
        const open = available(g, u, t);
        hit(g, u, t, effect(g, u, 'magnetRelease') ? 50 : 40, 'piercing');
        if (open) apply(g, t, 'ignoreHelpful', 1, true, true);
      }),
      enemies((g, u, targets) => {
        for (const ally of living(g, u.side)) {
          changedDamage(g, ally, 2, 10);
          apply(g, ally, 'afflictionGuard', 2);
        }
        repeat(g, u, 2, () => targets.forEach(t => hit(g, u, t, 10)));
      }),
      block,
    ],
    'et-nidaime-mizukage-(s)': [
      self((g, u) => {
        apply(g, u, 'giantClam', 3);
        living(g, u.side).forEach(t => barrier(g, t, 30, 3));
        repeat(g, u, 3, () => {
          const allies = living(g, u.side);
          if (!allies.length) return;
          const t = allies[Math.floor(g.random() * allies.length)];
          trap(g, u, t, 1, (game, _source, target) => (game.context.nullify ??= new Set()).add(target));
        });
      }),
      enemy((g, u, t) => {
        const improved = effect(g, u, 'giantClam');
        const damage = hit(g, u, t, improved ? 25 : 20, 'piercing');
        if (damage && t.hp && t.hp <= (improved ? 15 : 10) && !effect(g, t, 'survival')) defeat(g, t);
      }),
      enemies((g, u, targets) => {
        const rounds = effect(g, u, 'giantClam') ? 2 : 1;
        living(g, u.side).forEach(t => apply(g, t, 'stunImmune', rounds));
        repeat(g, u, rounds, () => targets.forEach(t => hit(g, u, t, 10, 'affliction')));
      }),
      block,
    ],
    'edo-tensei-yota-(s)': [
      self((g, u) => {
        for (let index = 0; index <= (u.rainStacks ?? 0); index++) {
          const targets = allEnemies(g, u);
          if (targets.length) hit(g, u, targets[Math.floor(g.random() * targets.length)], 15);
        }
        u.rainStacks = (u.rainStacks ?? 0) + 1;
      }, { harmful: true }),
      enemies((g, u, targets) => {
        changedDamage(g, u, 2, 15);
        repeat(g, u, 2, () => {
          const stunned = Boolean(effect(g, u, 'stun'));
          u.rainStacks = (u.rainStacks ?? 0) + (stunned ? 2 : 1);
          if (stunned) heal(g, u, 10);
          targets.forEach(t => hit(g, u, t, 10));
        });
      }),
      enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 10 * (u.rainStacks ?? 0), 'affliction'))),
      block,
    ],
    'edo-tensei-jiroubou-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 25);
        if (t.hp) setCount(t, u, 'darkUnseal', count(t, u, 'darkUnseal') + 1);
      }),
      enemies((g, u, targets) => {
        targets.forEach(t => {
          hit(g, u, t, 10);
          if (t.hp) setCount(t, u, 'darkUnseal', count(t, u, 'darkUnseal') + 1);
        });
        u.shields += 10;
      }),
      enemy((g, u, t) => {
        const rounds = 2 + count(t, u, 'darkUnseal');
        setCount(t, u, 'darkUnseal', 0);
        apply(g, t, 'ignoreHelpful', rounds, true, true);
        mark(g, t, u, 'hostage', rounds);
        apply(g, u, 'hostageDrain', rounds);
      }, { replace: (g, u) => effect(g, u, 'hostageDrain') ? hostageDrain : null }),
      block,
    ],
    'edo-tensei-kidoumaru-(s)': [
      self((g, u) => {
        u.activatedWeb = true;
        allEnemies(g, u).forEach(t => trap(g, u, t, Infinity, (_g, _s, target, _c, { harmful }) => {
          if (harmful) webStack(target, u);
          return false;
        }, { outgoing: true }));
      }, { replace: (_g, u) => u.activatedWeb ? stickyArrow : null }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'non-mental', 1);
        hit(g, u, t, 20, 'piercing');
        allEnemies(g, u).forEach(enemy => {
          const damage = 5 * count(enemy, u, 'edoWeb');
          if (damage) hit(g, u, enemy, damage, 'piercing');
        });
      }, { allow: (_g, u) => Boolean(u.activatedWeb) }),
      enemies((g, u, targets) => targets.forEach(t => {
        if (!available(g, u, t)) return;
        webStack(t, u);
        apply(g, t, 'weakness', 1, 10, true);
      }), { allow: (_g, u) => Boolean(u.activatedWeb) }),
      block,
    ],
    'edo-tensei-tayuya-(s)': [
      enemies((g, u, targets) => {
        targets.forEach(t => {
          afflictionOverTime(g, u, t, 3, 5);
          trap(g, u, t, 3, (game, _s, target, _c, { harmful, skill }) => {
            if (harmful && dealsDamage(skill.description)) heal(game, u, hit(game, u, target, 5, 'affliction'));
            return false;
          }, { outgoing: true });
        });
        when(g, u, 'dokiImproved', 3, 3);
      }),
      enemy((g, u, t) => {
        const damage = hit(g, u, t, 20, 'affliction');
        if (effect(g, u, 'dokiImproved')) { heal(g, u, damage); disrupt(g, t, ['ninjutsu', 'bloodline'], u, true); }
      }),
      move('ally', (g, u, t) => trap(g, u, t, 1, (game, source, _t, _c, { harmful, skill }) => {
        if (!harmful || !dealsDamage(skill.description)) return false;
        hit(game, u, source, 5);
        apply(game, source, 'harmStun', 1, true, true);
        return true;
      }, { counter: true })),
      block,
    ],
    'edo-tensei-sakon-(s)': [
      enemy((g, u, t) => {
        if (available(g, u, t)) apply(g, t, 'weakness', 1, 15, true);
        hit(g, u, t, last(g, u, 1) ? 25 : 20);
        hit(g, u, t, 15, 'piercing');
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, last(g, u, 0) ? 'all' : ['physical', 'chakra'], 1);
        hit(g, u, t, 20, 'affliction');
        mark(g, t, u, 'parasiteDemon', 2);
      }, { validTarget: (g, u, t) => !marked(g, t, u, 'parasiteDemon') }),
      self((g, u) => {
        cleanseHarmful(g, u);
        u.shields += 15 * (u.history.length - (u.rashomanUsedAt ?? 0));
        u.rashomanUsedAt = u.history.length + 1;
      }, { cooldownTax: (_g, u) => u.history.length - (u.rashomanUsedAt ?? 0) }),
      block,
    ],
    'edo-tensei-kimimaro-(s)': [
      enemy((g, u, t) => { hit(g, u, t, 25 + 10 * Math.floor((u.boneSpikes ?? 0) / 3)); u.boneSpikes = (u.boneSpikes ?? 0) + 1; }),
      enemies((g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 15 + 5 * Math.floor((u.boneSpikes ?? 0) / 3), 'piercing'));
        u.boneSpikes = (u.boneSpikes ?? 0) + 1;
      }),
      enemy((g, u, target) => allEnemies(g, u).forEach(t => hit(g, u, t, t === target ? 50 : 15, 'piercing')),
        { allow: (_g, u) => u.boneSpikes >= 5 }),
      self((g, u) => { u.shields += 20; apply(g, u, 'boneGuard', 2); }),
    ],
    'white-snake-kabuto-(s)': [
      enemy((g, u, t) => {
        if (u.snakeCoil?.target !== t) u.snakeCoil = { target: t };
        const coil = u.snakeCoil;
        hit(g, u, t, 10, 'affliction');
        recurring(g, u, () => t.hp && u.snakeCoil === coil, () => hit(g, u, t, 10, 'affliction'));
        trap(g, u, t, Infinity, (game, _s, _t, _c, { harmful }) => {
          if (harmful && u.snakeCoil === coil) heal(game, u, 10);
          return false;
        }, { outgoing: true });
      }, { replace: (_g, u) => u.akatsukiArmor?.points ? clayClone : null }),
      enemy((g, u, t) => {
        mark(g, t, u, 'kabutoEdo', 1);
        hit(g, u, t, 25, 'affliction');
        apply(g, t, 'harmStun', 1, true, true);
      }, { replace: (_g, u) => u.akatsukiArmor?.points ? edoTotsuka : null }),
      self((g, u) => {
        u.akatsukiArmor = { points: 50, until: Infinity, origin: skillOrigin(g, u) };
        (u.barriers ??= []).push(u.akatsukiArmor);
        u.snakeCoil = null;
      }, { replace: (_g, u) => u.akatsukiArmor?.points ? flameMask : null }),
      self(guard, { replace: (_g, u) => u.akatsukiArmor?.points ? humanPathCopy : null }),
    ],
    'edo-tensei-yugito-(s)': Object.assign([
      enemy((g, u, t) => { if (available(g, u, t)) stun(g, t, 'non-mental', 1); hit(g, u, t, 15 + 10 * (u.yugitoStreak ?? 0)); }),
      enemy((g, u, t) => { disrupt(g, t, ['taijutsu'], u); hit(g, u, t, 15 + 10 * (u.yugitoStreak ?? 0)); }),
      enemy((g, u, t) => {
        removeDefense(t);
        const damage = hit(g, u, t, 15 + 10 * (u.yugitoStreak ?? 0), 'piercing');
        if (damage && t.hp && t.hp <= 15 && !effect(g, t, 'survival')) defeat(g, t);
      }),
      block,
    ], {
      afterCast(g, u, { harmful }) {
        // Yugito: Rinnegan Awareness keeps her stacks for that turn.
        const kept = !harmful && g.context?.index === 3;
        u.yugitoStreak = harmful ? Math.min(3, (u.yugitoStreak ?? 0) + 1) : kept ? (u.yugitoStreak ?? 0) : 0;
        if (harmful) u.lastYugitoHarm = g.turn;
        if (harmful || kept) u.lastYugitoStreak = g.turn;
      },
      beforeTurn(g, u) {
        if (u.lastYugitoStreak !== g.turn - 2) u.yugitoStreak = 0;
        if (g.turn - (u.lastYugitoHarm ?? (u.side - 2)) >= 6) apply(g, u, 'yugitoCheap', 1);
      },
    }),
    'edo-tensei-yagura-(s)': [
      enemy((g, u, t) => {
        mark(g, t, u, 'waterMirror', 3);
        trap(g, u, t, 3, (game, _s, target, _c, { harmful, skill }) => {
          if (harmful) {
            storeMirror(u, game.context.move, skill);
            apply(game, target, 'weakness', 1, 5, true);
          }
          return false;
        }, { outgoing: true });
      }, { validTarget: (g, u, t) => !marked(g, t, u, 'waterMirror') }),
      enemy((g, u, t) => {
        const limit = last(g, u, 2) ? 2 : 1;
        for (let index = 0; index < limit && u.mirrorStore?.length && t.hp; index++) {
          const [move] = u.mirrorStore.splice(Math.floor(g.random() * u.mirrorStore.length), 1);
          const previous = g.context;
          g.context = { ...previous, classes: move.copiedSkill.classes.toLowerCase() };
          // Effects of the stored skill show under that skill's name (status icons only).
          const before = g.statusContext;
          g.statusContext = { source: u, index: previous.index, name: move.copiedSkill.name };
          try { move.action(g, u, t); } finally { if (before) g.statusContext = before; else delete g.statusContext; }
          g.context = previous;
        }
        mirrorGuard(g, u);
      }, { allow: (_g, u) => Boolean(u.mirrorStore?.length),
        cost: (g, u, costs) => last(g, u, 3) ? ['random'] : costs }),
      enemy((g, u, t) => {
        hit(g, u, t, 30);
        apply(g, t, 'weakness', 1, 5, true);
        const choices = copyMoves(g, t);
        const chosen = choices[Math.floor(g.random() * choices.length)];
        if (chosen) storeMirror(u, chosen);
        mirrorGuard(g, u);
      }),
      block,
    ],
    'edo-tensei-roshi-(s)': Object.assign([
      enemy((g, u, t) => {
        hit(g, u, t, 30, 'affliction');
        const others = allEnemies(g, u).filter(other => other !== t);
        if (others.length) hit(g, u, others[Math.floor(g.random() * others.length)], 10, 'affliction');
      }, { cost: (g, u, base) => effect(g, u, 'magmaDiscount') ? minusRandom(base) : base }),
      self((g, u) => {
        apply(g, u, 'hardGuard', 4, 15);
        trap(g, u, u, 4, (game, source, _t, classes) => {
          if (!classes.includes('mental')) hit(game, u, source, 10, 'affliction');
          return false;
        });
      }),
      self((g, u) => {
        apply(g, u, 'magmaField', 3);
        when(g, u, 'magmaDiscount', 3, 3);
        allEnemies(g, u).forEach(t => when(g, t, 'drainSuppressed', 3, 3));
      }),
      block,
    ], {
      afterCast(g, u) {
        u.fieryBody = (u.fieryBody ?? 1) + 1;
        allEnemies(g, u).forEach(enemy => harm(g, u, enemy, u.fieryBody, 'affliction'));
      },
    }),
    'edo-tensei-fuu-(s)': [
      enemy((g, u, t) => { hit(g, u, t, 15); mark(g, t, u, 'majesticSting', 2); }),
      enemy((g, u, t) => { guard(g, u); hit(g, u, t, 30, 'ignoresGuard'); }),
      enemy((g, u, t) => {
        apply(g, t, 'exposed', 1, true, true);
        hit(g, u, t, 10, 'piercing');
        later(g, u, 1, () => { hit(g, u, t, 10); stun(g, t, 'all', 1); });
      }),
      enemy((g, u, t) => {
        const { index, move } = u.lastCast;
        if (!move?.action || move.fuuRecast) return;
        g.context.bonusDamage = 5;
        // Effects of the recast skill show under that skill's icon (status icons only).
        const before = g.statusContext;
        g.statusContext = { source: u, index, name: u.lastCast.skill?.name };
        try { move.action(g, u, t); } finally { if (before) g.statusContext = before; else delete g.statusContext; }
        u.fuuLocked = { index, until: g.turn + 2 };
      }, {
        // Never itself (a copied Awareness recasting a copied Awareness looped forever).
        fuuRecast: true,
        allow: (_g, u) => Boolean(u.lastCast && u.lastCast.index !== 3 && u.lastCast.move?.action && !u.lastCast.move.fuuRecast),
        // Before Fuu has used a skill there is nothing to recast (and no cost to show).
        cost: (_g, u) => (u.lastCast?.skill?.images ?? []).filter(ref => ref.kind === 'page-energy').map(() => 'random'),
      }),
    ],
    'sennin-kabuto-(s)': Object.assign([
      self((g, u) => {
        u.assimilation = true;
        displayWhile(g, u, u, () => u.assimilation);
      }, { replace: (_g, u) => u.assimilatedMove ?? null }),
      enemies((g, u, targets) => targets.forEach(t => {
        hit(g, u, t, 15, 'piercing');
        const before = g.ticks.length;
        g.ticks = g.ticks.filter(entry => !(entry.source === t && entry.delayedCast));
        if (g.ticks.length < before) stun(g, t, 'non-mental', 1);
        apply(g, t, 'skillTax', 1, 1, true);
      })),
      enemies((g, u, targets) => {
        targets.forEach(t => {
          apply(g, t, 'lightningTax', 1, 1, true);
          apply(g, t, 'cooldownFreeze', 1, true, true);
          apply(g, t, 'delayCast', 1, 1, true);
        });
        when(g, u, 'mysticalPalmWar', 1, 1);
      }, { replace: (g, u) => effect(g, u, 'mysticalPalmWar') ? masteredPalm : null }),
      move('ally', (g, u, t) => {
        equalize(u, t);
        heal(g, t, 15);
        t.cooldown = t.cooldown.map(until => Math.max(0, until - 2));
        when(g, u, 'whiteSnakeBite', 1, 3);
      }, { validTarget: (_g, u, t) => u !== t,
        replace: (g, u) => effect(g, u, 'whiteSnakeBite') ? snakeBite : null }),
    ], { startTurn: (g, u) => {
      if (!u.assimilation) return;
      const slugs = ['jiroubou', 'sakon', 'tayuya', 'kidoumaru', 'kimimaro'];
      const sources = slugs.flatMap(slug => kits[slug].map((move, index) => [slug, move, index]));
      const [slug, move, index] = sources[Math.floor(g.random() * sources.length)];
      const fighter = globalThis.shinobiRoster.roster.find(entry => entry.id === '/chars/' + slug);
      const copiedSkill = fighter.skills[index];
      u.assimilatedMove = { ...move, copiedSkill, preserveCost: true,
        allow: undefined, validTarget: undefined, overrideCooldown: true };
    } }),
    'shinobi-war-tobi-(s)': [
      enemy(statueChains),
      enemies((g, u, targets) => {
        g.chakra[u.side].bloodline += u.storedBloodline ?? 0;
        u.storedBloodline = 0;
        targets.forEach(t => hit(g, u, t, 25));
        if (last(g, u, 0)) {
          targets.forEach(t => statueChains(g, u, t));
          guard(g, u);
        }
      }),
      move('ally', (g, u, t) => {
        u.sixPathsUsed = true;
        apply(g, u, 'sixPathsPartner', Infinity, t);
        apply(g, t, 'sixPathsPartner', Infinity, u);
        apply(g, t, 'manAnimalPower', Infinity, 5);
      }, { allow: (_g, u) => !u.sixPathsUsed, validTarget: (_g, u, t) => u !== t }),
      self((g, u) => {
        u.intangibleActive = true;
        const start = g.turn;
        apply(g, u, 'absoluteGuard', 1);
        recurring(g, u, () => u.intangibleActive, () => {
          if ((g.turn - start) % 4 === 0) apply(g, u, 'absoluteGuard', 1);
        });
      }, { allow: (_g, u) => !u.intangibleActive }),
    ],
    'young-kushina': [
      move('ally', (g, u, t) => {
        when(g, u, 'habanero', 1, 3, t);
        when(g, u, 'stunImmune', 1, 3);
      }, { validTarget: (_g, u, t) => u !== t }),
      enemy((g, u, t) => {
        hit(g, u, t, last(g, u, 2) ? 30 : 20);
        displayNextTurn(g, u);
        protectHabanero(g, u);
      }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'non-mental', 1);
        hit(g, u, t, last(g, u, 1) ? 30 : 10);
        protectHabanero(g, u);
      }),
      block,
    ],
    'young-yahiko-(s)': [
      enemy((g, u, t) => allEnemies(g, u).forEach(target => hit(g, u, target, target === t ? 30 : 20,
        target === t ? 'piercing' : 'normal')), {
        cost: (g, u, costs) => last(g, u, 1) || last(g, u, 2) ? minusRandom(costs) : costs,
      }),
      enemy((g, u, t) => { if (available(g, u, t)) stun(g, t, 'non-mental', 1); hit(g, u, t, 20); }),
      enemy((g, u, t) => {
        disrupt(g, t, ['taijutsu', 'bloodline'], u);
        hit(g, u, t, 20, 'piercing');
        displayNextTurn(g, u);
      }),
      block,
    ],
    'young-nagato-(s)': [
      self((g, u) => {
        u.shields += 20;
        u.dominionUses = (u.dominionUses ?? 0) + 1;
        when(g, u, 'dominion', 1, u.dominionUses);
      }, { cooldownTax: (_g, u) => u.dominionUses ?? 0 }),
      enemy((g, u, t) => {
        if (available(g, u, t)) stun(g, t, 'all', 1);
        hit(g, u, t, effect(g, u, 'dominion') ? 40 : 25);
      }),
      move('ally', (g, u, t) => {
        guard(g, t);
        later(g, u, 1, () => { heal(g, t, 10); cleanseHarmful(g, t); });
      }, { cost: (g, u, costs) => effect(g, u, 'dominion') ? ['random'] : costs }),
      block,
    ],
    'young-konan-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, 20);
        if (available(g, u, t)) apply(g, t, 'ignoreHelpful', 1, true, true);
      }),
      enemy((g, u, t) => { if (available(g, u, t)) stun(g, t, 'all', 1); hit(g, u, t, 40); },
        { cost: (g, u, costs) => effect(g, u, 'paperOrigami') ? ['genjutsu', 'random'] : costs }),
      enemy((g, u, t) => {
        repeat(g, u, 3, () => hit(g, u, t, 10));
        when(g, u, 'paperOrigami', 3, 3);
        when(g, u, 'stunImmune', 3, 3);
        later(g, u, 3, () => changedDamage(g, u, 3, 5));
      }),
      block,
    ],
    'et-mokuton-madara-(s)': Object.assign([
      enemies((g, u, targets) => {
        apply(g, u, 'deepForest', 3);
        repeat(g, u, 3, () => {
          living(g, u.side).forEach(t => { t.shields += 5; });
          targets.forEach(t => hit(g, u, t, 5));
        });
      }, { replace: (g, u) => effect(g, u, 'deepForest') ? sleepingForestPollen : null }),
      enemies((g, u, targets) => {
        const burn = () => targets.forEach(t => hit(g, u, t, 5, 'fixed'));
        burn();
        const stacks = g.recurring.filter(entry => entry.source === u && entry.greatForestFire).length;
        if (effect(g, u, 'deepForest') && stacks < 3) {
          for (const t of targets) displayWhile(g, u, t, () => t.hp > 0);
          g.recurring.push({
            source: u, active: () => targets.some(t => t.hp), run: burn, persistsAfterDefeat: true, greatForestFire: true,
          });
        }
      }),
      enemy((g, u, t) => {
        madaraEntangle(g, u, t);
        when(g, u, 'madaraWoodDragon', 1, 1);
      }, { replace: (g, u) => {
        if (effect(g, u, 'madaraWoodDragon')) return madaraWoodDragon;
        if (effect(g, u, 'deepForest')) return enemies((game, source, targets) => {
          targets.forEach(t => madaraEntangle(game, source, t));
          when(game, source, 'madaraWoodDragon', 1, 1);
        });
        return null;
      } }),
      move('all allies', (g, _u, targets) => targets.forEach(t => apply(g, t, 'madaraWoodClones', 4))),
    ], { afterCast: (g, u) => heal(g, u, u.hp < 50 ? 10 : 5) }),
    'edo-tensei-susanoo-madara-(s)': [
      enemy((g, u, t) => {
        hit(g, u, t, susanooDamage(t, 25), 'piercing');
        buildSusanooDefense(g, u, 10);
      }, replaceWithMountainCutter),
      enemy((g, u, t) => {
        const others = allEnemies(g, u).filter(target => target !== t);
        hit(g, u, t, susanooDamage(t, 15), 'piercing');
        const extra = others[Math.floor(g.random() * others.length)];
        if (extra) hit(g, u, extra, susanooDamage(extra, 15), 'piercing');
        buildSusanooDefense(g, u, 10);
      }, replaceWithMountainCutter),
      enemy((g, u, t) => {
        stun(g, t, 'non-affliction', 1);
        hit(g, u, t, susanooDamage(t, 20));
        buildSusanooDefense(g, u, 10);
      }, replaceWithMountainCutter),
      self((g, u) => {
        hit(g, u, u, 15, 'affliction');
        if (!u.hp) return;
        buildSusanooDefense(g, u, 20);
        u.cooldown = u.cooldown.map(until => until > g.turn ? Math.max(g.turn, until - 2) : until);
      }, replaceWithMountainCutter),
    ],
    'shinobi-war-might-guy-(s)': [
      enemy(effectAction([
        { type: 'damage', amount: 10 },
        { type: 'damage', amount: (g, u) => 10 + guyPower(g, u) },
        { ...nunchukuProtection, when: (g, u) => guyPower(g, u) },
      ])),
      enemy(effectAction([
        { type: 'damage', amount: (g, u) => 40 + guyPower(g, u) },
        { type: 'status', scope: 'self', status: 'guySixthGate', rounds: 2 },
      ]), { replace: (g, u) => effect(g, u, 'guySixthGate') ? morningPeacock : null }),
      enemy((g, u, t) => {
        const power = guyPower(g, u);
        harm(g, u, t, 35 + power, 'piercing');
        stun(g, t, 'all', 1);
        allEnemies(g, u).filter(other => other !== t).forEach(other => harm(g, u, other, 10 + power));
        activateSeventhGate(g, u);
        later(g, u, 3, () => harm(g, u, u, 20, 'affliction')).ignoresStun = true;
      }, { cannotReflect: true }),
      self(effectAction([nunchukuProtection])),
    ],
    'hanzo-of-the-salamander-(s)': [
      enemy((g, u, t) => {
        apply(g, u, 'sickleLink', 2, t);
        afflictionOverTime(g, u, t, 2, 15);
      }),
      move('ally', (g, u, t) => {
        heal(g, t, 15);
        apply(g, t, 'afflictionGuard', 1);
        if (u.ibuse?.health > 0) u.ibuse.health = Math.min(30, u.ibuse.health + 15);
      }),
      self((g, u) => {
        const start = g.turn;
        const ibuse = { health: 30, explode: () => allEnemies(g, u).forEach(t =>
          hit(g, u, t, 15 + 5 * Math.floor((g.turn - start) / 4), 'affliction')) };
        u.ibuse = ibuse;
        const venom = () => allEnemies(g, u).forEach(t => hit(g, u, t, 5, 'affliction'));
        const active = () => u.hp > 0 && ibuse.health > 0;
        for (const t of [u, ...allEnemies(g, u)]) displayWhile(g, u, t, active);
        venom();
        recurring(g, u, () => ibuse.health > 0, venom);
      }, { allow: (_g, u) => !(u.ibuse?.health > 0) }),
      block,
    ],
    '5th-gate-rock-lee': Object.assign([
      enemy((g, u, t) => {
        const canAffect = available(g, u, t);
        hit(g, u, t, 30);
        if (canAffect) apply(g, t, 'exposed', 2, true, true);
        mark(g, t, u, 'skywardKick', 2);
      }, { cost: (g, u, costs) => effect(g, u, 'gateAgilityDiscount') ? minusRandom(costs) : costs }),
      enemy((g, u, t) => {
        const kicked = marked(g, t, u, 'skywardKick');
        // Extends Skyward Kick's effect by 1 turn (or restarts it for 1 turn if it already ended).
        if (kicked && available(g, u, t)) {
          if (effect(g, t, 'exposed')) t.effects.exposed.until += 2;
          else apply(g, t, 'exposed', 1, true, true);
        }
        hit(g, u, t, kicked ? 25 : 20);
        apply(g, u, 'nonAfflictionGuard', 1);
        if (kicked) u.cooldown[1] = g.turn;
      }),
      enemy((g, u, t) => {
        apply(g, u, 'nonAfflictionGuard', 1);
        if (available(g, u, t)) stun(g, t, 'non-mental', 1);
        // Lee remembers the caught enemy himself, so immunity or effect removal can't stop Final Lotus
        // from targeting them next turn; the mark is what players see.
        u.bandageCatchTarget = t;
        mark(g, t, u, 'bandageCatch', 2);
        when(g, u, 'gateFinalLotus', 1, 1);
      }, { allow: (g, u) => last(g, u, 1), replace: (g, u) => window(g, u, 'gateFinalLotus') ? gateFinalLotus : null }),
      self((g, u) => {
        apply(g, u, 'allianceLightningDodge', 1, 1);
        when(g, u, 'gateAgilityDiscount', 1, 1);
      }),
    ], { afterCast: muscleDestruction }),
    'twin-dragons-might-guy': Object.assign([
      // Dragon's Bite
      enemy((g, u, t) => {
        hit(g, u, t, 20);
        apply(g, u, 'hardGuard', 1, 10);
        apply(g, u, 'biteNunchaku', 1, 5);
      }),
      // Dragon's Wings
      self((g, u) => {
        apply(g, u, 'reflectPhysicalChakra', 1);
        apply(g, u, 'wingsNunchaku', 2, 5);
      }),
      // Dragon's Claws
      enemy((g, u, t) => {
        if (available(g, u, t)) stripGuards(t);
        hit(g, u, t, 20);
        if (t.hp) hit(g, u, t, 20);
        stun(g, t, 'all', 1);
        apply(g, u, 'clawsNunchaku', 1, 10);
      }),
      // Dragon's Tail
      block,
    ], { afterCast: twinDragonsNunchaku }),
    'edo-tensei-sharingan-madara-(s)': Object.assign([
      // One Shinobi Army (then Battlefield Assassinate for the rest of the game)
      enemies((g, u) => {
        u.oneShinobiArmy = true;
        displayWhile(g, u, u, () => u.oneShinobiArmy);
        armyStrike(g, u);
        g.recurring.push({ source: u, active: () => true, run: () => armyStrike(g, u) });
      }, { replace: (g, u) => u.oneShinobiArmy ? battlefieldAssassinate : null }),
      // Spinning Staff Smash
      self((g, u) => {
        apply(g, u, 'staffSmash', 2);
        apply(g, u, 'stunImmune', 2);
        atEndOfTurn(g, u, 2, () => living(g, 1 - u.side).forEach(t => hit(g, u, t, 15, 'piercing')));
      }),
      // Majestic Destroyer Flame: 10 more damage and 1 more random chakra for each dead ally.
      enemies((g, u, targets) => {
        const dead = deadAllies(g, u);
        targets.forEach(t => hit(g, u, t, 15 + 10 * dead, 'affliction'));
      }, { cost: (g, u, costs) => [...costs, ...Array(deadAllies(g, u)).fill('random')] }),
      battlefieldGenjutsu,
    ], {
      // One Shinobi Army: 5 unpierceable damage reduction (+5 per fallen ally, twice at most) and 10% dodge;
      // Spinning Staff Smash: 30% dodge.
      damageReduction: (g, u) => u.oneShinobiArmy ? 5 + 5 * armyGrowth(g, u) : 0,
      dodgeChance: (g, u) => (u.oneShinobiArmy ? .1 : 0) + (effect(g, u, 'staffSmash') ? .3 : 0),
    }),
    'edo-tensei-rinnegan-madara-(s)': Object.assign([
      // Madara Preta Path: for 1 turn he ignores enemy skills that cost bloodline or ninjutsu chakra.
      enemy((g, u, t) => {
        hit(g, u, t, 30);
        trap(g, u, u, 1, game => {
          if (game.context?.costs?.some(type => type === 'bloodline' || type === 'ninjutsu')) {
            (game.context.nullify ??= new Set()).add(u);
            game.log.push(`${u.fighter.name} ignored ${game.context.name}.`);
          }
        }, { repeatCounter: true });
        apply(g, u, 'pretaPath', 1);
      }),
      // Madara Human Path: 10 affliction damage, then the enemy's non-damage effects are nullified for 1 turn.
      enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        harm(g, u, t, 10, 'affliction');
        apply(g, t, 'daruiSoulNullification', 1, true, true);
        apply(g, t, 'humanPathSiphon', 1, u, true);
      }),
      heavenConcealed,
      // Edo Tensei Rinnegan: removes (doesn't steal) 1 bloodline, genjutsu or ninjutsu chakra.
      enemy((g, u, t) => {
        if (available(g, u, t)) disrupt(g, t, ['bloodline', 'genjutsu', 'ninjutsu'], u);
        apply(g, u, 'rinneganGuard', 2);
      }),
    ], { afterCast: secondMeteor }),
    // Until the Serpent comes back out of the ally it hid in, its skill bar shows only its first skill (kito).
    'eight-headed-serpent-(s)': Object.assign([
      // Eight-Headed Serpent Unleashed (after the Serpent is back: Giant Serpent Regeneration)
      move('ally', (g, u, t) => {
        // Invisible and unremovable: it is a note on the ally, not a status.
        t.revivesAs = { id: serpentId, hp: u.hp, bonusChakra: true, state: { serpentReturned: true, noRevive: true } };
        u.noRevive = true;
        g.log.push(`${u.fighter.name} vanished.`);
        defeat(g, u);
      }, { validTarget: (_g, u, t) => t !== u && t.hp > 0, replace: (_g, u) => (u.serpentReturned ? giantSerpentRegeneration : null) }),
      // Serpent Strangle (Control)
      enemy((g, u, t) => {
        // Control: a stun or defeat at any point (on either side's turn) ends it.
        const strangle = { over: false };
        const going = () => {
          if (!u.hp || effect(g, u, 'stun')?.length || !t.hp) strangle.over = true;
          return !strangle.over;
        };
        for (let step = 1; step <= 3; step++) {
          g.ticks.push({ turn: g.turn + step, source: u, context: g.context, ignoresStun: true, resolveWhileDefeated: true,
            shouldContinue: () => !strangle.over, action: going });
        }
        if (available(g, u, t)) stun(g, t, 'non-mental', 1);
        tick(g, u, 2, () => { if (available(g, u, t)) stun(g, t, 'non-mental', 1); }, going);
        const steal = atEndOfTurn(g, u, 2, () => stealRandomChakra(g, u, t));
        steal.shouldContinue = going;
      }, { allow: serpentBack }),
      // Giant Serpent Strike (Instant)
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        if (targetable) destroyDestructibleDefense(g, t);
        hit(g, u, t, 20);
        if (!targetable || !t.hp) return;
        afflictionOverTime(g, u, t, 3, 5);
        const drain = atEndOfTurn(g, u, 3, () => { if (t.hp) disrupt(g, t, chakraTypes, u); });
        drain.ignoresStun = true;
        drain.resolveWhileDefeated = true;
      }, { allow: serpentBack }),
      // Orochimaru's Resurrection (while Orochimaru (S) is alive: Resurrected Kusanagi)
      move('ally', (g, u, t) => {
        if (t.hp || t.noRevive) return;
        transform(g, t, orochimaruSId, 30, { portraitKind: 'serpent-resurrection' });
        // kito: the revived Orochimaru (S) is invulnerable (Untargetable) for 1 turn, through the enemy's next turn.
        apply(g, t, 'invulnerable', 1);
        g.log.push(`${u.fighter.name} brought back Orochimaru (S).`);
      }, {
        allowDefeated: true,
        allow: (g, u) => serpentBack(g, u) && !orochimaruSAlive(g, u),
        validTarget: (_g, _u, t) => !t.hp && !t.noRevive,
        replace: (g, u) => (orochimaruSAlive(g, u) ? resurrectedKusanagi : null),
      }),
    ], { slots: (g, u) => (serpentBack(g, u) ? 4 : 1) }),
    'white-snake-orochimaru-(s)': Object.assign([
      // White Snake Bite
      enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 25);
        heal(g, u, 25);
        if (targetable) addNeurotoxin(g, u, t, 2);
      }),
      // White Serpent Assault (Action: 2 turns)
      enemies((g, u, targets) => {
        repeat(g, u, 2, () => {
          for (const t of allEnemies(g, u).filter(enemy => targets.includes(enemy))) {
            hit(g, u, t, 5);
            if (t.hp && neurotoxin(t)) hit(g, u, t, 5 * neurotoxin(t), 'affliction');
          }
        }, () => u.hp > 0);
      }),
      // Living Corpse Reanimation (or, after a body was taken, one of that body's skills)
      enemy(livingCorpse, { replace: (_g, u) => u.stolenMove ?? null }),
      // Snake Shield (invisible)
      self((g, u) => {
        hidden(g, u, 'snakeShield', 1);
        (u.barriers ??= []).push({ points: 20, until: g.turn + 1,
          onBreak: () => allEnemies(g, u).forEach(t => addNeurotoxin(g, u, t, 1)) });
      }),
    ], {
      // Toxic Blood: once per enemy skill that takes his health, its user gains 1 Neurotoxin stack.
      onHealthLost(g, u, attacker) {
        const key = `${g.turn}:${attacker.side}:${attacker.slot}:${g.context.index}`;
        if (u.toxicBloodSeen === key) return;
        u.toxicBloodSeen = key;
        addNeurotoxin(g, u, attacker, 1);
      },
      beforeTurn(g, u) { if (u.stolenBody) rollStolenSkill(g, u); },
    }),
    // Shukaku starts with only The Shukaku Unleashed (free) and The Shukaku Sealed (1 random), like Kurama; The Shukaku Unleashed swaps
    // in the four skills below. Sand Buckshot and Shukaku Tailed Beast Bomb delay the enemy's new harmful skills, Drilling Air Bullet
    // cancels the skills they already delayed, Shukaku Tail Defense is 35 damage reduction that wears down by 5 with
    // each new non-affliction harmful skill used on him (it ends at 0) and hits back every 3 turns, and the bomb
    // swaps to Grand Sand Mausoleum Seal (skill 5, its own cooldown) for 2 turns, which banishes one enemy.
    'shukaku': (() => {
      const delay = (g, u, t, turns) => apply(g, t, 'delayCast', 1, turns, true);
      const cancelDelayed = (g, t) => {
        g.ticks = g.ticks.filter(entry => !(entry.source === t && entry.delayedCast));
      };
      const tailActive = (g, u) => Boolean(u.hp && u.shukakuTail?.points > 0);
      const endTail = (g, u) => {
        delete u.shukakuTail;
        delete u.effects.shukakuTail;
        g.log.push(`${u.fighter.name}'s Shukaku Tail Defense crumbled.`);
      };
      // Every 3 turns of Shukaku's (counted from the turn he used it), a random enemy takes the current reduction as damage.
      const tailStrike = (g, u, tail) => {
        if (u.shukakuTail !== tail || (g.turn - tail.start) % 6 !== 0) return;
        const enemies = living(g, 1 - u.side);
        const open = enemies.filter(t => !effect(g, t, 'invulnerable'));
        const pool = open.length ? open : enemies;
        const t = pool[Math.floor(g.random() * pool.length)];
        if (!t) return;
        const context = g.context;
        g.context = { source: u, classes: 'physical, instant, melee', name: 'Shukaku Tail Defense', index: 3, delayed: true };
        try { credited(g, { side: u.side, slot: u.slot, index: 3, name: 'Shukaku Tail Defense' }, () => hit(g, u, t, tail.points)); }
        finally { g.context = context; }
      };
      const grandSandMausoleumSeal = enemy((g, u, t) => {
        const rounds = 2;
        const until = g.turn + rounds * 2 - 1;
        apply(g, t, 'forgotten', rounds, true, true);
        if (t.hp && !(t.effects.forgotten?.until >= until)) t.effects.forgotten = { until, value: true };
        g.log.push(`${t.fighter.name} was sealed away in a sand tomb.`);
      }, { catalogIndex: 6, cooldownSlot: 4, cannotReflect: true });
      const silenced = g => Boolean(g.context?.noEffects);
      // Before The Shukaku Unleashed his slots hold his two own skills (slots 3 and 4 are hidden); after it, each slot
      // holds its alternate (a replacement of its own, like the bomb's Grand Sand Mausoleum Seal, still applies).
      const swap = (base, alternate) => ({ ...base,
        replace: (g, u) => u.shukakuUnleashed ? (alternate.replace?.(g, u) ?? alternate) : null });
      const locked = self(() => {}, { allow: () => false });
      // The Shukaku Sealed
      const sealed = move('ally', (g, u, t) => {
        if (silenced(g)) return;
        // Invisible and unremovable: it is a note on the host, not a status.
        t.shukakuHost = true;
        t.shields += 80;
        apply(g, t, 'shukakuSealed', Infinity);
        u.noRevive = true;
        g.log.push(`${u.fighter.name} was sealed inside ${t.fighter.name}.`);
        defeat(g, u);
      }, { validTarget: (_g, u, t) => canHostBeast(u, t) });
      // The Shukaku Unleashed
      const unleash = self((g, u) => {
        if (silenced(g)) return;
        u.shukakuUnleashed = true;
        u.beastUnleashed = true;
        u.shukakuUnleashedTurn = g.turn;
        apply(g, u, 'shukakuUnleashed', Infinity);
        g.log.push(`${u.fighter.name} joined the battlefield.`);
      });
      const buckshot = enemy((g, u, t) => {
        const canApply = available(g, u, t);
        hit(g, u, t, 15, 'piercing');
        if (canApply) delay(g, u, t, 1);
        for (const other of allEnemies(g, u).filter(enemy => enemy !== t)) hit(g, u, other, 5, 'piercing');
      }, { catalogIndex: 2 });
      const drillingAirBullet = enemy((g, u, t) => {
        const canApply = available(g, u, t);
        hit(g, u, t, 35, 'piercing');
        if (canApply) cancelDelayed(g, t);
      }, { catalogIndex: 3 });
      return Object.assign([
        // The Shukaku Unleashed, then Sand Buckshot
        swap(unleash, buckshot),
        // The Shukaku Sealed, then Drilling Air Bullet
        swap(sealed, drillingAirBullet),
        // Shukaku Tailed Beast Bomb: Grand Sand Mausoleum Seal takes its place for Shukaku's next 2 turns.
        swap(locked, enemies((g, u, targets) => {
          for (const t of targets) {
            const canApply = available(g, u, t);
            hit(g, u, t, 20);
            if (canApply) delay(g, u, t, 2);
          }
          when(g, u, 'shukakuSeal', 1, 2);
        }, { catalogIndex: 4, replace: (g, u) => window(g, u, 'shukakuSeal') ? grandSandMausoleumSeal : null })),
        // Shukaku Tail Defense: refreshes to 35 if used while active (the 3-turn count keeps going).
        swap(locked, self((g, u) => {
          if (tailActive(g, u)) {
            u.shukakuTail.points = 35;
            return;
          }
          const tail = { points: 35, start: g.turn };
          u.shukakuTail = tail;
          const entry = { value: true, origin: { side: u.side, slot: u.slot, index: 3, name: 'Shukaku Tail Defense', harmful: false } };
          Object.defineProperty(entry, 'until', { enumerable: true, configurable: true,
            get: () => u.shukakuTail === tail && tail.points > 0 ? Infinity : -1 });
          Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true,
            get: () => [`${tail.points} points of damage reduction.`] });
          u.effects.shukakuTail = entry;
          recurring(g, u, () => u.shukakuTail === tail, () => tailStrike(g, u, tail));
        }, { catalogIndex: 5 })),
      ], {
        // How many skill boxes Shukaku has in battle: his own two, or his four alternates.
        slots: (_g, u) => u.shukakuUnleashed ? 4 : 2,
        // After The Shukaku Unleashed: 5 destructible defense every time he uses a new skill (not the turn he unleashes).
        afterCast(g, u) {
          if (u.shukakuUnleashed && u.hp && u.shukakuUnleashedTurn !== g.turn) u.shields += 5;
        },
        // The Shukaku Sealed: the host gets 1 extra random chakra and 5 destructible defense every turn.
        hostBeforeTurn(g, host) {
          gainChakra(g, host.side);
          host.shields += 5;
        },
        damageReduction: (g, u) => tailActive(g, u) ? u.shukakuTail.points : 0,
        // Each new non-affliction harmful skill used on Shukaku lowers the reduction by 5; at 0 it ends.
        afterReceivingHarmfulSkill(g, u) {
          if (!tailActive(g, u) || String(g.context?.classes ?? '').includes('affliction')) return;
          u.shukakuTail.points = Math.max(0, u.shukakuTail.points - 5);
          if (!u.shukakuTail.points) endTail(g, u);
        },
      });
    })(),
    // Matatabi starts with only The Matatabi Unleashed (free) and The Matatabi Sealed (1 random), like Kurama and Shukaku. The Matatabi
    // Unleashed gives her permanent 15 unpierceable damage reduction and swaps in Matatabi Fire, Matatabi Claw and
    // Matatabi Tailed Beast Bomb, and itself moves to her 4th box: used again, it gives 1 ninjutsu or bloodline chakra
    // (no chakra cost, cooldown 4, as Matatabi Two Tails did before it was removed).
    // Fire and Claw each grow by 5 damage per use (Claw at most once per turn), or by 15 when used on
    // an enemy marked by Matatabi Tailed Beast Bomb (4 turns).
    'matatabi': (() => {
      const silenced = g => Boolean(g.context?.noEffects);
      const freed = (_g, u) => Boolean(u.matatabiTails);
      const growth = (g, u, t) => marked(g, t, u, 'matatabiBomb') ? 15 : 5;
      // Her tails are free: 15 unpierceable damage reduction (damageReduction below) and her other skills.
      const freeTails = (u, index, name) => {
        u.matatabiTails = true;
        const entry = { until: Infinity, value: true, origin: { side: u.side, slot: u.slot, index, name, harmful: false } };
        Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true, get: () => [
          '15 points of unpierceable damage reduction.',
          ...(u.matatabiFire ? [`Matatabi Fire deals ${u.matatabiFire} more damage.`] : []),
          ...(u.matatabiClaw ? [`Matatabi Claw deals ${u.matatabiClaw} more damage.`] : []),
        ] });
        u.effects.matatabiTails = entry;
      };
      const swap = (base, alternate) => ({ ...base, replace: (_g, u) => u.matatabiUnleashed ? alternate : null });
      const locked = self(() => {}, { allow: () => false });
      // The Matatabi Sealed
      const sealed = move('ally', (g, u, t) => {
        if (silenced(g)) return;
        // Invisible and unremovable: it is a note on the host, not a status.
        t.matatabiHost = true;
        t.shields += 50;
        apply(g, t, 'matatabiSealed', Infinity);
        u.noRevive = true;
        g.log.push(`${u.fighter.name} was sealed inside ${t.fighter.name}.`);
        defeat(g, u);
      }, { validTarget: (_g, u, t) => canHostBeast(u, t) });
      // The Matatabi Unleashed: the first use unleashes her; after that it gives 1 ninjutsu or bloodline chakra.
      const unleash = self((g, u) => {
        if (u.matatabiUnleashed) {
          const type = g.random() < .5 ? 'ninjutsu' : 'bloodline';
          g.chakra[u.side][type]++;
          g.log.push(`${u.fighter.name} gained 1 ${type} chakra.`);
          return;
        }
        if (silenced(g)) return;
        u.matatabiUnleashed = true;
        u.beastUnleashed = true;
        freeTails(u, 0, 'The Matatabi Unleashed');
        g.log.push(`${u.fighter.name} joined the battlefield.`);
      }, {
        catalogIndex: 0,
        cooldownTax: (_g, u) => u.matatabiUnleashed ? 4 : 0,
      });
      const fire = enemy((g, u, t) => {
        const canApply = available(g, u, t);
        const grow = growth(g, u, t);
        hit(g, u, t, 25 + (u.matatabiFire ?? 0), 'affliction');
        if (canApply) apply(g, t, 'weakness', 1, (effect(g, t, 'weakness') || 0) + 10, true);
        u.matatabiFire = (u.matatabiFire ?? 0) + grow;
      }, { allow: freed, catalogIndex: 2 });
      const claw = enemy((g, u, t) => {
        const grow = growth(g, u, t);
        const bonus = u.matatabiClaw ?? 0;
        hit(g, u, t, 15 + bonus, 'piercing');
        for (const other of allEnemies(g, u).filter(enemy => enemy !== t)) hit(g, u, other, 5 + bonus, 'piercing');
        if (u.matatabiClawTurn !== g.turn) {
          u.matatabiClaw = bonus + grow;
          u.matatabiClawTurn = g.turn;
        }
      }, { allow: freed, catalogIndex: 3 });
      // Matatabi Tailed Beast Bomb: the mark doesn't stack; using it again restarts the 4 turns.
      const bomb = enemy((g, u, t) => {
        const canApply = available(g, u, t);
        hit(g, u, t, 40);
        if (canApply) mark(g, t, u, 'matatabiBomb', 4);
      }, { allow: freed, catalogIndex: 4 });
      return Object.assign([
        // The Matatabi Unleashed, then Matatabi Fire
        swap(unleash, fire),
        // The Matatabi Sealed, then Matatabi Claw
        swap(sealed, claw),
        swap(locked, bomb),
        // Hidden, then The Matatabi Unleashed's second use
        swap(locked, unleash),
      ], {
        // How many skill boxes Matatabi has in battle: her own two, or Fire, Claw, the bomb and The Matatabi Unleashed.
        slots: (_g, u) => u.matatabiUnleashed ? 4 : 2,
        damageReduction: (_g, u) => u.matatabiTails ? 15 : 0,
        // The Matatabi Sealed: the host gets 1 extra random chakra every turn (its 15 unpierceable damage reduction is
        // in harm in combat.js).
        hostBeforeTurn(g, host) {
          gainChakra(g, host.side);
        },
      });
    })(),
    'isobu': beastForms('/chars/isobu', Object.assign([
      enemy((g, u, target) => {
        const rounds = last(g, u, 1) ? 3 : 2;
        apply(g, u, 'isobuRazorShell', rounds, 20);
        repeat(g, u, rounds, () => hit(g, u, target, 20));
      }),
      move('two enemies', (g, u, targets) => {
        for (const [index, target] of targets.entries()) {
          if (!target?.hp) continue;
          const canStun = available(g, u, target) && !effect(g, target, 'stunImmune') &&
            !effect(g, target, 'chirikuRage') && !effect(g, target, 'guySeventhGate');
          hit(g, u, target, 20, 'affliction');
          if (canStun) {
            const key = index === 0 ? 'harmStun' : 'supportStun';
            const previous = target.effects[key];
            apply(g, target, key, 1, true, true);
            if (target.effects[key] !== previous) {
              target.effects[key].lines = [index === 0 ? 'Harmful skills are stunned.' : 'Helpful skills are stunned.'];
            }
          }
        }
      }, { cost: (g, u, costs) => last(g, u, 0) ? minusRandom(costs) : costs }),
      enemy((g, u, target) => {
        if (g.context?.noEffects) return;
        const layer = { points: 20, until: g.turn + 3, shown: true };
        (u.barriers ??= []).push(layer);
        if (available(g, u, target)) mark(g, target, u, 'isobuTailedBeastBomb', 2);
        later(g, u, 1, () => {
          if (u.barriers.includes(layer)) layer.points += 20;
        }).ignoresStun = true;
        later(g, u, 2, () => {
          if (target.marks.get(u)?.isobuTailedBeastBomb === layer.until && layer.points && u.barriers.includes(layer)) {
            hit(g, u, target, layer.points);
          }
        }).ignoresStun = true;
      }),
      self((g, u) => {
        if (g.context?.noEffects) return;
        const layer = { points: 25, until: g.turn + 1, shown: true };
        (u.barriers ??= []).push(layer);
        apply(g, u, 'isobuThreeTailedDefense', 1);
        for (const enemy of living(g, 1 - u.side)) {
          if (available(g, u, enemy)) apply(g, enemy, 'monsterTaunt', 1, u, true);
        }
        later(g, u, 1, () => {
          if (layer.points && u.barriers.includes(layer)) heal(g, u, layer.points);
        }).ignoresStun = true;
      }),
    ], {
      afterReceivingHarmfulSkill(g, u, attacker) {
        if (u.hp && effect(g, u, 'isobuRazorShell')) {
          strikeAs(g, u, 'Spinning Razor Shell', 0, 'physical, melee, action', () => hit(g, u, attacker, 20));
        }
      },
    })),
    'son-goku': beastForms('/chars/son-goku', (() => {
      const flowerFruit = enemy((g, u, target) => {
        const canMark = available(g, u, target);
        afflictionOverTime(g, u, target, 2, 10);
        if (canMark) apply(g, target, 'sonGokuFlowerFruit', 2, game => {
          if (u.hp) strikeAs(game, u, 'Flower-Fruit Mountain', 4, 'affliction, ranged, instant',
            () => hit(game, u, target, 15, 'affliction'));
        }, true);
      }, { catalogIndex: 4, sonGokuSwap: true });
      const monkeyBite = enemy((g, u, target) => {
        const canStun = available(g, u, target);
        hit(g, u, target, 25);
        if (canStun) stun(g, target, ['physical', 'affliction'], 2);
      }, { sonGokuSwap: true, replace: (_g, u) => u.sonGokuFlowerFruitNext ? flowerFruit : null });
      return Object.assign([
        enemy((g, u, target) => {
          const canMark = available(g, u, target);
          hit(g, u, target, 20, 'affliction');
          if (canMark) mark(g, target, u, 'sonGokuFlameMark', 2);
        }),
        monkeyBite,
        enemy((g, u, target) => {
          const canStun = available(g, u, target);
          hit(g, u, target, 20);
          if (canStun) stun(g, target, 'non-affliction', 2);
        }),
        move('ally', (g, u, ally) => {
          const stacks = (effect(g, ally, 'sonGokuFourTails')?.stacks ?? 0) + 1;
          const buff = { stacks, strike(game, target) {
            if (!u.hp) return;
            strikeAs(game, u, 'Son Goku Four Tails', 3, 'affliction, instant', () => {
              afflictionOverTime(game, u, target, 2, 5 * stacks);
            });
          } };
          apply(g, ally, 'sonGokuFourTails', Infinity, buff);
          if (effect(g, ally, 'sonGokuFourTails') === buff) {
            ally.effects.sonGokuFourTails.lines = [`${stacks} stack${stacks === 1 ? '' : 's'}. New harmful skills apply ${5 * stacks} affliction damage per turn for 2 turns.`];
          }
        }),
      ], {
        afterCast(g, u) {
          if (g.context.move?.sonGokuSwap) u.sonGokuFlowerFruitNext = !u.sonGokuFlowerFruitNext;
        },
        onSkillDamage(g, u, target) {
          if (g.context.sonGokuFlameBurn || u.sonGokuFlameTurn === g.turn ||
              !marked(g, target, u, 'sonGokuFlameMark')) return;
          u.sonGokuFlameTurn = g.turn;
          strikeAs(g, u, 'Green Monkey Flame', 0, 'affliction, ranged, instant', () => {
            g.context.sonGokuFlameBurn = true;
            afflictionOverTime(g, u, target, 2, 5);
          });
        },
      });
    })()),
    // Kokuo: Breaking Horns and Steam Headbutt grow stronger when used two turns in a row; the Tailed Beast Bomb
    // has a cheap area follow-up the next turn; each Five Tails adds 4 affliction to every enemy per new skill.
    'kokuo': beastForms('/chars/kokuo', (() => {
      const bombFollowUp = enemies((g, u, targets) => {
        for (const target of targets) hit(g, u, target, 15, 'affliction');
      }, { catalogIndex: 2, cost: () => ['ninjutsu'] });
      return Object.assign([
        enemy((g, u, target) => {
          const canFear = available(g, u, target);
          const again = last(g, u, 0);
          hit(g, u, target, 30, 'piercing');
          if (!canFear || !target.hp) return;
          apply(g, target, 'kokuoFear', 1, u, true);
          const fear = effect(g, target, 'kokuoFear');
          if (fear === u) (target.cannotTarget ??= []).push({
            target: u, active: game => u.hp > 0 && effect(game, target, 'kokuoFear') === u,
          });
          if (again) apply(g, target, 'ignoreHelpful', 1, true, true);
        }),
        enemy((g, u, target) => {
          const again = last(g, u, 1);
          for (const ally of again ? living(g, u.side) : [u]) {
            apply(g, ally, 'kokuoSteam', 1);
            apply(g, ally, 'stunImmune', 1);
          }
          hit(g, u, target, 20);
          for (const foe of allEnemies(g, u)) hit(g, u, foe, 10, 'affliction');
        }),
        enemy((g, u, target) => {
          hit(g, u, target, 20);
          for (const foe of allEnemies(g, u)) hit(g, u, foe, 15, 'affliction');
          u.kokuoBombFollowUp = g.turn + 2;
          apply(g, u, 'kokuoBombFollowUp', 2);
        }, { replace: (g, u) => u.kokuoBombFollowUp === g.turn ? bombFollowUp : null }),
        self((g, u) => {
          if (g.context?.noEffects) return;
          (u.barriers ??= []).push({ points: 10, until: Infinity, shown: true });
          u.kokuoFiveTails = (u.kokuoFiveTails ?? 0) + 1;
          apply(g, u, 'kokuoFiveTails', Infinity, u.kokuoFiveTails);
          if (u.effects.kokuoFiveTails) {
            const stacks = u.kokuoFiveTails;
            u.effects.kokuoFiveTails.lines = [`${stacks} stack${stacks === 1 ? '' : 's'}. Each new enemy skill used on Kokuo gives him ${4 * stacks} destructible defense and deals ${4 * stacks} affliction damage to that enemy and ${2 * stacks} to the others.`];
          }
        }),
      ], {
        // Kokuo Five Tails: each new enemy skill used on Kokuo gives him 4 destructible defense and
        // deals 4 affliction damage to that enemy and 2 to the other enemies, per stack.
        afterReceivingHarmfulSkill(g, u, attacker) {
          const stacks = u.kokuoFiveTails ?? 0;
          if (!u.hp || stacks <= 0 || !effect(g, u, 'kokuoFiveTails')) return;
          (u.barriers ??= []).push({ points: 4 * stacks, until: Infinity, shown: true });
          strikeAs(g, u, 'Kokuo Five Tails', 3, 'affliction, instant', () => {
            for (const foe of living(g, 1 - u.side)) hit(g, u, foe, (foe === attacker ? 4 : 2) * stacks, 'affliction');
          });
        },
      });
    })()),
    // Saiken: Slug Goo weakens the enemy team's physical and affliction skills and makes affliction-only skills hit
    // them harder; Wisdom Wolf Decay drains enemies in Slug Goo; the Tailed Beast Bomb adds permanent stacking
    // affliction weakness; Six Tails (Control) heals and gives damage reduction until Saiken is stunned.
    'saiken': beastForms('/chars/saiken', (() => {
      // Is Saiken stunned in a way that stops Six Tails (a Chakra, Control skill)?
      const sixTailsStunned = (g, u) => {
        if (!u.hp) return true;
        if (effect(g, u, 'stunImmune')) return false;
        const classes = ['chakra', 'control'];
        return (effect(g, u, 'stun') ?? []).some(type => type === 'all' ||
          (type.startsWith('non-') ? !classes.includes(type.slice(4)) : classes.includes(type)));
      };
      const sixTailsActive = (g, u) => {
        if (!effect(g, u, 'saikenSixTails')) return false;
        if (!sixTailsStunned(g, u)) return true;
        delete u.effects.saikenSixTails;
        g.log.push('Saiken Six Tails ended.');
        return false;
      };
      return Object.assign([
        enemies((g, u, targets) => {
          for (const t of targets) {
            if (!available(g, u, t)) continue;
            apply(g, t, 'saikenGoo', 3, u, true);
            repeat(g, u, 3, () => hit(g, u, t, 5), () => Boolean(effect(g, t, 'saikenGoo')));
          }
        }),
        enemies((g, u, targets) => {
          let drained = 0;
          for (const t of targets) {
            const gooed = Boolean(effect(g, t, 'saikenGoo'));
            const dealt = hit(g, u, t, 20, 'afflictionIgnoresGuard');
            if (gooed) drained += dealt;
          }
          if (drained > 0) heal(g, u, Math.round(drained / 2));
        }),
        enemies((g, u, targets) => {
          for (const t of targets) {
            const targetable = available(g, u, t);
            hit(g, u, t, 25);
            if (!targetable || !t.hp) continue;
            t.saikenBomb = (t.saikenBomb ?? 0) + 1;
            apply(g, t, 'saikenBomb', Infinity, t.saikenBomb, true);
            if (t.effects.saikenBomb) t.effects.saikenBomb.lines =
              [`Takes ${3 * t.saikenBomb} additional damage from affliction-only skills.`];
          }
        }),
        self((g, u) => {
          apply(g, u, 'saikenSixTails', 4);
          const healMissing = () => heal(g, u, Math.round(((u.hpCap ?? 100) - u.hp) * .25));
          repeat(g, u, 4, healMissing, () => sixTailsActive(g, u));
        }),
      ], {
        // Saiken Six Tails: 10 damage reduction that piercing damage doesn't get past.
        damageReduction: (g, u) => sixTailsActive(g, u) ? 10 : 0,
      });
    })()),
    // Chomei: Spear Attack Shining Horn makes its target ignore helpful effects and paralyzes their cooldowns;
    // Cocoon stuns Chomei to heal and gain chakra while ignoring physical, affliction and mental skills, until an
    // enemy chakra skill breaks it; the Tailed Beast Bomb adds permanent stacking cooldown; Seven Tails (Control)
    // makes Chomei invulnerable to enemy ranged skills and repeats the Spear every 2 turns until he is stunned.
    'chomei': beastForms('/chars/chomei', (() => {
      const cocoonGuard = ['physical', 'affliction', 'mental'];
      const shiningHorn = (g, u, target) => {
        const canApply = available(g, u, target);
        hit(g, u, target, 25);
        if (!canApply || !target.hp) return;
        apply(g, target, 'ignoreHelpful', 1, true, true);
        apply(g, target, 'cooldownFreeze', 1, true, true);
      };
      // Chomei's stuns, leaving out the one his own Cocoon put on him while it lasts.
      const outsideStuns = (g, u) => {
        const types = [...(effect(g, u, 'stun') ?? [])];
        if (effect(g, u, 'chomeiCocoon')) {
          const own = types.indexOf('all');
          if (own >= 0) types.splice(own, 1);
        }
        return types;
      };
      // Is Chomei stunned in a way that stops Seven Tails (a Physical, Melee, Control skill)?
      const sevenTailsStunned = (g, u) => {
        if (!u.hp) return true;
        if (effect(g, u, 'stunImmune')) return false;
        const classes = ['physical', 'melee', 'control'];
        return outsideStuns(g, u).some(type => type === 'all' ||
          (type.startsWith('non-') ? !classes.includes(type.slice(4)) : classes.includes(type)));
      };
      const sevenTailsActive = (g, u) => {
        if (!effect(g, u, 'chomeiSevenTails')) return false;
        if (!sevenTailsStunned(g, u)) return true;
        delete u.effects.chomeiSevenTails;
        g.log.push('Chomei Seven Tails ended.');
        return false;
      };
      // Seven Tails' effect: 1 turn of invulnerability to enemy ranged skills and a Spear on the lowest HP enemy.
      const sevenTailsStrike = (g, u) => {
        apply(g, u, 'chomeiRangedGuard', 1);
        strikeAs(g, u, 'Spear Attack Shining Horn', 0, 'physical, melee, instant', () => {
          const foes = living(g, 1 - u.side);
          const open = foes.filter(foe => available(g, u, foe));
          const target = (open.length ? open : foes).reduce((low, foe) => !low || foe.hp < low.hp ? foe : low, null);
          if (target) shiningHorn(g, u, target);
        });
      };
      const bombCooldown = (g, u, t, amount) => {
        const stacks = (effect(g, t, 'chomeiBomb') || 0) + amount;
        apply(g, t, 'chomeiBomb', Infinity, stacks, true);
        if (t.effects.chomeiBomb?.value === stacks) {
          t.effects.chomeiBomb.lines = [`Skills have ${stacks} more turn${stacks === 1 ? '' : 's'} of cooldown.`];
        }
      };
      const empoweredBomb = enemy((g, u, t) => {
        const targetable = available(g, u, t);
        hit(g, u, t, 40, 'piercing');
        if (targetable && t.hp) bombCooldown(g, u, t, 2);
      }, { catalogIndex: 2 });
      const endCocoon = (g, u) => {
        delete u.effects.chomeiCocoon;
        const stun = u.effects.stun;
        if (Array.isArray(stun?.value)) {
          const own = stun.value.indexOf('all');
          if (own >= 0) stun.value = stun.value.filter((_, position) => position !== own);
          if (!stun.value.length) delete u.effects.stun;
        }
        g.log.push('Chomei\'s Cocoon ended.');
      };
      return Object.assign([
        enemy(shiningHorn),
        self((g, u) => {
          if (g.context?.noEffects) return;
          apply(g, u, 'stun', 2, (effect(g, u, 'stun') ?? []).concat('all'));
          apply(g, u, 'chomeiCocoon', 2);
          const recover = () => {
            if (!u.hp || !effect(g, u, 'chomeiCocoon')) return;
            heal(g, u, 25);
            gainChakra(g, u.side);
          };
          recover();
          // The second turn's recovery happens while Chomei is fully stunned by the Cocoon itself.
          later(g, u, 1, recover).ignoresStun = true;
        }),
        enemies((g, u, targets) => {
          for (const t of targets) {
            const targetable = available(g, u, t);
            hit(g, u, t, 20, 'piercing');
            if (targetable && t.hp) bombCooldown(g, u, t, 1);
          }
        }, { replace: (g, u) => effect(g, u, 'chomeiRangedGuard') ? empoweredBomb : null }),
        self((g, u) => {
          if (g.context?.noEffects) return;
          apply(g, u, 'chomeiSevenTails', Infinity);
          u.chomeiSevenTailsStart = g.turn;
          sevenTailsStrike(g, u);
        }, { allow: (g, u) => !sevenTailsActive(g, u) }),
      ], {
        // Cocoon ignores enemy physical, affliction and mental skills; Seven Tails, enemy ranged skills.
        classGuard(g, u, source) {
          if (!source || source.side === u.side) return [];
          return [
            ...(effect(g, u, 'chomeiCocoon') ? cocoonGuard : []),
            ...(effect(g, u, 'chomeiRangedGuard') ? ['ranged'] : []),
          ];
        },
        // A new enemy chakra skill used on Chomei ends Cocoon.
        onTargeted(g, u, attacker, classes) {
          if (!effect(g, u, 'chomeiCocoon')) return;
          const types = Array.isArray(classes) ? classes : String(classes ?? '').toLowerCase().split(/[^a-z]+/);
          if (types.includes('chakra')) endCocoon(g, u);
        },
        // Seven Tails repeats every 2 of Chomei's turns for the rest of the game.
        startTurn(g, u) {
          if (!sevenTailsActive(g, u)) return;
          if ((g.turn - (u.chomeiSevenTailsStart ?? g.turn)) % 4 !== 0 || g.turn === u.chomeiSevenTailsStart) return;
          sevenTailsStrike(g, u);
        },
      });
    })()),
    // Gyuki: Black Chakra Mass makes his next Tailed Beast Bomb free with no cooldown; the Bomb silences an enemy's
    // harmful skills; Tailed Beast Lariat finishes silenced enemies (any enemy during Eight Tails), executing at 10.
    'gyuki': beastForms('/chars/gyuki', (() => {
      // A silenced enemy: one whose skills (or harmful skills) are silenced right now.
      const silenced = (g, t) => ['gyukiSilence', 'windShear', 'granite', 'daruiSoulNullification']
        .some(key => effect(g, t, key));
      const tailedBeastBomb = (g, u, t) => {
        const canApply = available(g, u, t);
        hit(g, u, t, 35, 'affliction');
        if (canApply && t.hp) apply(g, t, 'gyukiSilence', 2, true, true);
      };
      // Black Chakra Mass: on Gyuki's next turn, the Bomb costs nothing and is ready even if it is on cooldown.
      const freeBomb = enemy((g, u, t) => {
        delete u.effects.gyukiBlackMass;
        tailedBeastBomb(g, u, t);
      }, { catalogIndex: 2, overrideCooldown: true, cost: () => [], cannotReflect: true });
      return [
        self((g, u) => apply(g, u, 'gyukiBlackMass', 2)),
        enemy((g, u, t) => {
          const dealt = hit(g, u, t, 35);
          if (dealt && t.hp && t.hp <= 10 && !effect(g, t, 'survival')) defeat(g, t);
        }, { validTarget: (g, u, t) => Boolean(effect(g, u, 'gyukiEightTails')) || silenced(g, t) }),
        enemy(tailedBeastBomb, {
          cannotReflect: true,
          replace: (g, u) => effect(g, u, 'gyukiBlackMass') ? freeBomb : null,
        }),
        self((g, u) => {
          apply(g, u, 'hardGuard', 3, 10);
          apply(g, u, 'gyukiEightTails', 3);
          repeat(g, u, 3, () => heal(g, u, 10));
        }),
      ];
    })()),
    // Kurama: only two skills until he picks a form. The Fox Unleashed turns his four boxes into The Kyuubi
    // Unleashed; The Fox Sealed kills him (he can't be revived) and seals him into an ally, whose skill slots 3 and
    // 4 become The Kyuubi sealed skills (moveFor in combat.js reads `host.kyuubi.slots` through hostMove below).
    'kurama': (() => {
      const silenced = g => Boolean(g.context?.noEffects);
      // Mass Chakra Stockpile: level 1 on the turn it is used, 2 on Kurama's next turn, 3 on the one after; it
      // lasts 3 turns and any new skill of his ends it.
      const stockpileLevel = (g, u) => u.kuramaStockpile === undefined || g.turn > u.kuramaStockpile + 5 ? 0
        : Math.min(3, Math.floor((g.turn - u.kuramaStockpile) / 2) + 1);
      const endStockpile = u => {
        delete u.kuramaStockpile;
        delete u.effects.kuramaStockpile;
      };
      // Every Kyuubi Unleashed skill but Stockpile itself ends the Stockpile.
      const unleashed = (target, catalogIndex, action, rules = {}) => move(target, (g, u, t) => {
        endStockpile(u);
        action(g, u, t);
      }, { catalogIndex, ...rules });
      const heavyCannon = move('enemy', (g, u, t) => {
        const level = stockpileLevel(g, u);
        endStockpile(u);
        hit(g, u, t, 10 + 20 * level, 'piercing');
      }, {
        catalogIndex: 2, cannotReflect: true,
        cost: (g, u, costs) => [...costs, ...Array(stockpileLevel(g, u)).fill('random')],
      });
      const devastate = (g, u, t) => {
        if (!t?.hp) return;
        if (available(g, u, t) && !g.context?.noEffects) destroyDestructibleDefense(g, t);
        hit(g, u, t, 15);
      };
      const devastation = unleashed('all enemies', 3, (g, u, targets) => {
        targets.forEach(t => devastate(g, u, t));
        if (silenced(g)) return;
        // Each use adds one more re-cast every turn on a random enemy (it stacks).
        for (const target of living(g, 1 - u.side)) displayWhile(g, u, target, () => u.hp > 0);
        // It ends when Kurama dies (The Fox Sealed included).
        g.recurring.push({
          source: u,
          active: () => u.hp > 0,
          run: () => {
            const pool = living(g, 1 - u.side);
            if (!pool.length) return;
            const t = pool[Math.floor(g.random() * pool.length)];
            itachiStrike(g, u, 'Kyuubi Devastation', 1, 'physical, melee, action.', () => devastate(g, u, t));
          },
        });
      });
      const stockpile = move('self', (g, u) => {
        if (silenced(g)) return;
        u.kuramaStockpile = g.turn;
        apply(g, u, 'kuramaStockpile', 3);
      }, { catalogIndex: 4 });
      const nineTails = unleashed('self', 5, (g, u) => guard(g, u));
      const locked = self(() => {}, { allow: () => false });
      const swap = (move, replacement) => ({ ...move, replace: (_g, u) => u.kyuubiUnleashed ? replacement : null });

      // ---- The Kyuubi sealed (the host's skill slots 3 and 4) ----
      const sealedMoves = {
        // Three-Tailed Kyuubi
        6: self((g, u) => {
          if (silenced(g)) return;
          u.kyuubi.tails = 1;
          u.kyuubi.tailsTurn = g.turn;
          u.kyuubi.slots = { 2: 8, 3: 9 };
          apply(g, u, 'kuramaTails', Infinity, 1);
        }),
        // Kurama Chakra Mode Level I
        7: self((g, u) => {
          if (silenced(g)) return;
          u.kyuubi.mode = 1;
          u.kyuubi.slots = { 2: 11, 3: 12 };
          apply(g, u, 'kuramaMode', Infinity, 1);
        }),
        // Massive Chakra Influx
        8: self((g, u) => {
          const tails = u.kyuubi.tails || 1;
          hit(g, u, u, 10 * tails, 'affliction');
          if (!silenced(g) && u.hp) apply(g, u, 'kuramaInflux', 2, 5 * tails);
        }),
        // Four-Tailed Kyuubi
        9: self((g, u) => {
          if (silenced(g)) return;
          u.kyuubi.tails = 2;
          u.kyuubi.slots = { ...u.kyuubi.slots, 3: 10 };
          apply(g, u, 'kuramaTails', Infinity, 2);
        }),
        // Six-Tailed Kyuubi
        10: self((g, u) => {
          if (silenced(g)) return;
          u.kyuubi.tails = 3;
          u.kyuubi.slots = { ...u.kyuubi.slots, 3: 14 };
          apply(g, u, 'kuramaTails', Infinity, 3);
        }),
        // Kurama Chakra Share
        11: move('ally', (g, u, t) => {
          if (silenced(g)) return;
          const amount = 10 * (u.kyuubi.mode || 1);
          apply(g, t, 'kuramaShare', 2, amount);
          repeat(g, u, 2, () => heal(g, t, amount));
        }),
        // Kurama Chakra Mode Level II
        12: self((g, u) => {
          if (silenced(g)) return;
          u.kyuubi.mode = 2;
          u.kyuubi.slots = { ...u.kyuubi.slots, 3: 13 };
          apply(g, u, 'kuramaMode', Infinity, 2);
        }),
        // Kurama Tailed Beast Mode
        13: self((g, u) => {
          if (silenced(g)) return;
          u.kyuubi.mode = 3;
          u.kyuubi.slots = { ...u.kyuubi.slots, 3: 15 };
          apply(g, u, 'kuramaMode', Infinity, 3);
        }),
        // Six Tails Chakra Blast
        14: enemy((g, u, t) => {
          hit(g, u, t, 30, 'affliction');
          living(g, t.side).filter(other => other !== t).forEach(other => hit(g, u, other, 15, 'affliction'));
        }),
        // Kurama Tailed Beast Bomb
        15: enemy((g, u, t) => {
          if (available(g, u, t) && !silenced(g)) removeHelpful(g, t);
          hit(g, u, t, 40);
        }),
      };

      return Object.assign([
        // The Fox Unleashed
        swap(self((g, u) => {
          if (silenced(g)) return;
          u.kyuubiUnleashed = true;
          u.portraitKind = 'kyuubi-unleashed';
          apply(g, u, 'kyuubiUnleashed', Infinity);
          g.log.push(`${u.fighter.name} joined the battlefield.`);
        }), heavyCannon),
        // The Fox Sealed
        swap(move('ally', (g, u, t) => {
          if (silenced(g)) return;
          // Invisible and unremovable: it is a note on the host, not a status.
          t.kyuubi = { fighter: u.fighter, slots: { 2: 6, 3: 7 }, tails: 0, mode: 0 };
          t.shields += 60;
          apply(g, t, 'kyuubiSealed', Infinity);
          u.noRevive = true;
          g.log.push(`${u.fighter.name} was sealed inside ${t.fighter.name}.`);
          defeat(g, u);
        }, { validTarget: (_g, u, t) => canHostBeast(u, t) }), devastation),
        swap(locked, stockpile),
        swap(locked, nineTails),
      ], {
        // How many skill boxes Kurama has in battle: his own two, or the four Kyuubi Unleashed skills.
        slots: (_g, u) => u.kyuubiUnleashed ? 4 : 2,
        // The move in a host's sealed slot (catalogIndex is one of Kurama's skills).
        hostMove: (_g, host, index) => {
          const catalogIndex = host.kyuubi?.slots?.[index];
          const base = sealedMoves[catalogIndex];
          return base ? {
            ...base, copiedSkill: host.kyuubi.fighter.skills[catalogIndex], preserveCost: true,
            cooldownSlot: 20 + catalogIndex,
          } : null;
        },
        hostDamageBonus: (g, host) => 5 * (host.kyuubi?.tails ?? 0) + (effect(g, host, 'kuramaInflux') || 0),
        hostDamageReduction: (_g, host) => 5 * (host.kyuubi?.tails ?? 0),
        hostEvasion: (_g, host) => .15 * (host.kyuubi?.mode ?? 0),
        hostBeforeTurn(g, host) {
          gainChakra(g, host.side);
          if (host.kyuubi.mode) heal(g, host, 5 * host.kyuubi.mode);
        },
        // Three-Tailed Kyuubi's toll: affliction damage every time the host uses a new skill (not on the turn it
        // is first used).
        hostAfterCast(g, host) {
          const { tails, tailsTurn } = host.kyuubi;
          if (tails && host.hp && tailsTurn !== g.turn) hit(g, host, host, 5 * tails, 'affliction');
        },
      });
    })(),
    // Naruto Uzumaki (Kurama Chakra Mode II). Tailed Beast Avatar Protection swaps to Kurama Tailed Beast Bomb until
    // the Bomb is used, and while the Avatar is out his portrait shows it (portraitKind, read by match.js).
    'kurama-chakra-mode-ii-naruto': (() => {
      const silenced = g => Boolean(g.context?.noEffects);
      // Kurama Chakra Share on one ally (never Naruto himself): 30% unpierceable damage reduction (harm in combat.js)
      // and 15 healing every turn, permanently. The first new harmful enemy skill used on them ends it once that
      // skill has resolved, and gives their team 1 random chakra.
      const share = (g, u, t) => {
        apply(g, t, 'kcm2Share', Infinity);
        heal(g, t, 15);
        g.recurring.push({ source: t, active: () => Boolean(effect(g, t, 'kcm2Share')), run: () => heal(g, t, 15) });
        trap(g, t, t, Infinity, (game, source) => {
          if (!effect(game, t, 'kcm2Share') || source.side === t.side) return false;
          const ending = () => {
            if (!effect(game, t, 'kcm2Share')) return;
            delete t.effects.kcm2Share;
            if (t.hp) gainChakra(game, t.side);
            game.log.push(`${t.fighter.name}'s Kurama Chakra Share ended.`);
          };
          if (game.context) (game.context.afterAction ??= []).push(ending);
          else ending();
        });
      };
      const shareable = (g, u, t) => t !== u && t.hp > 0 && !effect(g, t, 'kcm2Share');
      const bomb = enemy((g, u, t) => {
        const pool = g.chakra[u.side];
        const consumed = Object.values(pool).reduce((sum, count) => sum + count, 0);
        for (const type of Object.keys(pool)) pool[type] = 0;
        delete u.kcm2Avatar;
        delete u.portraitKind;
        delete u.effects.kcm2Avatar;
        g.log.push(`${u.fighter.name} consumed ${consumed} chakra.`);
        hit(g, u, t, 10 * consumed, 'affliction');
        living(g, t.side).filter(other => other !== t).forEach(other => hit(g, u, other, 5 * consumed, 'affliction'));
      }, { catalogIndex: 4, cooldownSlot: 24 });
      // Kurama Chakra Mode: damage dealt to Naruto lands in thirds over 3 turns (spreadDamage below). These are the
      // two thirds still on their way, with the enemy skill each came from.
      const pending = u => u.kcm2Pending ??= [];
      return Object.assign([
        // Kurama Chakra Share
        move('ally', (g, u, t) => {
          if (silenced(g)) return;
          share(g, u, t);
        }, { validTarget: shareable }),
        // Repeated Rasenshuriken: two hits on one enemy, 20 piercing then 15 piercing, and each lowers the enemy's damage
        // by 25% for 1 turn (50% from both). The cuts stack, up to 100%. It is an Action skill, so they end if Naruto
        // dies.
        enemy((g, u, t) => {
          for (const damage of [20, 15]) {
            if (!t.hp) return;
            hit(g, u, t, damage, 'piercing');
            if (silenced(g) || !t.hp) continue;
            t.kcm2Cuts = [...(t.kcm2Cuts ?? []).filter(cut => cut.until >= g.turn), { until: g.turn + 1, amount: .25, owner: u }];
            apply(g, t, 'kcm2Rasenshuriken', 1, true, true);
          }
        }),
        // Tailed Beast Avatar Protection (swaps to Kurama Tailed Beast Bomb until the Bomb is used)
        {
          ...self((g, u) => {
            if (silenced(g)) return;
            living(g, u.side).filter(ally => shareable(g, u, ally)).forEach(ally => share(g, u, ally));
            living(g, u.side).forEach(ally => guard(g, ally));
            u.kcm2Avatar = true;
            u.portraitKind = 'kurama-avatar';
            apply(g, u, 'kcm2Avatar', Infinity);
          }),
          replace: (_g, u) => u.kcm2Avatar ? bomb : null,
        },
        // Kurama Chakra Mode
        self((g, u) => {
          if (silenced(g)) return;
          if (!u.kcm2Mode) {
            u.kcm2Mode = true;
            apply(g, u, 'kcm2Mode', Infinity);
            return;
          }
          // Used again: the split damage still on its way and the enemies' damage-over-time on Naruto are removed.
          const removed = new Set();
          const cleared = new Set(pending(u).map(entry => {
            removed.add(entry.from);
            return entry.tick;
          }));
          u.kcm2Pending = [];
          g.ticks = g.ticks.filter(entry => {
            if (cleared.has(entry)) return false;
            if (entry.removable?.target !== u || entry.source.side === u.side) return true;
            removed.add(`${entry.source.side}:${entry.source.slot}:${entry.context?.name ?? ''}`);
            entry.removable.onRemove?.();
            return false;
          });
          heal(g, u, 20);
          if (removed.size) apply(g, u, 'kcm2Power', 2, 5 * removed.size);
          g.log.push(`${u.fighter.name} removed ${removed.size} enemy skill${removed.size === 1 ? '' : 's'}.`);
        }),
      ], {
        damageBonus: (g, u, t) => u !== t && g.context?.source === u ? effect(g, u, 'kcm2Power') || 0 : 0,
        // Kurama Chakra Mode: a third of the damage now, a third next turn and a third the turn after.
        spreadDamage(g, u, source, total) {
          if (!u.kcm2Mode || total < 3) return total;
          const third = Math.floor(total / 3);
          const from = `${source.side}:${source.slot}:${g.context?.source === source ? g.context.name ?? '' : ''}`;
          for (const rounds of [1, 2]) {
            const tick = later(g, u, rounds, () => {
              u.kcm2Pending = pending(u).filter(entry => entry.tick !== tick);
              delayedDamage(g, u, third);
            });
            tick.ignoresStun = true;
            pending(u).push({ tick, from });
          }
          return total - 2 * third;
        },
      });
    })(),
    // Gedo Mazo (December 19): Titan Statue (Dormant) makes him ignore every skill and effect (combat.js asks
    // `ignoresAll`; kito: "invincible means he ignores everything", Bypassing and Unignorable included) and
    // lets him use only Phantom Dragons Nine Consuming Seal while an ally lives. Phantom Dragons seals an ally for
    // stacks (3 if it kills them). Once no ally is left he awakens: Titan Statue (Awakened) gives 1 random chakra and
    // 5 destructible defense per stack, Phantom Dragons becomes Demonic Statue Chains, and Shockwave Cataclysm (a full
    // stun of stacks turns, cooldown stacks + 2) and Lightning Apocalypse (5 + 10 per stack) open up.
    'gedo-mazo': (() => {
      const sealName = 'Phantom Dragons Nine Consuming Seal';
      const stacksOf = u => u.gedoStacks ?? 0;
      const alliesAlive = (g, u) => living(g, u.side).some(ally => ally !== u);
      const dormant = (g, u) => !u.gedoAwakened && alliesAlive(g, u);
      // The stack count and Dormant's invulnerability, as status icons beside his portrait.
      const showStatus = u => {
        if (!u.effects.gedoSeal) {
          const entry = { value: true, origin: { side: u.side, slot: u.slot, index: 0, name: sealName, harmful: false } };
          Object.defineProperty(entry, 'until', { enumerable: true, configurable: true,
            get: () => (stacksOf(u) > 0 ? Infinity : -1) });
          Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true,
            get: () => [`${stacksOf(u)} stack${stacksOf(u) === 1 ? '' : 's'} of ${sealName}.`] });
          u.effects.gedoSeal = entry;
        }
      };
      const showDormant = u => {
        if (u.effects.gedoDormant) return;
        const entry = { value: true, lines: ['Ignores all skills and effects while an ally is alive.', `Can only use ${sealName}.`],
          origin: { side: u.side, slot: u.slot, index: 3, name: 'Titan Statue (Dormant)', harmful: false } };
        Object.defineProperty(entry, 'until', { enumerable: true, configurable: true,
          get: () => (!u.gedoAwakened && u.game && alliesAlive(u.game, u) ? Infinity : -1) });
        u.effects.gedoDormant = entry;
      };
      // His allies are dead: Titan Statue (Awakened) activates once.
      const awaken = (g, u) => {
        if (u.gedoAwakened || !u.hp || u.gedoSealing || alliesAlive(g, u)) return;
        u.gedoAwakened = true;
        g.log.push(`${u.fighter.name} awakened.`);
        gainChakra(g, u.side);
        u.shields += 5 * stacksOf(u);
      };
      const seal = move('ally', (g, u, t) => {
        u.gedoSealing = true;
        try {
          harm(g, u, t, 15, 'affliction');
          // Stunned for 1 turn: through the ally's own next turn (a stun from their own side's turn would
          // otherwise end before they act again).
          if (t.hp) {
            stun(g, t, 'all', 1, true);
            if (t.effects.stun?.value?.includes('all')) t.effects.stun.until = Math.max(t.effects.stun.until, g.turn + 2);
          }
          u.gedoStacks = stacksOf(u) + (t.hp ? 1 : 3);
          showStatus(u);
        } finally { u.gedoSealing = false; }
        awaken(g, u);
      }, { validTarget: (_g, u, t) => t !== u });
      // Demonic Statue Chains (Control): ends if Gedo Mazo is stunned or the enemy becomes invulnerable.
      const chainsStunned = (g, u) => {
        if (!u.hp) return true;
        if (effect(g, u, 'stunImmune')) return false;
        const classes = ['affliction', 'control', 'ranged'];
        return (effect(g, u, 'stun') ?? []).some(type => type === 'all' ||
          (type.startsWith('non-') ? !classes.includes(type.slice(4)) : classes.includes(type)));
      };
      const chains = enemy((g, u, t) => {
        if (!available(g, u, t)) return;
        mark(g, t, u, 'gedoChains', 2);
        const strike = () => {
          if (!t.hp) return;
          hit(g, u, t, 20, 'affliction');
          if (t.hp) {
            disrupt(g, t, chakraTypes, u, true);
            return;
          }
          // The target died: 3 random chakra are stolen from their team instead.
          for (let stolen = 0; stolen < 3; stolen++) {
            const teammate = living(g, t.side)[0];
            if (!teammate) break;
            disrupt(g, teammate, chakraTypes, u, true);
          }
        };
        strike();
        tick(g, u, 2, strike, () => t.hp > 0 && !chainsStunned(g, u) &&
          !(effect(g, t, 'invulnerable') && !effect(g, t, 'exposed')));
      }, { catalogIndex: 5, cooldownSlot: 5, validTarget: (g, u, t) => !marked(g, t, u, 'gedoChains') });
      const awakenedOnly = (g, u) => !dormant(g, u);
      const locked = self(() => {}, { allow: () => false });
      return Object.assign([
        { ...seal, allow: (g, u) => !u.gedoAwakened, replace: (_g, u) => (u.gedoAwakened ? chains : null) },
        // Shockwave Cataclysm: stacks turns of full stun; cooldown is that duration + 2 (the cooldown text says so).
        enemies((g, u, targets) => {
          const rounds = stacksOf(u);
          if (rounds > 0) targets.forEach(t => stun(g, t, 'all', rounds));
        }, { allow: awakenedOnly, cooldownTax: (_g, u) => stacksOf(u) + 2 }),
        // Lightning Apocalypse: cannot be countered or reflected (its text says so). Not Bypassing since December 19
        // (kito): it passes over Untargetable enemies.
        enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 5 + 10 * stacksOf(u), 'piercing')),
          { allow: awakenedOnly }),
        // Titan Statue (Dormant), then (Awakened): passives, never used from the skill bar.
        { ...locked, replace: (_g, u) => (u.gedoAwakened ? { ...locked, catalogIndex: 4 } : null) },
      ], {
        initialize: u => showDormant(u),
        ignoresAll: (g, u) => dormant(g, u),
        onAllyDefeat: (g, u) => awaken(g, u),
        beforeTurn: (g, u) => awaken(g, u),
      });
    })(),
    // Might Guy (8th Gate) (kito's kit sheet, December 19). A swap "for 1 turn" is his next turn: Evening Elephant
    // First Step swaps to Next Steps, Next Steps to Final Step, and Final Stance to Night Guy. While Final Stance is up
    // (through his next turn) he wears its face picture (match.js reads 'guyFinalStanceFace'). Air Running can be used
    // 3 times per match, and Passive: Burn Out kills him at the start of his 9th turn, whatever protects him.
    'might-guy-8th-gate': (() => {
      const silenced = g => Boolean(g.context?.noEffects);
      const airRunningUses = 3;
      // Burn Out: his 9th turn (side 0 acts on even turns, side 1 on odd ones).
      const burnOutTurn = u => u.side + 16;
      const showBurnOut = u => {
        if (u.effects.guyBurnOut) return;
        const entry = { value: true, lines: ['Guy dies when this ends. This cannot be reduced, prevented, or ignored.'],
          origin: { side: u.side, slot: u.slot, index: 7, name: 'Passive: Burn Out', harmful: false } };
        Object.defineProperty(entry, 'until', { enumerable: true, configurable: true,
          get: () => (u.hp > 0 ? burnOutTurn(u) - 1 : -1) });
        u.effects.guyBurnOut = entry;
      };
      // Nothing keeps him alive: revives, last stands and survival effects on him are dropped first.
      const burnOut = (g, u) => {
        if (!u.hp) return;
        for (const key of ['edoKoto', 'cellsTakeover', 'survival']) delete u.effects[key];
        u.immortality = 0;
        u.jionguHearts = 0;
        u.reserveHealth = 0;
        delete u.revivesAs;
        g.log.push(`${u.fighter.name} burned out.`);
        u.hp = 0;
        defeat(g, u);
      };
      const harmfulStun = (g, u, t) => {
        if (!silenced(g) && t.hp && available(g, u, t)) apply(g, t, 'harmStun', 1, true, true);
      };
      // Evening Elephant Next Steps: the enemy team (option 1), or one enemy every turn for 3 turns (option 2).
      const nextSteps = move('enemy or all enemies', (g, u, target) => {
        const strike = t => {
          if (!t?.hp) return;
          hit(g, u, t, 20, 'piercing');
          harmfulStun(g, u, t);
        };
        if (Array.isArray(target)) target.forEach(strike);
        else if (target) repeat(g, u, 3, () => strike(target), () => target.hp > 0);
        when(g, u, 'guyFinalStep', 1, 1);
      }, { catalogIndex: 4, cooldownSlot: 4 });
      const finalStep = enemy((g, u, t) => {
        if (!silenced(g) && available(g, u, t)) removeDefense(t);
        hit(g, u, t, 40, 'piercing');
      }, { catalogIndex: 5, cooldownSlot: 5 });
      // Night Guy: he dies once it has been used (afterCast below), even if the enemy evaded it.
      const nightGuy = enemy((g, u, t) => { hit(g, u, t, 300); }, { catalogIndex: 6, cooldownSlot: 6 });
      return Object.assign([
        // Evening Elephant First Step (swaps to Next Steps, then Final Step)
        enemy((g, u, t) => {
          hit(g, u, t, 20 + (effect(g, u, 'guyRageBonus') ? 20 : 0), 'piercing');
          harmfulStun(g, u, t);
          when(g, u, 'guyNextSteps', 1, 1);
        }, { replace: (g, u) => effect(g, u, 'guyFinalStep') ? finalStep : effect(g, u, 'guyNextSteps') ? nextSteps : null }),
        // Death Gate Rage: can't die to enemy damage (cannotDieTo below) through the enemy's turn, and First Step
        // deals 20 more on his next turn.
        self((g, u) => {
          apply(g, u, 'guyDeathGate', 1);
          when(g, u, 'guyRageBonus', 1, 1);
        }),
        // Final Stance (swaps to Night Guy)
        self((g, u) => {
          apply(g, u, 'guyFinalStance', 1);
          apply(g, u, 'immunity', 1);
          when(g, u, 'guyNightGuy', 1, 1);
          u.effects.guyFinalStanceFace = { until: g.turn + 2, value: true };
        }, { replace: (g, u) => effect(g, u, 'guyNightGuy') ? nightGuy : null }),
        // Air Running: 3 uses per match.
        self((g, u) => {
          u.guyAirRunning = (u.guyAirRunning ?? 0) + 1;
          guard(g, u);
          const left = airRunningUses - u.guyAirRunning;
          if (u.effects.invulnerable?.until >= g.turn) {
            u.effects.invulnerable.lines = [`Air Running can be used ${left} more time${left === 1 ? '' : 's'}.`];
          }
        }, { allow: (_g, u) => (u.guyAirRunning ?? 0) < airRunningUses }),
      ], {
        initialize: u => showBurnOut(u),
        cannotDieTo: (g, u) => Boolean(effect(g, u, 'guyDeathGate')),
        beforeTurn: (g, u) => { if (g.turn >= burnOutTurn(u)) burnOut(g, u); },
        afterCast: (g, u) => {
          if (u.hp && g.context?.source === u && g.context.name === 'Night Guy') {
            g.log.push(`${u.fighter.name} died after Night Guy.`);
            defeat(g, u);
          }
        },
      });
    })(),
    // Kinkaku (Edo Tensei Kyuubi) (kito's kit sheet, December 24). Passive: Kyuubi Rage keeps u.kinkakuRage (0 to 100),
    // shown as the red rage meter under his health bar (match.js). Readings of the sheet:
    // - "New damage" is damage from an enemy's skill used this turn (counters included): 25 rage once per skill, however
    //   many hits it has. "Recurring damage" is enemy damage from an effect still running from an earlier turn: 10 rage
    //   each time it hits. Damage his destructible defense soaks up still counts. Wide-Area Taunt's healing needs damage
    //   that reached his health.
    // - "Each turn" for the destructible defense is the start of each of his turns, like the Hulk's Anger Management: 10
    //   per full 25 rage, lasting through the enemy's next turn and replaced (not added to) at his next turn start.
    // - "At the end of each turn" he loses 35 rage is the end of each of his own turns in which he used no new skill.
    // - "For each enemy Kinkaku targets with a new skill" counts the enemies the skill reached, after the skill's own
    //   rage consumption.
    'kinkaku-edo-tensei-kyuubi': (() => {
      const passiveIndex = 4;
      const passiveName = 'Passive: Kyuubi Rage';
      const rageOf = u => u.kinkakuRage ?? 0;
      const setRage = (u, value) => { u.kinkakuRage = Math.max(0, Math.min(100, Math.round(value))); };
      const rageDefense = u => u.barriers?.find(layer => layer.kinkakuRage && layer.points > 0 && layer.until >= u.game?.turn);
      // His rage, and the destructible defense it gives this turn, as a status icon beside his portrait.
      const showRage = u => {
        if (u.effects.kinkakuRage) return;
        const entry = { value: true, origin: { side: u.side, slot: u.slot, index: passiveIndex, name: passiveName, harmful: false } };
        Object.defineProperty(entry, 'until', { enumerable: true, configurable: true, get: () => (u.hp > 0 ? Infinity : -1) });
        Object.defineProperty(entry, 'lines', { enumerable: true, configurable: true,
          get: () => [`Kinkaku has ${rageOf(u)} rage.`, ...(rageDefense(u)
            ? [`${rageDefense(u).points} destructible defense from his rage this turn.`] : [])] });
        u.effects.kinkakuRage = entry;
      };
      // Consumes all rage; returns how much was consumed.
      const consume = (g, u) => {
        const rage = rageOf(u);
        setRage(u, 0);
        if (rage) g.log.push(`${u.fighter.name} consumed ${rage} rage.`);
        return rage;
      };
      // Helpful effects of his own run under his own name (so heals aren't credited to the enemy who hit him).
      const asOwnSkill = (g, u, index, run) => {
        const saved = g.context;
        g.context = { source: u, classes: '', name: u.fighter.skills[index].name, index };
        try { run(); } finally { g.context = saved; }
      };
      // Removes every harmful effect on him: enemy statuses, marks, counters, stuns and enemy damage over time.
      const removeAllHarmful = (g, u) => {
        cleanseHarmful(g, u);
        for (const [key, entry] of Object.entries(u.effects)) if (entry?.origin?.harmful) delete u.effects[key];
        g.ticks = g.ticks.filter(entry => {
          if (entry.removable?.target !== u || entry.source.side === u.side) return true;
          entry.removable.onRemove?.();
          return false;
        });
        g.recurring = g.recurring.filter(entry => entry.status?.target !== u || entry.source.side === u.side);
        u.statusMarks?.forEach((mark, key) => { if (mark.source.side !== u.side) u.statusMarks.delete(key); });
        g.log.push(`${u.fighter.name} removed all harmful effects.`);
      };
      // kito: 25 rage for new damage; ongoing damage, and each extra hit of a skill that hits him more than once,
      // gives 10. So a new skill gives 25 for its first hit on him and 10 for every hit after that.
      const hitBy = new WeakMap();
      const gainFromDamage = (g, u, source) => {
        if (!source || source.side === u.side) return;
        const context = g.context;
        if (!context || context.delayed) return setRage(u, rageOf(u) + 10);
        const hit = hitBy.get(context) ?? new WeakSet();
        hitBy.set(context, hit);
        const extra = hit.has(u);
        hit.add(u);
        setRage(u, rageOf(u) + (extra ? 10 : 25));
      };
      return Object.assign([
        // Blazing Tail Swipe
        enemy((g, u, t) => {
          const consumed = consume(g, u);
          if (consumed >= 100) removeAllHarmful(g, u);
          if (consumed >= 25) heal(g, u, 5 * Math.floor(consumed / 25));
          hit(g, u, t, 20);
          hit(g, u, t, 10, 'affliction');
        }),
        // Burning Chakra Claw
        enemies((g, u, targets) => targets.forEach(t => hit(g, u, t, 10, 'affliction'))),
        // Fire Whip
        enemy((g, u, t) => {
          const consumed = consume(g, u);
          hit(g, u, t, 20 + 5 * Math.floor(consumed / 25), 'piercing');
          if (consumed >= 100 && t.hp && !g.context?.noEffects) stun(g, t, 'all', 1);
        }),
        // Wide-Area Taunt: the taunt lasts through the enemy's next turn (2 turns at 100 rage); the healing only on
        // that first enemy turn.
        enemies((g, u, targets) => {
          const full = rageOf(u) >= 100;
          if (full) consume(g, u);
          if (g.context?.noEffects) return;
          for (const target of targets) {
            if (available(g, u, target)) apply(g, target, 'monsterTaunt', full ? 2 : 1, u, true);
          }
          const amount = full ? 10 : 5;
          u.kinkakuTauntHeal = { turn: g.turn + 1, amount, healed: new Set() };
          u.effects.kinkakuTauntHeal = { until: g.turn + 1, value: true, origin: { side: u.side, slot: u.slot, index: 3,
            name: 'Wide-Area Taunt', harmful: false }, lines: [`Heals ${amount} health the first time each enemy damages him this turn.`] };
        }),
      ], {
        initialize: u => { u.kinkakuRage = 0; showRage(u); },
        // Damage his Shield soaks up counts too: he was still hit (combat.js's onHitTaken).
        onHitTaken(g, u, source, { damage }) {
          gainFromDamage(g, u, source);
          const taunt = u.kinkakuTauntHeal;
          if (!damage) return;
          if (taunt && taunt.turn === g.turn && source && source.side !== u.side && !taunt.healed.has(source)) {
            taunt.healed.add(source);
            asOwnSkill(g, u, 3, () => heal(g, u, taunt.amount));
          }
        },
        // 10 rage for each enemy the new skill reached, after its own consumption.
        afterCast(g, u, { harmful, targets }) {
          if (!harmful || !u.hp) return;
          const enemiesReached = new Set((targets ?? []).filter(target => target && target.side !== u.side));
          if (enemiesReached.size) setRage(u, rageOf(u) + 10 * enemiesReached.size);
        },
        // Each of his turns: 10 destructible defense per full 25 rage, until his next turn starts.
        beforeTurn(g, u) {
          u.barriers = (u.barriers ?? []).filter(layer => !layer.kinkakuRage);
          const points = 10 * Math.floor(rageOf(u) / 25);
          if (points > 0) {
            u.barriers.push({ points, until: g.turn + 1, shown: true, kinkakuRage: true,
              origin: { source: u, index: passiveIndex, name: passiveName } });
          }
        },
        // The end of his turn: 35 rage lost if he used no new skill.
        endTurn(g, u) {
          if (u.acted !== g.turn && rageOf(u) > 0) setRage(u, rageOf(u) - 35);
        },
      });
    })(),
    'juubi': juubiKits.juubi,
    'ten-tails-fission': juubiKits.fission,
    'the-reaper-of-death': Object.assign([
      // Soul Snatch
      soulSnatch,
      // Spirit Grasp: 2 turns invulnerable, taking 1/3 of the damage dealt to one ally (see harm in combat.js).
      move('ally', (g, u, t) => {
        apply(g, u, 'invulnerable', 2);
        apply(g, u, 'spiritGrasp', 2, t);
        apply(g, t, 'reaperGrasp', 2, u);
      }, { validTarget: (_g, u, t) => u !== t }),
      // Reaper Sealing
      reaperSealing,
      // Reaper's Hand
      move('ally', (g, u, t) => {
        const dealt = hit(g, u, t, 15, 'unignorableAffliction');
        if (dealt) u.reaperHealth = (u.reaperHealth ?? 0) + dealt;
        apply(g, u, 'reaperHand', 2);
        apply(g, u, 'reaperGuard', 2, 0.25);
        showReaperStore(g, u);
      }, { validTarget: (_g, u, t) => u !== t }),
    ], {
      // Passive: Ethereal Being (rules in combat.js: harm, heal, defeat and the defense setter check this flag).
      ethereal: true,
      // Soul Snatch's destructible defense lasts one turn.
      beforeTurn(g, u) {
        if (u.reaperShieldTurn !== undefined && u.reaperShieldTurn < g.turn) {
          u.shields = 0;
          delete u.reaperShieldTurn;
        }
      },
    }),
    // Mother and Father Puppeteer Chiyo (S): each of her four skills turns into String Mastery (skill 5) for her
    // next turn. String Mastery gives her 10 unpierceable damage reduction for 1 turn and extends the skill she just
    // used by 1 turn: Razor Cutting Wire cuts the same enemy once more, and the 1-turn skills are cast again (with
    // no new swap, so String Mastery can't chain into itself).
    'mother-and-father-puppeteer-chiyo-(s)': (() => {
      // Damage Chiyo deals outside her own turn (her traps), credited to the skill that set the trap.
      const strike = (g, u, index, action) => {
        const context = g.context;
        const skill = u.fighter.skills[index];
        g.context = { source: u, classes: String(skill?.classes ?? '').toLowerCase(), name: skill?.name, index, delayed: true };
        try { action(); } finally { g.context = context; }
      };
      // Destroys up to `amount` of the target's destructible defense, in the order damage uses it up.
      const destroyDefense = (g, u, t, amount) => {
        if (!available(g, u, t) || g.context?.noEffects) return;
        let left = amount;
        const jacket = effect(g, t, 'jacket');
        if (jacket?.points) {
          const taken = Math.min(left, jacket.points);
          jacket.points -= taken;
          left -= taken;
          if (!jacket.points) delete t.effects.immunity;
        }
        for (const layer of t.barriers ?? []) {
          if (!left || layer.until < g.turn || !layer.points) continue;
          const taken = Math.min(left, layer.points);
          layer.points -= taken;
          left -= taken;
          if (!layer.points) layer.onBreak?.(u);
        }
        const taken = Math.min(left, t.shields || 0);
        t.shields -= taken;
      };
      // Razor Cutting Wire, each turn: destroys 10 destructible defense, then 20 piercing damage.
      const wireCut = (g, u, t) => {
        destroyDefense(g, u, t, 10);
        hit(g, u, t, 20, 'piercing');
      };
      const razorWire = (g, u, t) => {
        apply(g, t, 'razorWire', 2, true, true);
        repeat(g, u, 2, () => wireCut(g, u, t));
      };
      // For 1 turn, an enemy that uses a new skill on anyone on Chiyo's team takes 15 piercing (once per turn each).
      const spikeStrip = (g, u, targets) => {
        targets.forEach(t => hit(g, u, t, 5));
        const punished = new Map();
        living(g, u.side).forEach(ally => {
          apply(g, ally, 'spikeStrip', 1);
          trap(g, u, ally, 1, (game, source, _target, _classes, context) => {
            if (source.side === u.side || context?.harmful === false) return false;
            if (punished.get(source) === game.turn) return false;
            punished.set(source, game.turn);
            strike(game, u, 1, () => hit(game, u, source, 15, 'piercing'));
            return false;
          });
        });
      };
      // Hug With Swords (Control, invisible): for 1 turn the enemy's new harmful skills deal 0 damage (combat.js reads
      // `hugWithSwords`), and when it ends they take 40 piercing damage, executed at 10 health or less. It ends early,
      // without the damage, if that enemy becomes invulnerable or Chiyo is stunned (Physical, Control).
      const controlStunned = (g, u) => {
        if (!u.hp) return true;
        if (effect(g, u, 'stunImmune')) return false;
        const classes = ['physical', 'control'];
        return (effect(g, u, 'stun') ?? []).some(type => type === 'all' ||
          (type.startsWith('non-') ? !classes.includes(type.slice(4)) : classes.includes(type)));
      };
      const hugWithSwords = (g, u, t) => {
        if (g.context?.noEffects || !available(g, u, t)) return;
        const hug = { ended: false };
        hug.active = game => {
          if (hug.ended) return false;
          if (!t.hp || controlStunned(game, u) || effect(game, t, 'invulnerable')) {
            hug.ended = true;
            if (t.effects.hugWithSwords?.value === hug) delete t.effects.hugWithSwords;
            game.log.push('Hug With Swords ended.');
            return false;
          }
          return true;
        };
        hidden(g, t, 'hugWithSwords', 1, hug, true);
        if (t.effects.hugWithSwords?.value !== hug) return;
        later(g, u, 1, () => {
          if (!hug.active(g)) return;
          hug.ended = true;
          delete t.effects.hugWithSwords;
          strike(g, u, 2, () => {
            const dealt = hit(g, u, t, 40, 'piercing');
            if (dealt && t.hp && t.hp <= 10 && !effect(g, t, 'survival')) defeat(g, t);
          });
        }).ignoresStun = true;
      };
      const parentalProtection = (g, u, targets) => targets.forEach(t => {
        barrier(g, t, 15, 1);
        apply(g, t, 'parentalProtection', 1);
      });
      const stringMastery = self((g, u) => {
        apply(g, u, 'hardGuard', 1, 10);
        const last = u.puppeteerLast;
        if (!last) return;
        if (last.index === 0 && last.target?.hp) {
          apply(g, last.target, 'razorWire', 2, true, true);
          later(g, u, 1, () => wireCut(g, u, last.target));
        } else if (last.index === 1) {
          spikeStrip(g, u, allEnemies(g, u));
          const line = 'Enemies that use a new skill on Chiyo\'s team take 15 piercing damage (once per turn).';
          living(g, u.side).forEach(ally => { if (ally.effects.spikeStrip) ally.effects.spikeStrip.lines = [line]; });
        } else if (last.index === 3) {
          parentalProtection(g, u, living(g, u.side));
          if (u.effects.parentalProtection) u.effects.parentalProtection.lines = ['15 destructible defense.'];
        }
      }, { catalogIndex: 4, overrideCooldown: true });
      // After Hug With Swords, String Mastery strikes one enemy instead of setting another counter.
      const stringMasteryStrike = enemy((g, u, t) => {
        apply(g, u, 'hardGuard', 1, 10);
        const dealt = hit(g, u, t, 20, 'piercing');
        if (dealt && t.hp && t.hp <= 10 && !effect(g, t, 'survival')) defeat(g, t);
      }, { catalogIndex: 4, overrideCooldown: true });
      // The slot of the skill she used on her last turn is String Mastery until her next turn ends.
      const swaps = index => ({
        replace: (g, u) => u.puppeteerLast?.index === index && g.turn > u.puppeteerLast.turn &&
          g.turn <= u.puppeteerLast.turn + 2 ? (index === 2 ? stringMasteryStrike : stringMastery) : null,
      });
      const used = (g, u, index, target) => { u.puppeteerLast = { index, turn: g.turn, target }; };
      return [
        enemy((g, u, t) => { razorWire(g, u, t); used(g, u, 0, t); }, swaps(0)),
        enemies((g, u, targets) => { spikeStrip(g, u, targets); used(g, u, 1); }, swaps(1)),
        enemy((g, u, t) => { hugWithSwords(g, u, t); used(g, u, 2, t); }, swaps(2)),
        move('all allies', (g, u, targets) => { parentalProtection(g, u, targets); used(g, u, 3); }, swaps(3)),
      ];
    })(),
  };
  return Object.fromEntries(Object.entries(kits).map(([slug, moves]) => ['/chars/' + slug, moves]));
};
