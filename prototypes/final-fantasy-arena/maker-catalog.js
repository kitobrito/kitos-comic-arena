'use strict';

/* Final Fantasy Arena character maker: everything an administrator can build a character from (kito, Dec 25).
 *
 * The maker page (maker.js) draws its choices from these lists, the server (maker.cjs) checks every saved character
 * against them, and the battle engine (engine.js) plays the result. Each choice has a short text that says what it
 * does, so whoever makes a character knows what they are picking. Nothing here is code a maker can type: only these
 * effects, targets, conditions and numbers, inside these limits.
 *
 * A character: { id, name, description, job, group, mainAether, portrait, render, passive, skills: [4], mission }.
 * A skill: { id, name, description, icon, cost, cooldown, classes, target, count, hits, scale, requires, bonus,
 *   modes, effects }. An effect: { type, ...its numbers, on, count, below, above, userBelow, ifHas, ifNot, chance }.
 *
 * Pure data and checks, no page code: runs in the browser (window.FFArenaMaker) and in Node.
 */
(function (root, factory) {
  const catalog = factory();
  if (typeof module === 'object' && module.exports) module.exports = catalog;
  else root.FFArenaMaker = catalog;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const AETHER = ['strength', 'intelligence', 'vitality', 'wisdom'];
  const COST_TYPES = [...AETHER, 'random'];
  const DAMAGE_CLASSES = ['Physical', 'Magical', 'Mental', 'Affliction', 'Tactical'];
  const ACTION_TYPES = ['Instant', 'Ongoing', 'Control', 'Channeled'];
  const TAGS = ['Soulbound', 'Bypassing', 'Uncounterable', 'Unreflectable', 'True', 'Invisible'];
  const GROUPS = [{ id: 'job', name: 'Job character' }, { id: 'villain', name: 'Boss' }, { id: 'hero', name: 'Hero' }];
  const MODES = [{ id: 'quick', name: 'Quick' }, { id: 'ranked', name: 'Ranked' }];
  // Uploaded pictures (editor.cjs) or the arena's own placeholder art.
  const ART = /^(editor\/art\/[a-f0-9]{24}\.(png|jpg|webp|gif)|art\/[a-z0-9-]+\.(png|jpg|svg|webp))$/;
  const PLACEHOLDER = { portrait: 'art/made-portrait.svg', icon: 'art/skill-empty.svg' };

  /** Who the user picks when they use the skill. */
  const TARGETS = [
    { id: 'enemy', name: 'One enemy', text: 'Pick one enemy.' },
    { id: 'twoEnemies', name: 'Two enemies', text: 'Pick two different enemies (one, if only one can be targeted).' },
    { id: 'randomEnemy', name: 'A random enemy', text: 'Hits one enemy at random. Nobody is picked.' },
    { id: 'randomEnemies', name: 'Random enemies', text: 'Hits "How many" different enemies at random. Nobody is picked.' },
    { id: 'enemies', name: 'All enemies', text: 'Hits the whole enemy team.' },
    { id: 'self', name: 'Yourself', text: 'Only the user.' },
    { id: 'ally', name: 'One ally or yourself', text: 'Pick anyone on your team, the user included.' },
    { id: 'other', name: 'One ally (not yourself)', text: 'Pick one of the user\'s teammates.' },
    { id: 'twoAllies', name: 'Two allies', text: 'Pick two different characters on your team.' },
    { id: 'randomAlly', name: 'A random ally', text: 'One character on your team at random, the user included.' },
    { id: 'randomOther', name: 'A random ally (not yourself)', text: 'One of the user\'s teammates at random.' },
    { id: 'allies', name: 'Your whole team', text: 'Every character on your team, the user included.' },
    { id: 'others', name: 'Both allies', text: 'The user\'s teammates, not the user.' },
    { id: 'everyoneElse', name: 'Everyone except the user', text: 'Every other living character on both teams.' },
    { id: 'everyone', name: 'Everyone', text: 'Every living character on both teams.' },
    // White Wizard's Focused Holy (kito, Dec 30): "one ally ... or ... one enemy". Use "Only on" to say which effects go where.
    { id: 'anyone', name: 'One ally or one enemy', text: 'Pick anyone on either team. Effects set to "Only on: an ally" or "an enemy" land only on that side.' },
  ];

  /** Who one effect lands on. Most effects land on the target; these send one somewhere else. */
  const RECIPIENTS = [
    { id: 'target', name: 'The target', text: 'Whoever the skill targets.' },
    { id: 'self', name: 'The user', text: 'The character using the skill.' },
    { id: 'randomEnemy', name: 'A random enemy', text: 'One enemy at random (can be the target).' },
    { id: 'otherEnemy', name: 'A random different enemy', text: 'An enemy at random who isn\'t the target.' },
    { id: 'otherEnemies', name: 'The other enemies', text: 'Every enemy who isn\'t the target.' },
    { id: 'enemies', name: 'All enemies', text: 'The whole enemy team.' },
    { id: 'allies', name: 'The user\'s whole team', text: 'Every character on the user\'s team.' },
    { id: 'otherAllies', name: 'The user\'s teammates', text: 'Both of the user\'s allies, not the user.' },
    { id: 'randomAlly', name: 'A random ally', text: 'One character on the user\'s team at random.' },
    { id: 'otherAlly', name: 'A random teammate', text: 'One of the user\'s allies at random, not the user.' },
  ];

  // Effect kinds a condition can look for on the target.
  const STATUS_KINDS = [
    ['stun', 'stunned'], ['sleep', 'asleep'], ['invulnerable', 'invulnerable'], ['defense', 'destructible defense'],
    ['reduce', 'damage reduction'], ['afflict', 'an affliction'], ['bleed', 'bleeding'], ['channel', 'a damage-over-time hit'],
    ['tax', 'higher skill costs'], ['silence', 'silenced'], ['mark', 'marked'], ['timedHit', 'locked on'], ['expose', 'exposed'], ['boost', 'extra damage'], ['temper', 'extra damage on the next hit'],
    ['regen', 'regen'], ['counter', 'a counter'], ['reflect', 'a reflect'], ['ignore', 'ignoring effects'], ['freeze', 'paralyzed cooldowns'],
    ['mode', 'a state'], ['leech', 'being drained'], ['blind', 'blinded'], ['stealth', 'in Stealth'], ['caltrops', 'on Caltrops'],
    ['reflectMark', 'marked by Reflecting Strike'], ['retaliate', 'retaliating'], ['endure', 'kept above 1 health'],
    ['taunt', 'taunted'], ['ruse', 'dodging with Ruse'], ['bounce', 'waiting for a shield to bounce'],
    ['fracture', 'Fractured'], ['electrify', 'Electrified'], ['mend', 'healing each turn'], ['guardian', 'watched by a guardian angel'],
    ['cap', 'protected by Protera'],
  ].map(([id, name]) => ({ id, name }));

  const n = (key, label, min, max, extra = {}) => ({ key, label, kind: 'int', min, max, ...extra });
  const turns = (max = 10) => n('turns', 'Turns', 1, max, { default: 1 });
  const against = { key: 'against', label: 'Only against these damage classes', kind: 'classes',
    help: 'Leave all unticked for every skill.' };

  /**
   * Every effect the battle engine plays. `harmful` effects are harmful skills (they need an enemy, invulnerability stops
   * them unless the skill is Bypassing). `needs` names a passive the effect only works with.
   */
  const EFFECTS = {
    aimedArrow: {name:'Aimed Arrow', harmful:true, text:'Fire the equipped arrow on a mark or next turn.',
      params:'iron fire burn tick burnTurns ice delay lightning splash earth holy heal demon loss turns'.split(' ').map((key,i)=>
        n(key,key,/turns|delay/i.test(key)?1:0,/turns|delay/i.test(key)?10:100,{default:[25,15,15,5,2,15,2,15,10,20,15,15,40,15,1][i]}))},
    boomerang: {name:'Boomerang', harmful:true, text:'Mark a target and roll for a return or ricochet.',
      params:['amount','turns','returnPct','bouncePct','cap','maxCost'].map((key,i)=>n(key,key,key==='turns'?1:0,key==='maxCost'?6:100,{default:[8,1,50,50,32,2][i]}))},
    shedPain: { name: 'Remove Pain stacks', text: 'Clears the oldest delayed damage stacks from Ignore Pain.',
      params: [n('amount', 'Pain stacks to remove', 1, 10, { default: 1 })] },
    rangerMark: {name:'Ranger’s Mark', harmful:true, text:'Visibly marks an enemy for the caster’s Aimed Arrow and Arrow Barrage.',
      params:[{ ...turns(), default: 3 }]},
    arrowBarrage: {name:'Arrow Barrage', harmful:true, text:'Prefer marked enemies. Consecutive hits gain a single bonus of up to 10 damage, capped at 20 total.',
      params:[n('amount','Damage',0,20,{default:10}),n('turns','Duration',1,10,{default:4}),n('bonus','Consecutive bonus',0,10,{default:10})]},
    slow: { name: 'Slow', harmful: true, text: 'Raises cooldowns and weakens the next new harmful skill.', params: [turns(5)] },
    awakeningBreath: { name: 'Awakening Breath', text: 'Reduces the random Aether portion of skills, returns a share of damage taken, and grants fresh defense on each of the recipient’s turns.',
      params: [turns(5), n('discount', 'Random Aether discount', 0, 6, { default: 1 }), n('reflectPercent', 'Damage reflected (%)', 0, 100, { default: 15 }),
        n('defense', 'Destructible defense per turn', 0, 100, { default: 10 })] },
    boltStun: { name: 'Bolt stun', harmful: true, text: 'Stuns helpful skills, or all skills on a target affected by the user’s Slow.', params: [turns(5)] },
    fog: { name: 'Fog', text: 'Prevents misses and gives each ally a Physical dodge, then a Magical dodge.', params: [turns(5), { key: 'lingers', label: 'Lasts through the user’s next turn', kind: 'bool' }] },
    execute: { name: 'Reaper execute', harmful: true, text: 'Defeats a target fully stunned by the user’s Bolt while the user has Fog.', params: [] },
    soraMark: { name: 'Sora mark', harmful: true, text: 'Marks this target for a follow-up from the same caster.',
      params: [{ key: 'mode', label: 'Mark name', kind: 'text' }, turns(5)] },
    soraTrigger: { name: 'Trigger Sora marks', harmful: true, text: 'Triggers spell and Ragnarok marks when Upward Slash connects.',
      params: [n('fire', 'Fire affliction damage', 0, 100, { default: 15 }), n('thunder', 'Thunder team piercing damage', 0, 100, { default: 10 }), turns(5)] },
    garlandBlades: { name: 'Twin Blades follow-up', harmful: true, text: 'Hits each turn and heals Garland when he deals damage.',
      params: [n('amount', 'Damage per hit', 0, 100, { default: 15 }), turns(5), n('heal', 'Healing per hit', 0, 100, { default: 5 }),
        n('chainHeal', 'Extra healing against a chained target', 0, 100, { default: 5 })] },
    garlandChain: { name: 'Chain Impact', harmful: true, text: 'Restricts the target and Garland to fighting each other.',
      params: [n('amount', 'Damage reduction for Garland', 0, 100, { default: 15 }), turns(5)] },
    garlandBlaze: { name: 'Blaze taunt', harmful: true, text: 'Taunts the target and retaliates the first time they use a new harmful skill on Garland.',
      params: [n('amount', 'Affliction damage on retaliation', 0, 100, { default: 10 }), n('heal', 'Healing on retaliation', 0, 100, { default: 5 }), turns(5)] },
    noInvulnerability: { name: 'Prevent invulnerability', harmful: true, text: 'The target cannot gain invulnerability.', params: [turns(5)] },
    paralyzed: { name: 'Paralyze cooldowns', harmful: true, text: 'Pauses the target’s cooldowns during their turn.', params: [turns(5)] },
    garlandDuel: { name: 'Soul of Chaos duel', harmful: true, text: 'Isolates the user and target for several turns with a piercing hit and heal each turn.',
      params: [n('amount', 'Piercing damage per turn', 0, 100, { default: 10 }), n('heal', 'Healing per turn', 0, 100, { default: 10 }), turns(5)] },
    garlandThrill: { name: 'Thrill of Battle', text: 'Heals per Chaos stack and gives stun immunity based on the current stacks.',
      params: [n('amount', 'Healing per Chaos stack', 0, 100, { default: 5 })] },
    banish: { name: 'Banish', harmful: true, text: 'Removes a target from active play until they return with their remaining HP.', params: [turns(5)] },
    damage: { name: 'Damage', harmful: true, text: 'Deals damage. Damage reduction and destructible defense take some of it, unless it is piercing.',
      params: [n('amount', 'Damage', 0, 200, { default: 20 }), { key: 'piercing', label: 'Piercing (ignores damage reduction)', kind: 'bool' },
        { key: 'luckPiercing', label: 'Piercing when the skill spends a Luck point on a bleed (Dagger Stab)', kind: 'bool', needs: 'luck' },
        n('executeAt', 'Executes if this hit drops an enemy to this much HP or less', 1, 99, { optional: true }),
        n('stealthExecuteAt', 'Execution threshold when used from Stealth', 1, 99, { optional: true }),
        // Black Wizard (kito, Dec 29): ZAP! on Fractured enemies, NUKE, QUAKE making BANE last longer.
        { key: 'vsKind', label: 'More damage if the user made the target', kind: 'status', optional: true },
        n('vsAmount', 'That much more damage', 0, 100, { optional: true }),
        { key: 'soraBonus', label: 'Required Sora mark for bonus damage', kind: 'text' },
        n('soraBonusAmount', 'Bonus damage against that marked target', 0, 100, { optional: true }),
        n('consume', 'More damage for each of the user\'s other skills on them, then those effects end (NUKE)', 0, 50, { optional: true }),
        // Red Wizard (kito, Dec 30): more Arcane Resonance stacks from this hit.
        n('resonance', 'More Arcane Resonance stacks it gives (needs that passive)', 0, 5, { optional: true }),
        n('extendAfflict', 'Turns its damage adds to the user\'s affliction effects on them (QUAKE)', 0, 3, { optional: true }),
        n('extendMax', 'Most turns those affliction effects can have left', 1, 10, { optional: true })] },
    afflict: { name: 'Affliction damage over time', harmful: true, text: 'Affliction damage now and on each of the user\'s next turns. Goes through damage reduction and destructible defense.',
      params: [n('amount', 'Damage each turn', 0, 100, { default: 5 }), n('turns', 'Hits in all (turns)', 1, 10, { default: 3 }),
        n('damageDown', 'Lower non-affliction damage after each hit', 0, 100, { optional: true }), n('now', 'First hit (blank: same as the others)', 0, 100, { optional: true }), { key: 'once', label: 'All at once (one hit, nothing after)', kind: 'bool' },
        { key: 'delay', label: 'No hit now: the hits start on the user\'s next turn', kind: 'bool' },
        { key: 'noWrath', label: 'Gets no bonus from Wrath of a Snake stacks', kind: 'bool' },
        n('freezes', 'Each later hit also paralyzes their cooldowns for this many turns', 0, 3, { optional: true }),
        { key: 'burnFromStealth', label: 'Each later hit removes 1 random Aether if cast from Stealth', kind: 'bool' },
        { key: 'vsKind', label: 'More damage each hit if the user made the target', kind: 'status', optional: true },
        n('vsAmount', 'That much more damage each hit', 0, 100, { optional: true }),
        n('extraOnHit', 'Extra affliction damage each time the user\'s other skills damage them', 0, 100, { optional: true }),
        n('extraOnHitMax', 'Most extra hits on each enemy each turn', 1, 10, { optional: true }),
        // Red Wizard's Powerful Fire (kito, Dec 30): its later hit also stuns, and plays the skill's follow-up animation.
        n('hitStun', 'Each later hit also stuns them for this many turns', 0, 3, { optional: true }),
        { key: 'hitStunOnly', label: 'That stun stops', kind: 'select', options: [{ value: '', name: 'Every skill' }, { value: 'harmful', name: 'Only harmful skills' }, { value: 'helpful', name: 'Only helpful skills' }] },
        { key: 'tickFx', label: 'Plays the skill\'s follow-up animation on each later hit', kind: 'bool' }] },
    randomFollowup: { name: 'Random follow-up hits', text: 'The user hits a random enemy on each of their next turns.',
      params: [n('amount', 'Damage each hit', 0, 100, { default: 10 }), n('turns', 'Duration including the cast turn', 2, 10, { default: 3 })] },
    channel: { name: 'Damage each turn', harmful: true, text: 'Damage now and on each of the user\'s next turns, `turns` hits in all. Its class decides if a stun or invulnerability stops it.',
      params: [n('amount', 'Damage each hit', 0, 100, { default: 10 }), n('turns', 'Hits in all (turns)', 1, 10, { default: 2 }),
        { key: 'piercing', label: 'Piercing', kind: 'bool' }, { key: 'drainHealth', label: 'Steals health instead of dealing damage', kind: 'bool' },
        { key: 'notAffliction', label: 'Piercing, not affliction, even in an Affliction skill (Dualcast)', kind: 'bool' },
        { key: 'endless', label: 'Keeps hitting every turn until its class ends it (Coil)', kind: 'bool' },
        n('finalDamage', 'Extra piercing damage on the last hit', 0, 100, { optional: true }), n('combo', 'Combo points for the user', 0, 5, { optional: true, needs: 'combo' }),
        { key: 'comboOncePerTurn', label: 'Grant combo points once per turn even across multiple targets', kind: 'bool', needs: 'combo' },
        { key: 'healMissing', label: 'Heals the user this share of their missing health on the last hit (%)', kind: 'percent', optional: true },
        n('lowCooldownUp', 'Each hit on a target at 50 health or less adds this many turns to their cooldowns', 0, 3, { optional: true }),
        n('resonance', 'More Arcane Resonance stacks each hit gives (Dualcast; needs that passive)', 0, 5, { optional: true })] },
    chain: { name: 'Chain', harmful: true, text: 'Hits now, then jumps to a different enemy on each of the user\'s next turns until every enemy has been hit once.',
      params: [n('amount', 'Damage each hit', 0, 100, { default: 15 }), { key: 'piercing', label: 'Piercing', kind: 'bool' }] },
    leech: { name: 'Steal health', harmful: true, text: 'Takes health straight from them and heals the user that much, now and on each of the user\'s next turns. Ignores damage reduction and destructible defense.',
      params: [n('amount', 'Health stolen', 0, 100, { default: 10 }), n('low', 'More at 50 health or less', 0, 50, { optional: true }), turns(5)] },
    bleed: { name: 'Bleed', harmful: true, text: 'Deals piercing damage on each of the user’s next turns. Can require spending Luck points to apply.',
      params: [n('amount', 'Damage each turn', 0, 50, { default: 5 }), turns(5),
        n('luck', 'Luck points it spends', 0, 3, { optional: true }),
        { key: 'noWrath', label: 'Gets no bonus from Wrath of a Snake stacks', kind: 'bool' }] },
    comboStrike: { name: 'Combo finisher', harmful: true, needs: 'combo', text: 'Spends all the user\'s combo points: this much damage for each point.',
      params: [n('perPoint', 'Damage per combo point', 1, 50, { default: 10 }), { key: 'piercing', label: 'Piercing', kind: 'bool' }] },
    stun: { name: 'Stun', harmful: true, text: 'They can\'t use skills. Can stop only their harmful or only their helpful skills.',
      params: [turns(5), { key: 'only', label: 'Stuns', kind: 'select', options: [{ value: '', name: 'Every skill' }, { value: 'harmful', name: 'Only harmful skills' }, { value: 'helpful', name: 'Only helpful skills' }] },
        // Nuclear Strike (Warmech, kito Dec 30): only skills of these damage classes are stunned.
        { ...against, label: 'Only skills of these damage classes are stunned' }] },
    sleep: { name: 'Sleep', harmful: true, text: 'Their skills are stunned and their cooldowns are paralyzed; the next skill that damages them deals extra damage, and any damage wakes them.',
      params: [turns(5), n('bonus', 'Extra damage on the hit that wakes them', 0, 100, { default: 10 })] },
    tax: { name: 'Raise their skill costs', harmful: true, text: 'Their skills cost more random aether. Doesn\'t stack; using it again refreshes it.',
      params: [n('amount', 'More random aether', 1, 5, { default: 1 }), turns(5)] },
    silence: { name: 'Silence', harmful: true, text: 'Their skills keep only their damage, and every new skill they use deals them extra damage.',
      params: [turns(5), n('extra', 'Damage to them for each new skill', 0, 100, { default: 15 })] },
    freeze: { name: 'Paralyze cooldowns', harmful: true, text: 'Every skill of theirs that is cooling down waits this many more turns.', params: [turns(5)] },
    mark: { name: 'Mark', harmful: true, text: 'The next new skill the user uses on them in that time steals this much health from them.',
      params: [n('amount', 'Health stolen', 0, 100, { default: 10 }), turns(5), { key: 'lingers', label: 'Lasts through the user\'s next turn', kind: 'bool' }] },
    expose: { name: 'Expose', harmful: true, text: 'Their damage reduction and invulnerability don\'t work.', params: [turns(5)] },
    burnAether: { name: 'Remove aether', harmful: true, text: 'Removes 1 aether of one of these colours from their team, if they have one.',
      params: [{ key: 'from', label: 'Colours it can take', kind: 'aethers' }] },
    steal: { name: 'Pickpocket items', harmful: true, text: 'Steals different random items, like the Thief: Health Potion, Mana Potion, Knife Sharpener, Iron Ring or Lucky Coin. Can spend Luck points for 1 more item.',
      params: [n('count', 'Items', 1, 5, { default: 1 }), n('luck', 'Luck points it spends for 1 more item', 0, 3, { optional: true, needs: 'luck' })] },
    heal: { name: 'Heal', text: 'Restores health. Can bring a fallen ally back, which can make the skill\'s cooldown longer for good.',
      params: [n('amount', 'Health', 0, 200, { default: 20 }), { key: 'revives', label: 'Can be used on a fallen ally', kind: 'bool' },
        n('cooldownUp', 'Turns added to the cooldown for every revive', 0, 10, { optional: true })] },
    regen: { name: 'Regen', text: 'Heals and cleanses afflictions now and on each of the user\'s next turns.',
      params: [n('amount', 'Health each turn', 0, 100, { default: 15 }), turns(5)] },
    limitDamage: { name: 'Limit damage', harmful: true, text: 'Deals piercing damage equal to the Limit consumed by this skill.', params: [] },
    defense: { name: 'Destructible defense', text: 'Absorbs damage until it is used up or runs out.',
      params: [n('amount', 'Defense', 0, 200, { default: 20 }), turns(10), { key: 'permanent', label: 'Lasts until destroyed', kind: 'bool' }] },
    reduce: { name: 'Damage reduction', text: 'They take this much less damage from each hit (not affliction or piercing damage).',
      params: [n('amount', 'Less damage', 0, 100, { default: 10 }), n('percent', 'Percent reduction', 0, 100, { optional: true }),
        { key: 'unpierceable', label: 'Works on piercing damage', kind: 'bool' }, turns(10), against] },
    invulnerable: { name: 'Invulnerable', text: 'Harmful skills can\'t target them (Bypassing skills still can).',
      params: [turns(5), against, n('luckOnEnd', 'Luck points for the user when it ends', 0, 3, { optional: true, needs: 'luck' })] },
    counter: { name: 'Counter', text: 'The first harmful skill used on them does nothing (Uncounterable skills get through). Can hurt and stun its user.',
      params: [turns(5), n('amount', 'Damage to the countered user', 0, 100, { optional: true }),
        n('lightSwordDamage', 'Piercing damage when spending a Sword of Light', 1, 100, { optional: true }), n('stun', 'Turns the countered user is stunned', 0, 3, { optional: true }), against,
        { key: 'miss', label: 'Shows as a miss (Evasion Guard)', kind: 'bool' },
        // Red Wizard's Reflect (kito, Dec 30).
        { key: 'every', label: 'Counters every enemy who uses a new harmful skill on them, not only the first (Reflect)', kind: 'bool' },
        { key: 'discount', label: 'Skill id of the user\'s that costs 1 less random aether next turn for each enemy countered (free at 3)', kind: 'text', max: 60 }] },
    reflect: { name: 'Reflect', text: 'The first harmful skill used on them lands on its user instead (Unreflectable skills get through).',
      params: [turns(5), against] },
    ignore: { name: 'Ignore', text: 'They ignore stuns, damage or other harmful effects from the enemy team (True skills can\'t be ignored).',
      params: [turns(5), { key: 'what', label: 'Ignores', kind: 'select', options: [{ value: 'stun', name: 'Stuns and sleep' }, { value: 'damage', name: 'Damage' },
        { value: 'nonDamage', name: 'Harmful non-damage effects' }, { value: 'harmful', name: 'Every harmful effect' },
        { value: 'helpful', name: 'Helpful effects' }, { value: 'affliction', name: 'Affliction damage' }] },
        { key: 'lightWaveOnly', label: 'Only during the improved Wave of Light', kind: 'bool' }] },
    boost: { name: 'Extra damage', text: 'Their skills deal this much more damage (not affliction damage). Stacks.',
      params: [n('amount', 'More damage', 0, 50, { default: 5 }), turns(10)] },
    temper: { name: 'Extra damage on the next hit', text: 'Their next non-affliction hit deals this much more. Stacks; each hit uses one stack, so a multi-hit skill uses one per hit. Lasts until used (Temper).',
      params: [n('amount', 'More damage', 1, 50, { default: 5 }), { key: 'all', label: 'Also works on affliction damage', kind: 'bool' }] },
    cleanse: { name: 'Cleanse', text: 'Takes effects off them: every harmful one, every helpful one, or every one of a kind.',
      params: [{ key: 'kind', label: 'Takes off', kind: 'select', options: [{ value: 'harmful', name: 'Every harmful effect from enemies' },
        { value: 'helpful', name: 'Every helpful effect from their own team' }, ...STATUS_KINDS.map(kind => ({ value: kind.id, name: `Every ${kind.name} effect` }))] }] },
    mode: { name: 'State', text: 'Puts the user (or target) in a named state for a while. Other skills can change while it is on (see "While a state is on").',
      params: [{ key: 'label', label: 'State name', kind: 'text', max: 30 }, turns(10), { key: 'lingers', label: 'Lasts through the user\'s next turn', kind: 'bool' }] },
    fastChannel: { name: 'Finish next channel instantly', text: 'The user’s next harmful channeled skill deals all hits immediately. Until then, the user’s other skills can cost more random aether (Stop Time).',
      params: [n('tax', 'Extra random aether on the user\'s other skills until then', 0, 5, { optional: true })] },
    // Kraken (kito, Dec 28).
    blind: { name: 'Blind', harmful: true, text: 'Their next harmful skill misses and does nothing. Lasts until it makes them miss. With damage classes ticked, only skills of those classes miss. Blinding them again doesn\'t stack.',
      params: [against, n('turns', 'Turns (blank: until it makes them miss)', 1, 5, { optional: true }),
        { key: 'full', label: 'Fully blinded: every harmful skill misses for its turns, of any class (Metsubushi)', kind: 'bool' }] },
    soak: { name: 'Take more damage', harmful: true, text: 'They take this much more damage from every hit of skills of these classes, whoever uses them (Waterga).',
      params: [n('amount', 'More damage', 1, 50, { default: 5 }), turns(5), against] },
    snare: { name: 'Counter their next skill', harmful: true, text: 'The first harmful skill they use is countered: it does nothing, and they take damage and can be blinded (Tentacle Counter). Uncounterable skills get through.',
      params: [turns(5), n('amount', 'Damage to them when it counters', 0, 100, { optional: true }),
        { key: 'blindsAll', label: 'Blinds them for every class of skill when it counters', kind: 'bool' }] },
    redirect: { name: 'Draw attacks', text: 'Harmful skills the enemy uses on this character\'s team land on them instead (Ink Defense).',
      params: [turns(5), { key: 'blinds', label: 'Blinds whoever uses a harmful skill on them', kind: 'bool' }] },
    // Ninja (kito, Dec 29).
    stealth: { name: 'Stealth', text: 'An invulnerability nothing gets through, Bypassing skills included. It lasts through the user\'s next turn and ends as soon as they use a new skill.',
      params: [turns(5)] },
    // Master (kito, Dec 29).
    reflectMark: { name: 'Mark for a reflect', harmful: true, text: 'Marks them, hidden from their team. For these turns, the first new enemy harmful skill used on the user is reflected to them (Reflecting Strike).',
      params: [turns(3)] },
    retaliate: { name: 'Strike back', text: 'While the destructible defense from this same skill holds on them, any enemy that uses a new skill on them takes this much damage, once per enemy (Retaliatory Strikes).',
      params: [n('amount', 'Damage', 1, 50, { default: 15 }), turns(5)] },
    endure: { name: 'Can\'t drop below 1 health', text: 'Their health can\'t be reduced below 1 (Awakening Breath).', params: [turns(5)] },
    // Knight (kito, Dec 29).
    taunt: { name: 'Taunt', harmful: true, text: 'Their new harmful skills can only target the user, a skill on the whole team included (Sword Lunge).',
      params: [turns(3)] },
    cancelActive: { name: 'Cancel their skills', harmful: true, text: 'Their harmful effects that aren\'t Instant (Ongoing, Control and Channeled) end now (Shield Throw).',
      params: [] },
    bounce: { name: 'Bounce to another enemy', harmful: true, text: 'As the user ends their next turn, this skill\'s other effects on the target land again on a random different enemy (Shield Throw keeps its own lighter bounce in a Rework).',
      params: [] },
    ruse: { name: 'Sure dodge (Ruse)', text: 'For 1 turn, the next enemy harmful skill used on the user misses them, unless they already hold that (Shield Slam).',
      params: [] },
    caltrops: { name: 'Caltrops', harmful: true, text: 'Permanently, each time they use a new harmful skill they take this much piercing damage. Stacks.',
      params: [n('amount', 'Piercing damage', 1, 20, { default: 3 })] },
    // Black Wizard (kito, Dec 29): QUAKE and ZAP!. On their own they do nothing; his other skills check for them.
    fracture: { name: 'Fractured', harmful: true, text: 'Marks them Fractured. Another skill of the user\'s can deal them more damage ("More damage if the user made the target": Fractured).',
      params: [turns(5)] },
    electrify: { name: 'Electrified', harmful: true, text: 'Marks them Electrified. Another skill of the user\'s can deal them more damage ("More damage if the user made the target": Electrified).',
      params: [turns(5)] },
    // White Wizard (kito, Dec 30).
    mend: { name: 'Heal each turn', text: 'Heals them now and as the user ends each of their next turns (Focused Holy on an ally).',
      params: [n('amount', 'Health each turn', 0, 100, { default: 15 }), turns(5)] },
    guardian: { name: 'Guardian angel', text: 'Heals them each turn. If they would die while it lasts, their health is set to the amount below instead, they are invulnerable for 1 turn, and it ends (Guardian Spirit).',
      params: [n('amount', 'Health each turn', 0, 100, { default: 15 }), turns(5), n('revive', 'Health they are saved at', 1, 100, { default: 30 })] },
    cap: { name: 'Damage cap', text: 'The next enemy skills that damage them deal this much damage to them at most (each skill, all its hits together). Ends when used up (Protera).',
      params: [n('amount', 'Most damage', 0, 100, { default: 25 }), n('count', 'Skills it works on', 1, 10, { default: 3 }), n('healBonus', 'Extra HP per heal', 1, 100, { optional: true })] },
    // Warmech (kito, Dec 30).
    timedHit: { name: 'Timed strike (mark)', harmful: true, text: 'Marks them (Locked On). As the user ends the mark\'s last turn it strikes: damage (more if the user has them stunned), then a stun. Unless it bypasses invulnerability, it needs them targetable then.',
      params: [n('amount', 'Damage when it strikes', 0, 200, { default: 15 }), turns(5), { key: 'bypass', label: 'Its damage bypasses invulnerability', kind: 'bool' },
        n('stunBonus', 'More damage if the user has them stunned', 0, 100, { optional: true }),
        n('stun', 'Turns it stuns them when it strikes', 0, 5, { optional: true }), { ...against, label: 'That stun stops only these damage classes' }] },
    thorns: { name: 'Hit back at attackers', text: 'Whenever an enemy uses a new harmful skill on them, that enemy takes this much damage (affliction damage from an Affliction skill: War Lasers).',
      params: [n('amount', 'Damage', 1, 100, { default: 10 }), turns(5)] },
    lightGuard: { name: 'Sword of Light retaliation', text: 'Spends one Sword of Light to deal piercing damage to the first enemy to use a new harmful skill on the target.',
      params: [turns(5), n('lightSwordDamage', 'Piercing damage', 1, 100, { default: 20 })] },
    blowback: { name: 'Blast the first attacker', text: 'The first enemy to use a new harmful skill on them in that time takes this much damage, and the marks of the skill named below on that enemy strike at once (War Booster Blowback).',
      params: [n('amount', 'Damage', 1, 100, { default: 40 }), turns(3), { key: 'detonates', label: 'Skill id whose marks strike at once', kind: 'text', max: 60 }] },
    busy: { name: 'Can\'t use new skills', text: 'They can\'t use a new skill while it lasts (Swarm of Bats puts it on the user).', params: [turns(5)] },
    combo: { name: 'Combo points', needs: 'combo', text: 'Gives combo points, up to the passive\'s most.', params: [n('amount', 'Points', 1, 10, { default: 1 })] },
    luck: { name: 'Luck points', needs: 'luck', text: 'Gives Luck points, up to the passive\'s most (Thief Gloves).', params: [n('amount', 'Points', 1, 5, { default: 1 })] },
  };

  /** Conditions any effect can have. */
  const CONDITIONS = [
    n('below', 'Only if the target has this much health or less', 1, 99, { optional: true }),
    n('above', 'Only if the target has more health than this', 1, 99, { optional: true }),
    n('userBelow', 'Only if the user has this much health or less', 1, 99, { optional: true }),
    { key: 'ifHas', label: 'Only if the target is', kind: 'status', optional: true },
    { key: 'ifNot', label: 'Only if the target is not', kind: 'status', optional: true },
    { key: 'garlandChained', label: 'Only if the target is bound by the user’s Chain Impact', kind: 'bool' },
    { key: 'soraMark', label: 'Only if the target has this Sora mark from the user', kind: 'text' },
    n('chance', 'Chance it happens (%)', 1, 100, { optional: true }),
    // Red Wizard (kito, Dec 30): Powerful Fire after Thunder Bolt, and back.
    { key: 'ifUsedLastTurn', label: 'Only if the user used this skill (its id) on their last turn', kind: 'text', max: 60 },
    { key: 'unlessUsedLastTurn', label: 'Only if the user did not use this skill (its id) on their last turn', kind: 'text', max: 60 },
    // For a skill used on "One ally or one enemy" (Focused Holy): which side this effect is for.
    { key: 'side', label: 'Only on', kind: 'select', options: [{ value: '', name: 'Either side' }, { value: 'ally', name: 'An ally' }, { value: 'enemy', name: 'An enemy' }] },
  ];

  const SKILL_FIELDS = {
    count: n('count', 'How many (random targets)', 1, 3, { default: 2 }),
    hits: n('hits', 'Times it is used each turn', 1, 3, { default: 1 }),
    combo: n('combo', 'Combo points it needs to be used', 0, 10, { optional: true, needs: 'combo' }),
  };

  // ---- Checking what a maker saved. Every function returns clean data plus a list of problems in plain words.
  const text = (value, max) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const slug = value => text(value, 60).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  function int(value, min, max) {
    if (value === '' || value === null || value === undefined) return undefined;
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return undefined;
    return Math.max(min, Math.min(max, number));
  }
  const art = (value, fallback) => (typeof value === 'string' && ART.test(value) ? value : fallback);
  const classesOf = list => {
    const names = new Set((Array.isArray(list) ? list : String(list || '').split(',')).map(name => text(name, 24)).map(name => (name === 'Action' ? 'Ongoing' : name)));
    return [DAMAGE_CLASSES.find(name => names.has(name)) || 'Tactical', ACTION_TYPES.find(name => names.has(name)) || 'Instant',
      ...TAGS.filter(name => names.has(name))];
  };

  function cleanEffect(raw, where, problems, passive) {
    const type = String(raw?.type || '');
    const spec = EFFECTS[type];
    if (!spec) { problems.push(`${where}: pick what the effect does.`); return null; }
    if (spec.needs === 'combo' && !passive?.comboMax) problems.push(`${where}: ${spec.name} needs a passive that stores combo points.`);
    if ((spec.needs === 'luck' || (type === 'bleed' && Number(raw?.luck) > 0)) && !passive?.luckMax) problems.push(`${where}: ${spec.name} needs a passive that stores Luck points.`);
    const effect = type === 'fastChannel' || type === 'caltrops' ? { type, permanent: true } : { type };
    for (const param of [...spec.params, ...CONDITIONS]) {
      const value = raw?.[param.key];
      if (param.kind === 'int') {
        const number = int(value, param.min, param.max);
        if (number === undefined) { if (!param.optional) effect[param.key] = param.default ?? param.min; continue; }
        if (param.optional && number === 0 && param.key !== 'now') continue;
        if (param.needs === 'combo' && !passive?.comboMax) continue;
        if (param.needs === 'luck' && !passive?.luckMax) continue;
        effect[param.key] = number;
      } else if (param.kind === 'percent') {
        const number = int(value, 0, 100);
        if (number) effect[param.key] = number / 100;
      } else if (param.kind === 'bool') {
        if (param.needs === 'luck' && !passive?.luckMax) continue;
        if (value === true || value === 'true' || value === 'on') effect[param.key] = true;
      } else if (param.kind === 'select') {
        const option = param.options.find(entry => entry.value === value);
        if (option?.value) effect[param.key] = option.value;
        else if (!param.options.some(entry => entry.value === '')) effect[param.key] = param.options[0].value;
      } else if (param.kind === 'status') {
        if (STATUS_KINDS.some(kind => kind.id === value)) effect[param.key] = value;
      } else if (param.kind === 'classes') {
        const list = (Array.isArray(value) ? value : []).filter(name => DAMAGE_CLASSES.includes(name));
        if (list.length) effect[param.key] = [...new Set(list)];
      } else if (param.kind === 'aethers') {
        const list = (Array.isArray(value) ? value : []).filter(name => AETHER.includes(name));
        effect[param.key] = list.length ? [...new Set(list)] : [...AETHER];
      } else if (param.kind === 'text') {
        const name = text(value, param.max || 30);
        if (name) effect[param.key] = name;
      }
    }
    if (type === 'defense' && effect.permanent) delete effect.turns;
    if (type === 'mode') {
      // The state's name shows in battle; its id (kept by a Rework) links it to the skills that change while it is on.
      if (!effect.label) problems.push(`${where}: give the state a name.`);
      effect.mode = slug(raw?.mode || effect.label) || 'state';
      if (!effect.label) effect.label = effect.mode;
    }
    if (type === 'busy') effect.label = text(raw?.label, 40) || undefined;
    const on = RECIPIENTS.find(entry => entry.id === raw?.on)?.id;
    if (on && on !== 'target') effect.on = on;
    if (['randomEnemy', 'otherEnemy', 'randomAlly', 'otherAlly'].includes(on)) {
      const count = int(raw?.count, 1, 3);
      if (count && count > 1) effect.count = count;
    }
    if ((type === 'combo' || type === 'luck') && !effect.on) effect.on = 'self';
    if (type === 'afflict' && effect.once) delete effect.turns;
    return effect;
  }

  const MODE_KEYS = ['cost', 'cooldown', 'hits', 'scale', 'target', 'classes', 'effects', 'steals'];
  function cleanCost(list) {
    return (Array.isArray(list) ? list : []).filter(type => COST_TYPES.includes(type)).slice(0, 5);
  }

  /** One skill. `base` is the skill as it was (Rework): what the maker can't change is kept from it. */
  function cleanSkill(raw, where, problems, passive, base = null) {
    const skill = base ? JSON.parse(JSON.stringify(base)) : {};
    skill.name = text(raw?.name, 40);
    if (!skill.name) problems.push(`${where}: give the skill a name.`);
    skill.icon = art(raw?.icon, base?.icon || PLACEHOLDER.icon);
    skill.cost = cleanCost(raw?.cost);
    skill.cooldown = int(raw?.cooldown, 0, 10) ?? 0;
    const tagsOnly = Array.isArray(raw?.classes) && raw.classes.every(name => TAGS.includes(name));
    skill.classes = base?.classes?.length === 1 && base.classes[0] === 'Invisible' && tagsOnly
      ? TAGS.filter(name => raw.classes.includes(name))
      : classesOf(raw?.classes);
    skill.target = TARGETS.find(entry => entry.id === raw?.target)?.id || 'enemy';
    delete skill.count; delete skill.hits; delete skill.requires; delete skill.bonus; delete skill.revives; delete skill.ignoresInvulnerable;
    if (['randomEnemies'].includes(skill.target)) skill.count = int(raw?.count, 1, 3) ?? 2;
    const hits = int(raw?.hits, 1, 3);
    if (hits > 1) skill.hits = hits;
    const combo = int(raw?.requires?.combo, 0, 10);
    if (combo && passive?.comboMax) skill.requires = { combo };
    // Katana: only from Stealth. A Rework keeps it as it is.
    if (base?.requires?.stealth) skill.requires = { ...(skill.requires || {}), stealth: true };
    // Shield Slam and Shield Guard: not without his shield. A Rework keeps it as it is.
    if (base?.requires?.notMode) skill.requires = { ...(skill.requires || {}), notMode: base.requires.notMode, ...(base.requires.reason ? { reason: base.requires.reason } : {}) };
    if (base?.requires?.limitBreak) skill.requires = { ...(skill.requires || {}), limitBreak: true };
    if (base?.requires?.reaper) skill.requires = { ...(skill.requires || {}), reaper: true };
    if (base?.requires?.soraMark) skill.requires = { ...(skill.requires || {}), soraMark: base.requires.soraMark };
    const effects = (Array.isArray(raw?.effects) ? raw.effects : []).slice(0, 8)
      .map((effect, i) => {
        const cleaned = cleanEffect(effect, `${where}, effect ${i + 1}`, problems, passive);
        const original = base?.effects?.[i];
        if (cleaned?.type === 'channel' && original?.type === 'channel' && original.finish) cleaned.finish = structuredClone(original.finish);
        if (cleaned?.type === 'afflict' && original?.type === 'afflict' && original.skipCastTick) cleaned.skipCastTick = true;
        return cleaned;
      }).filter(Boolean);
    if (!effects.length) problems.push(`${where}: add at least one effect.`);
    skill.effects = effects;
    if (effects.some(effect => effect.type === 'heal' && effect.revives)) {
      skill.revives = true;
      if (!['ally', 'other'].includes(skill.target)) problems.push(`${where}: a heal that brings back fallen allies needs the target "One ally or yourself" or "One ally (not yourself)".`);
    }
    if (skill.classes[0] === 'Tactical' && effects.some(effect => ['damage', 'limitDamage', 'afflict', 'channel', 'chain', 'comboStrike', 'bleed', 'leech'].includes(effect.type) && effect.on !== 'self')) {
      problems.push(`${where}: Tactical skills deal no damage. Pick Physical, Magical, Mental or Affliction, or take out its damage.`);
    }
    if (raw?.bonus?.mode && int(raw.bonus.damage, 1, 50)) skill.bonus = { mode: slug(raw.bonus.mode), damage: int(raw.bonus.damage, 1, 50) };
    // While a state is on: the skill's cost, cooldown, hits, target, classes or effects can change.
    const modes = {};
    for (const [name, change] of Object.entries(raw?.modes && typeof raw.modes === 'object' ? raw.modes : {}).slice(0, 3)) {
      const key = slug(name);
      if (!key) continue;
      const out = {};
      if (Array.isArray(change?.cost)) out.cost = cleanCost(change.cost);
      if (change?.cooldown !== undefined && change.cooldown !== '') out.cooldown = int(change.cooldown, 0, 10);
      if (int(change?.hits, 1, 3) > 1) out.hits = int(change.hits, 1, 3);
      if (change?.scale !== undefined && change.scale !== '') out.scale = (int(change.scale, 10, 100) ?? 100) / 100;
      if (TARGETS.some(entry => entry.id === change?.target)) out.target = change.target;
      if (Array.isArray(change?.classes) && change.classes.length) out.classes = classesOf(change.classes);
      if (int(change?.steals, 1, 5)) out.steals = int(change.steals, 1, 5);
      if (Array.isArray(change?.effects) && change.effects.length) {
        out.effects = change.effects.slice(0, 8).map((effect, i) => cleanEffect(effect, `${where}, "${name}" effect ${i + 1}`, problems, passive)).filter(Boolean);
      }
      // A Rework keeps the parts of a state change the maker doesn't show (none today; kept for safety).
      const kept = base?.modes?.[key] ? Object.fromEntries(Object.entries(base.modes[key]).filter(([k]) => !MODE_KEYS.includes(k))) : {};
      if (Object.keys(out).length) modes[key] = { ...kept, ...out };
    }
    if (Object.keys(modes).length) skill.modes = modes; else delete skill.modes;
    const description = text(raw?.description, 700);
    skill.description = description || describe(skill);
    return skill;
  }

  function cleanPassive(raw, base = null) {
    // 'keep': a Rework keeps the passive as it works now (Spellbook, Jack of All Trades) and only changes its words.
    const kind = raw?.kind === 'keep' ? undefined : raw?.kind;
    if (!raw || (!kind && !base) || kind === 'none') return null;
    const passive = base ? JSON.parse(JSON.stringify(base)) : {};
    passive.name = text(raw.name, 40) || passive.name || 'Passive';
    passive.description = text(raw.description, 600) || passive.description || '';
    passive.icon = art(raw.icon, passive.icon || PLACEHOLDER.icon);
    delete passive.comboMax; delete passive.luckMax; delete passive.luckStart;
    if (kind === 'combo' || (!kind && base?.comboMax)) passive.comboMax = int(raw.comboMax, 1, 10) ?? base?.comboMax ?? 5;
    if (kind === 'luck' || (!kind && base?.luckMax)) {
      passive.luckMax = int(raw.luckMax, 1, 5) ?? base?.luckMax ?? 3;
      passive.luckStart = Math.min(passive.luckMax, int(raw.luckStart, 0, 5) ?? base?.luckStart ?? 0);
    }
    if (!passive.description) {
      passive.description = passive.comboMax ? `Stores up to ${passive.comboMax} combo points.`
        : passive.luckMax ? `Begins battle with ${passive.luckStart} Luck point${passive.luckStart === 1 ? '' : 's'} and can store up to ${passive.luckMax}.` : '';
    }
    return passive;
  }

  /**
   * The unlock mission. { wins, inRow, groups, characters, need ('any' or 'all'), modes }: win `wins` battles (in a row,
   * if `inRow`) in these modes with a team that has a character of these groups or these characters.
   */
  function missionModes(values) {
    const allowed = (Array.isArray(values) ? values : []).filter(id => MODES.some(mode => mode.id === id));
    return allowed.length ? [...new Set(allowed)] : MODES.map(mode => mode.id);
  }
  function cleanMission(raw, fighter, rosterIds = []) {
    if (!raw || raw.none) return null;
    const wins = int(raw.wins, 1, 100) ?? 5;
    const groups = (Array.isArray(raw.groups) ? raw.groups : []).filter(id => GROUPS.some(group => group.id === id));
    // Built-in missions can refer to a fighter who has not been launched yet.
    const pending = (fighter.mission?.characters || []).filter(id => !rosterIds.includes(id));
    const selected = (Array.isArray(raw.characters) ? raw.characters : []).filter(id => rosterIds.includes(id) && id !== fighter.id);
    const characters = [...new Set([...pending, ...selected])].slice(0, 6);
    if (fighter.mission?.each && !characters.length) return null;
    const mission = {
      id: fighter.id, name: text(raw.name, 60) || `Unlock ${fighter.name}`, wins, inRow: Boolean(raw.inRow),
      groups, characters, need: raw.need === 'all' && characters.length > 1 ? 'all' : 'any', modes: missionModes(raw.modes),
    };
    const minLevel = Number(raw.minLevel ?? fighter.mission?.minLevel ?? 1);
    if (Number.isInteger(minLevel) && minLevel >= 1 && minLevel <= 46 && (minLevel - 1) % 5 === 0) mission.minLevel = minLevel;
    if (fighter.mission?.streak) mission.streak = fighter.mission.streak;
    if (fighter.mission?.each) mission.each = true;
    if (fighter.mission?.encounter) mission.encounter = true;
    if (fighter.mission?.requiresMission) mission.requiresMission = fighter.mission.requiresMission;
    mission.text = text(raw.text, 300) || missionText(mission);
    return mission;
  }
  function missionText(mission, names = id => id) {
    const who = [...mission.groups.map(id => (id === 'job' ? 'a job character' : id === 'hero' ? 'a hero' : 'a boss')),
      ...(mission.need === 'all' && mission.characters.length > 1 ? [mission.characters.map(names).join(' and ')] : mission.characters.map(names))];
    const modeNames = missionModes(mission.modes).map(id => MODES.find(mode => mode.id === id).name);
    if (mission.each) return `Win ${mission.wins} battles in a row in ${modeNames.join(' or ')} with each required character: ${mission.characters.map(names).join(', ')}.`;
    return `Win ${mission.wins} battle${mission.wins === 1 ? '' : 's'}${mission.inRow ? ' in a row' : ''}${who.length ? ` with ${who.join(' or ')} on your team` : ''}` +
      ` in ${modeNames.join(' or ')} games.${mission.inRow ? ` A loss${who.length ? ' with them on your team' : ''} starts the count again.` : ''}`;
  }

  /**
   * A whole character as the maker sent it. `base` is the live character for a Rework (its id, art and the parts the maker
   * can't show stay). Returns { fighter, problems }.
   */
  function cleanCharacter(body, { base = null, rosterIds = [] } = {}) {
    const problems = [];
    const name = text(body?.name, 30);
    if (!name) problems.push('Give the character a name.');
    const fighter = base ? JSON.parse(JSON.stringify(base)) : { id: `made-${slug(name) || 'character'}` };
    fighter.name = name || fighter.name || 'New character';
    fighter.description = text(body?.description, 700) || fighter.description || '';
    fighter.job = text(body?.job, 30) || fighter.job || 'Job';
    fighter.group = GROUPS.find(group => group.id === body?.group)?.id || fighter.group || 'job';
    fighter.mainAether = AETHER.includes(body?.mainAether) ? body.mainAether : fighter.mainAether || 'strength';
    fighter.portrait = art(body?.portrait, fighter.portrait || PLACEHOLDER.portrait);
    const render = art(body?.render, fighter.render || '');
    if (render) fighter.render = render; else delete fighter.render;
    fighter.unlock = fighter.unlock || 'None';
    const passive = cleanPassive(body?.passive, base?.passive || null);
    if (passive) fighter.passive = passive; else delete fighter.passive;
    const rawSkills = Array.isArray(body?.skills) ? body.skills : [];
    if (base) {
      // Rework: every skill the character has (the four slots and their alternate versions), matched by id.
      const byId = new Map(rawSkills.filter(skill => skill && typeof skill.id === 'string').map(skill => [skill.id, skill]));
      const rework = (skill, where) => (byId.has(skill.id) ? cleanSkill(byId.get(skill.id), where, problems, fighter.passive, skill) : skill);
      fighter.skills = fighter.skills.map((skill, i) => {
        const next = rework(skill, `Skill ${i + 1}`);
        if (skill.jack) next.jack = Object.fromEntries(Object.entries(skill.jack).map(([key, alt]) => [key, rework(alt, `${skill.name} (${key})`)]));
        if (skill.swap) next.swap = rework(skill.swap, `${skill.name} (swap)`);
        // The Ninja's slot 3: each of her tools (the slot itself is the first one).
        if (skill.tools) next.tools = skill.tools.map(tool => rework(tool, tool.id === skill.id ? `Skill ${i + 1}` : `${skill.name} (tool)`));
        return next;
      });
    } else {
      if (rawSkills.length !== 4) problems.push('A character has exactly four skills.');
      fighter.skills = rawSkills.slice(0, 4).map((skill, i) => {
        const clean = cleanSkill(skill, `Skill ${i + 1}`, problems, fighter.passive);
        clean.id = `${fighter.id}-${slug(clean.name) || `skill-${i + 1}`}`;
        return clean;
      });
      const ids = fighter.skills.map(skill => skill.id);
      fighter.skills.forEach((skill, i) => { if (ids.indexOf(skill.id) !== i) skill.id = `${skill.id}-${i + 1}`; });
    }
    const mission = cleanMission(body?.mission, fighter, rosterIds);
    if (mission) {
      fighter.mission = mission;
      fighter.unlock = base?.mission && base.unlock && mission.text === base.mission.text ? base.unlock : `Mission: ${mission.name}`;
    } else if (!base?.mission) { delete fighter.mission; fighter.unlock = 'None'; }
    else if (base.mission.each && body?.mission && !body.mission.none) problems.push('Select at least one character for the separate win streaks.');
    return { fighter, problems };
  }

  // ---- Plain sentences for a skill the maker didn't describe.
  const RECIPIENT_WORDS = { self: 'the user', randomEnemy: 'a random enemy', otherEnemy: 'a different random enemy', otherEnemies: 'the other enemies',
    enemies: 'all enemies', allies: 'the user\'s team', otherAllies: 'the user\'s allies', randomAlly: 'a random ally', otherAlly: 'a random teammate' };
  const TARGET_WORDS = { enemy: 'one enemy', twoEnemies: 'two enemies', randomEnemy: 'a random enemy', randomEnemies: 'random enemies', enemies: 'all enemies',
    self: 'the user', ally: 'one ally', other: 'one ally', twoAllies: 'two allies', randomAlly: 'a random ally', randomOther: 'a random ally',
    allies: 'the user\'s team', others: 'the user\'s allies', everyone: 'everyone', anyone: 'one ally or one enemy' };
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const STATUS_NAME = kind => STATUS_KINDS.find(entry => entry.id === kind)?.name || kind;
  function sentence(effect, who) {
    const t = effect.turns || 1;
    switch (effect.type) {
      case 'limitDamage': return `Deals piercing damage to ${who} equal to the Limit consumed.`;
      case 'damage': return `Deals ${effect.amount}${effect.piercing ? ' piercing' : ''} damage to ${who}${effect.luckPiercing && !effect.piercing ? ' (piercing when it spends a Luck point)' : ''}${
        effect.vsKind && effect.vsAmount ? ` and ${effect.vsAmount} more to ${STATUS_NAME(effect.vsKind)} enemies` : ''}.${
        effect.consume ? ` For each of the user's other skills affecting ${who}, it deals ${effect.consume} more and ends those effects.` : ''}${
        effect.extendAfflict ? ` Its damage adds ${plural(effect.extendAfflict, 'turn')} to the user's affliction effects on them, up to ${plural(effect.extendMax || 3, 'turn')} left.` : ''}${
        effect.executeAt ? ` Executes an enemy if this hit drops them to ${effect.executeAt} HP or less.` : ''}${
        effect.stealthExecuteAt ? ` From Stealth, executes if the hit drops them to ${effect.stealthExecuteAt} HP or less.` : ''}`;
      case 'slow': return `Slows ${who} for ${plural(t, 'turn')}.`;
      case 'boltStun': return `Stuns ${who} for ${plural(t, 'turn')}, fully if Slowed and otherwise for helpful skills only.`;
      case 'fog': return `Covers ${who} in Fog for ${plural(t, 'turn')}.`;
      case 'execute': return `Instantly defeats ${who} if the user has Fog and they are fully stunned by the user's Bolt.`;
      case 'fracture': return `${who[0].toUpperCase()}${who.slice(1)} are Fractured for ${plural(t, 'turn')}.`;
      case 'electrify': return `${who[0].toUpperCase()}${who.slice(1)} are Electrified for ${plural(t, 'turn')}.`;
      case 'afflict': return effect.once ? `Deals ${effect.amount} affliction damage to ${who}.`
        : effect.delay ? `Deals ${effect.amount} affliction damage to ${who} on each of the user's next ${plural(t - 1, 'turn')}.`
        : `Deals ${effect.now ?? effect.amount} affliction damage to ${who}, then ${effect.amount} each turn for ${plural(t - 1, 'turn')}.${effect.burnFromStealth ? ` If cast from Stealth, each later hit removes 1 random Aether from ${who}'s team.` : ''}${effect.extraOnHit ? ` While it lasts, each time the user's other skills damage them they take ${effect.extraOnHit} more affliction damage (up to ${plural(effect.extraOnHitMax || 1, 'time')} each turn).` : ''}${
          effect.vsKind && effect.vsAmount ? ` Each hit deals ${effect.vsAmount} more to ${STATUS_NAME(effect.vsKind)} enemies.` : ''}`;
      case 'randomFollowup': return `Hits a random enemy for ${effect.amount} on each of the next ${plural(t - 1, 'turn')}.`;
      case 'channel': if (effect.endless) return `Deals ${effect.amount}${effect.piercing ? ' piercing' : ''} damage to ${who} every turn until it ends.`;
        return `Deals ${effect.amount}${effect.piercing ? ' piercing' : ''} damage to ${who} each turn for ${plural(t, 'turn')}.`;
      case 'chain': return `Deals ${effect.amount}${effect.piercing ? ' piercing' : ''} damage to ${who}, then jumps to a different enemy each turn until every enemy has been hit.`;
      case 'leech': return `Steals ${effect.amount} health from ${who}${t > 1 ? ` each turn for ${plural(t, 'turn')}` : ''}${effect.low ? ` (${effect.amount + effect.low} at 50 health or less)` : ''}.`;
      case 'bleed': return effect.luck
        ? `Spends ${plural(effect.luck, 'Luck point')} to make ${who} bleed for ${effect.amount} piercing damage each turn for ${plural(t, 'turn')}.`
        : `Deals ${effect.amount} piercing damage to ${who} on each of the user's next ${plural(t, 'turn')}.`;
      case 'comboStrike': return `Spends all combo points to deal ${effect.perPoint} damage per point to ${who}.`;
      case 'stun': return `Stuns ${effect.only ? `the ${effect.only} skills of ` : ''}${who} for ${plural(t, 'turn')}.`;
      case 'sleep': return `Puts ${who} to sleep for ${plural(t, 'turn')}: their skills are stunned, their cooldowns are paralyzed, and the next damaging skill on them deals ${effect.bonus} more and wakes them.`;
      case 'tax': return `${who[0].toUpperCase()}${who.slice(1)}'s skills cost ${effect.amount} more random aether for ${plural(t, 'turn')}.`;
      case 'silence': return `Silences ${who} for ${plural(t, 'turn')}: their skills keep only their damage and each new skill they use deals them ${effect.extra} damage.`;
      case 'freeze': return `Paralyzes ${who}'s cooldowns for ${plural(t, 'turn')}.`;
      case 'mark': return `The next new skill the user uses on ${who} steals ${effect.amount} health from them.`;
      case 'expose': return `${who[0].toUpperCase()}${who.slice(1)} can't reduce damage or become invulnerable for ${plural(t, 'turn')}.`;
      case 'burnAether': return `Removes 1 aether from ${who}'s team.`;
      case 'steal': return `Steals ${plural(effect.count || 1, 'random item')} from ${who}${effect.luck ? ` (1 more if the user spends ${plural(effect.luck, 'Luck point')})` : ''}.`;
      case 'heal': return `Heals ${who} ${effect.amount} health${effect.revives ? '. Can bring back a fallen ally' : ''}.`;
      case 'mend': return `Heals ${who} ${effect.amount} health now and each turn for ${plural(t, 'turn')} in all.`;
      case 'guardian': return `Gives ${who} a guardian angel for ${plural(t, 'turn')}: it heals them ${effect.amount} each turn, and if they die their health is set to ${effect.revive || 30} instead, they are invulnerable for 1 turn and it ends.`;
      case 'cap': return `The next ${plural(effect.count || 1, 'enemy damaging skill')} on ${who} deal${(effect.count || 1) === 1 ? 's' : ''} ${effect.amount} damage at most.${effect.healBonus ? ` While it lasts, healing effects restore ${effect.healBonus} extra health to them.` : ''}`;
      case 'regen': return `Heals ${who} ${effect.amount} health and cleanses their afflictions each turn for ${plural(t, 'turn')}.`;
      case 'defense': return `Gives ${who} ${effect.amount} destructible defense for ${plural(t, 'turn')}.`;
      case 'reduce': return `Gives ${who} ${effect.percent ? `${effect.percent}%` : effect.amount} damage reduction${effect.against ? ` against ${effect.against.join(' and ')} skills` : ''} for ${plural(t, 'turn')}.`;
      case 'invulnerable': return `Makes ${who} invulnerable${effect.against ? ` to ${effect.against.join(' and ')} skills` : ''} for ${plural(t, 'turn')}.`;
      case 'counter': return `${who[0].toUpperCase()}${who.slice(1)} counters ${effect.every ? 'every enemy who uses a new harmful skill on them' : 'the first harmful skill used on them'} for ${plural(t, 'turn')}.`;
      case 'reflect': return `${who[0].toUpperCase()}${who.slice(1)} reflects the first harmful skill used on them for ${plural(t, 'turn')}.`;
      case 'ignore': return `${who[0].toUpperCase()}${who.slice(1)} ignores ${{ stun: 'stuns', damage: 'damage', nonDamage: 'harmful non-damage effects', helpful: 'helpful effects', affliction: 'affliction damage' }[effect.what] || 'harmful effects'} for ${plural(t, 'turn')}.`;
      case 'boost': return `${who[0].toUpperCase()}${who.slice(1)} deals ${effect.amount} more damage for ${plural(t, 'turn')}.`;
      case 'temper': return `The next ${effect.all ? '' : 'non-affliction '}hit ${who} deals is increased by ${effect.amount} (stacks). If their skill hits more than once, each hit uses a stack.`;
      case 'cleanse': return `Cleanses ${effect.kind === 'helpful' ? 'helpful' : effect.kind === 'harmful' ? 'harmful' : (STATUS_KINDS.find(k => k.id === effect.kind)?.name || effect.kind)} effects from ${who}.`;
      case 'mode': return `${who[0].toUpperCase()}${who.slice(1)} enters ${effect.label || effect.mode} for ${plural(t, 'turn')}.`;
      case 'fastChannel': return `The next harmful channeled skill deals all hits immediately.${effect.tax ? ` Until then, the user's other skills cost ${effect.tax} extra random aether.` : ''}`;
      case 'busy': return `${who[0].toUpperCase()}${who.slice(1)} can't use a new skill for ${plural(t, 'turn')}.`;
      case 'blind': return `Blinds ${who}: their next harmful ${effect.against ? `${effect.against.join(' or ')} ` : ''}skill misses.`;
      case 'soak': return `${who[0].toUpperCase()}${who.slice(1)} take${who === 'one enemy' ? 's' : ''} ${effect.amount} more damage from ${effect.against ? `${effect.against.join(' and ')} ` : ''}skills for ${plural(t, 'turn')}.`;
      case 'snare': return `Counters the first harmful skill ${who} uses in the next ${plural(t, 'turn')}${effect.amount ? `, dealing ${effect.amount} damage to them` : ''}${effect.blindsAll ? ' and blinding them' : ''}.`;
      case 'reflectMark': return `Marks ${who} for ${plural(t, 'turn')} (hidden): the first new enemy harmful skill used on the user is reflected to them.`;
      case 'retaliate': return `For ${plural(t, 'turn')}, any enemy that uses a new skill on ${who} while their destructible defense holds is dealt ${effect.amount} damage (once).`;
      case 'taunt': return `${who[0].toUpperCase()}${who.slice(1)} can only use new harmful skills on the user for ${plural(t, 'turn')}.`;
      case 'cancelActive': return `Cancels ${who}'s active harmful non-instant skills.`;
      case 'bounce': return 'The following turn, this same effect bounces to a random different enemy.';
      case 'ruse': return 'For 1 turn, the next enemy harmful skill used on the user misses them.';
      case 'endure': return `${who[0].toUpperCase()}${who.slice(1)} can't have their health reduced below 1 for ${plural(t, 'turn')}.`;
      case 'redirect': return `For ${plural(t, 'turn')}, harmful skills on ${who}'s team go to ${who}${effect.blinds ? ', and whoever uses one on them is blinded' : ''}.`;
      case 'combo': return `The user gains ${plural(effect.amount, 'combo point')}.`;
      case 'luck': return `The user gains ${plural(effect.amount, 'Luck point')}.`;
      default: return '';
    }
  }
  function describe(skill) {
    const target = TARGET_WORDS[skill.target] || 'one enemy';
    const lines = (skill.effects || []).map(effect => {
      let line = sentence(effect, effect.on ? RECIPIENT_WORDS[effect.on] : effect.side === 'ally' ? 'one ally' : effect.side === 'enemy' ? 'one enemy' : target);
      if (effect.below) line = line.replace(/\.$/, ` if they have ${effect.below} health or less.`);
      if (effect.chance) line = line.replace(/\.$/, ` (${effect.chance}% chance).`);
      return line;
    });
    if (skill.hits > 1) lines.push(`Used ${skill.hits} times.`);
    return lines.join(' ');
  }

  // ---- A live character as the maker's form holds it (Rework starts here). cleanCharacter turns it back.
  function effectToBody(effect) {
    const out = JSON.parse(JSON.stringify(effect));
    if (typeof out.healMissing === 'number') out.healMissing = Math.round(out.healMissing * 100);
    return out;
  }
  function skillToBody(skill) {
    const body = {
      id: skill.id, name: skill.name, description: skill.description, icon: skill.icon, cost: [...(skill.cost || [])], cooldown: skill.cooldown || 0,
      classes: [...(skill.classes || [])], target: skill.target || 'self', count: skill.count, hits: skill.hits,
      requires: skill.requires ? { ...skill.requires } : undefined, bonus: skill.bonus ? { ...skill.bonus } : undefined,
      effects: (skill.effects || []).map(effectToBody),
    };
    if (skill.modes) {
      body.modes = {};
      for (const [key, change] of Object.entries(skill.modes)) {
        body.modes[key] = { ...JSON.parse(JSON.stringify(change)) };
        if (typeof change.scale === 'number') body.modes[key].scale = Math.round(change.scale * 100);
        if (change.effects) body.modes[key].effects = change.effects.map(effectToBody);
      }
    }
    return body;
  }
  function allSkills(fighter) {
    const extra = [];
    for (const skill of fighter.skills || []) {
      for (const alt of Object.values(skill.jack || {})) extra.push(alt);
      if (skill.swap) extra.push(skill.swap);
      for (const tool of skill.tools || []) if (tool.id !== skill.id) extra.push(tool);
    }
    return [...(fighter.skills || []), ...extra];
  }
  function toBody(fighter) {
    const passive = fighter.passive;
    return {
      name: fighter.name, description: fighter.description, job: fighter.job, group: fighter.group || 'job', mainAether: fighter.mainAether,
      portrait: fighter.portrait, render: fighter.render,
      passive: !passive ? { kind: 'none' } : passive.comboMax ? { kind: 'combo', name: passive.name, description: passive.description, icon: passive.icon, comboMax: passive.comboMax }
        : passive.luckMax ? { kind: 'luck', name: passive.name, description: passive.description, icon: passive.icon, luckMax: passive.luckMax, luckStart: passive.luckStart }
          : { kind: 'keep', name: passive.name, description: passive.description, icon: passive.icon },
      skills: allSkills(fighter).map(skillToBody),
      mission: fighter.mission ? {
        name: fighter.mission.name, text: fighter.mission.text, wins: fighter.mission.wins, minLevel: fighter.mission.minLevel, inRow: Boolean(fighter.mission.inRow),
        groups: fighter.mission.groups || (fighter.mission.group ? [fighter.mission.group] : []), characters: fighter.mission.characters || [],
        need: fighter.mission.need || 'any', modes: missionModes(fighter.mission.modes),
      } : { none: true },
    };
  }

  return {
    AETHER, COST_TYPES, DAMAGE_CLASSES, ACTION_TYPES, TAGS, GROUPS, MODES, missionModes, TARGETS, RECIPIENTS, STATUS_KINDS, EFFECTS, CONDITIONS, SKILL_FIELDS,
    ART, PLACEHOLDER, toBody, skillToBody, allSkills, cleanCharacter, cleanSkill, cleanEffect, cleanMission, missionText, describe, slug,
  };
}));
