'use strict';

/* Final Fantasy Arena roster.
 * Ranger (kito): aimedArrow waits for a Boomerang mark or the next turn, arrowBarrage tracks
 * consecutive hits and boomerang can return or ricochet. Only approved releases join via maker.cjs.
 *
 * Aether colours: Strength is red, Intelligence is blue, Agility is green, Wisdom is white, Random is black.
 * Each skill takes: name, description, icon (picture in art/), cost (strength, intelligence, vitality,
 * wisdom, random), cooldown (own turns), classes, target ('enemy', 'enemies', 'ally', 'allies', 'self'),
 * and effects. Effects land on every target in order, or on the user with on: 'self'.
 *   { type: 'limitDamage' }                 piercing damage equal to the Limit spent by this cast
 *   { type: 'damage', amount, piercing }       damage (piercing ignores damage reduction); `luckPiercing`: piercing when
 *                                              the same cast spends a Luck point on its bleed (Dagger Stab)
 *   { type: 'afflict', amount, turns }         affliction damage now and on each of the user's next turns,
 *                                              `turns` hits in all (ignores defense and reduction)
 *   { type: 'heal', amount }                   restores health
 *   { type: 'defense', amount, turns }         destructible defense
 *   { type: 'reduce', amount, turns }          damage reduction
 *   { type: 'invulnerable', turns }            harmful skills can't target them
 *   { type: 'stun', turns }                    can't use skills
 *   { type: 'mode', mode, label, turns }       a named state other skills can check (see `modes`, `bonus`)
 *   { type: 'combo', amount }                  gives the user combo points (up to their passive's max)
 *   { type: 'comboStrike', perPoint }          spends all combo points: perPoint damage for each
 *   { type: 'channel', amount, turns, combo }  damage now and on each of the user's next turns
 *   { type: 'chain', amount, piercing }        hits now, then a different enemy on each of the user's next turns
 *   { type: 'sleep', turns, bonus }            skills stunned and cooldowns paralyzed (a turn asleep doesn't count
 *                                              toward cooldowns); the next skill that damages them deals `bonus`
 *                                              more, and any damage wakes them
 *   { type: 'tax', amount, turns }             their skills cost `amount` more random aether (refreshes, doesn't stack)
 *   { type: 'bleed', amount, turns, luck }     piercing damage on each of the user's next `turns` turns;
 *                                              optionally spends `luck` points to apply the effect
 *   { type: 'steal', count, luck }             Pickpocket: `count` different random items (a mode can set `steals`);
 *                                              `luck`: spends that many Luck points, if he has them, for 1 more item;
 *                                              the skill's `items` list names and pictures them
 *   { type: 'invulnerable', luckOnEnd }        gives the user Luck points when it ends
 *   { type: 'luck', amount }                   gives them Luck points (up to their passive's max; Thief Gloves)
 *   { type: 'boost', amount, turns }           their skills deal `amount` more damage (not affliction damage)
 *   { type: 'temper', amount, all }            each cast adds a stack; each of their non-affliction hits spends one
 *                                              stack for `amount` more damage (stays until used). `all`: that stack
 *                                              also works on affliction damage (improved Temper)
 *   { type: 'lightGuard', lightSwordDamage } Spend a Sword of Light to hit the first enemy who targets this ally.
 *   { type: 'cleanse', kind }                  Cleanse: removes every status of that kind from them (Cure: 'afflict')
 *   { type: 'regen', amount, turns }           heals them and cleanses their afflictions now and on each of the user's
 *                                              next turns, `turns` times in all (White Mage's Regen)
 *   { type: 'silence', turns, extra }          for 1 turn their skills keep only their damage, and each new skill they
 *                                              use deals them `extra` damage (White Mage's Silence)
 *   { type: 'heal', amount, revives }          `revives`: can be used on a fallen ally and brings them back
 *                                              (each revive adds `cooldownUp` turns to the skill's cooldown for good)
 *   { type: 'stun', turns, only }              `only: 'harmful'` or 'helpful' stuns just those skills
 *   { type: 'leech', amount, low, turns }      steals health: takes `amount` (+`low` if they're at 50 health or less) and
 *                                              heals the user that much, now and on each of the user's next turns
 *                                              (`turns` times in all); ignores damage reduction and destructible defense
 *   { type: 'freeze', turns }                  paralyzes their cooldowns: every skill already cooling down waits 1 turn more
 *   { type: 'mark', amount, turns }            the next new skill the user uses on them in that time steals `amount` health
 *   { type: 'expose', turns }                  their damage reduction and invulnerability don't work
 *   { type: 'busy', turns }                    the user can't use new skills (Swarm of Bats)
 *   { type: 'burnAether', from }               removes 1 aether of one of the `from` colours from their team
 *   channel takes `endless: true` (hits every turn until its class or a new cast ends it: Marilith's Coil).
 *   afflict takes `delay: true` (no hit now; the hits start on the user's next turn: Flame Sword's burn) and
 *   `noWrath: true` (Wrath of a Snake's stacks don't add to it).
 *   Skill flags: `exclusive` (only one of this skill's effects at a time: using it again ends the old one),
 *   `uncleansable` (Cleanse and Regen can't take its effects off). A passive with `wrath` and `wrathMax` gains a stack
 *   each time an enemy skill damages its owner, and each stack adds `wrath` to every hit its owner deals (Marilith).
 *   channel takes `healMissing` (the user heals that share of their missing health on the last hit) and
 *   `lowCooldownUp` (each hit on a target at 50 health or less adds that many turns to their cooldowns).
 *   Any effect can take `below: 50`: it only works on a target at 50 health or less.
 *   afflict can take `now` (a different first hit) or `once` (all at once, nothing after);
 *   `lingers: true` keeps a 1 turn effect on the user through their next turn.
 *   { type: 'counter', turns, amount, stun, against }  the first harmful skill used on them does nothing; its user
 *                                              takes `amount` damage and is stunned for `stun` turns (Uncounterable skills get through)
 *   { type: 'reflect', turns, against }        the first harmful skill used on them lands on its user instead (Unreflectable gets through)
 *   { type: 'ignore', what, turns }            they ignore harmful effects from the other team: what is 'stun', 'damage',
 *                                              'nonDamage' or 'harmful' (True skills can't be ignored)
 *   `against: ['Physical', ...]` on invulnerable, reduce, counter or reflect makes it work only on skills of those damage classes.
 *   counter takes `miss: true`: it shows as a miss (Evasion Guard); the skill's `counterAnim` plays on its user when it triggers.
 *   { type: 'reflectMark', turns }             marks them (hidden from their team) and gives the user a reflect that sends the
 *                                              first new enemy harmful skill used on the user to them (Reflecting Strike)
 *   { type: 'retaliate', amount, turns }       while the destructible defense from the same cast holds, each enemy who uses a
 *                                              new harmful skill on them takes `amount` damage, once (Retaliatory Strikes)
 *   { type: 'endure', turns }                  their health can't drop below 1 (Awakening Breath)
 *   Skill flag `whileStunned`: it can be used while the user is stunned or asleep (Awakening Breath).
 *   { type: 'taunt', turns }                  their new harmful skills can only target the user (Sword Lunge)
 *   { type: 'cancelActive' }                  their harmful effects that aren't Instant end now (Shield Throw)
 *   { type: 'bounce' }                         as the user ends their next turn, the skill's `bounce` effects (or else its
 *                                              other target effects) land on a random enemy it didn't hit (Shield Throw)
 *   { type: 'ruse' }                           for 1 turn, the next enemy harmful skill used on the user misses them, unless
 *                                              they already hold that (a passive with `ruse: n` gives it after n new skills)
 *   Sora: soraMark, soraTrigger and banish power the Keyblade follow-ups. A skill with sequence cycles its tools.
 *   Skill `requires: { notMode, reason }`: it can't be used while the user is in that mode (no shield, the Knight).
 *   Any effect can take `above: n`: it only works on a target with more than n health.
 *   { type: 'fracture', turns } / { type: 'electrify', turns }  marks them Fractured or Electrified (the Black Wizard's
 *                                              QUAKE and ZAP!): his other skills do more to them
 *   damage and afflict take `vsKind` and `vsAmount`: that much more damage to a target the user has put that effect on
 *   (ZAP! on Fractured enemies, BANE each turn on Electrified ones). damage takes `consume: n` (n more damage for each
 *   of the user's other skills affecting them, then those effects end: NUKE) and `extendAfflict: n` with `extendMax`
 *   (damage it deals to them adds n turns to the user's affliction effects there, up to extendMax turns left: QUAKE).
 *   Skill flag `refresh`: using it again on someone replaces its effect there rather than adding a second one.
 *   White Wizard (kito, Dec 30). Target 'anyone': one ally or one enemy; an effect with `side: 'ally'` or `side: 'enemy'`
 *   lands only on that side (Focused Holy heals an ally or afflicts an enemy).
 *   { type: 'mend', amount, turns }            heals them now and as the user ends each of their next turns (`turns` heals)
 *   { type: 'guardian', amount, turns, revive } Guardian Spirit's angel: heals like mend, and the first time they would
 *                                              die while it lasts, their health is set to `revive` instead, they are
 *                                              invulnerable through the enemy team's next turn, and it ends
 *   { type: 'cap', amount, count }             Protera: the next `count` enemy skills that damage them deal `amount`
 *                                              damage to them at most (each, all its hits together); ends when used up
 *   Skill flag `unlessAffected` also keeps a helpful skill off an ally who still has its effect (Protera).
 *   Warmech (kito, Dec 30).
 *   { type: 'timedHit', amount, turns, bypass, stunBonus, stun, against }  marks them (Locked On). As the user ends the
 *                                              mark's last turn it strikes: `amount` damage (`bypass`: even through
 *                                              invulnerability; without it, only if they can be targeted then), `stunBonus`
 *                                              more if the user has them stunned, then a stun of `stun` turns (`against`:
 *                                              only skills of those classes). Marks coexist (War Missiles, Nuclear Strike)
 *   { type: 'thorns', amount, turns }          whenever an enemy uses a new harmful skill on them, that enemy takes `amount`
 *                                              damage (affliction damage from an Affliction skill: War Lasers)
 *   { type: 'blowback', amount, turns, detonates }  the first enemy to use a new harmful skill on them in that time takes
 *                                              `amount` damage, and that skill's (`detonates`) marks on them strike at once
 *   A stun can take `against: [classes]`: only skills of those damage classes are stunned (Nuclear Strike).
 *   A passive with `regenerator: { amount, low, lowAt, defenseMax }` heals its owner as they end each turn (`low` at
 *   `lowAt` health or less); healing past full health becomes destructible defense, up to `defenseMax` from it.
 *   Red Wizard (kito, Dec 30). A passive with `resonance: { stacks, amount }` (Arcane Resonance) gives an enemy a stack each
 *   time its owner deals them damage (permanent; Cleanse can't take it off); at `stacks` they are removed and the enemy
 *   takes `amount` affliction damage that can't be ignored. damage and channel take `resonance: n` (n more stacks each hit:
 *   Dualcast). channel takes `notAffliction: true` with `piercing`: in an Affliction skill that hit is piercing damage, not
 *   affliction (Dualcast's main hit, kito Dec 30 "Piercing"). Any effect can take `ifUsedLastTurn: skillId` or `unlessUsedLastTurn: skillId`: it only lands if (or unless)
 *   the user used that skill on their last turn (Powerful Fire after Thunder Bolt, and back). afflict takes `hitStun: n` and
 *   `hitStunOnly` ('harmful' or 'helpful'): each later hit also stuns them for n turns; `tickFx: true` plays the skill's
 *   `tickFx` animation on each later hit. counter takes `every: true` (it stops every enemy who uses a new harmful skill on
 *   them while it lasts, not only the first) and `discount: skillId` (for each enemy it counters, that skill of the user's
 *   costs 1 less random aether through the user's next turn; free once 3 are countered: Reflect and Dualcast).
 * Classes (kito, Dec 25): one damage class (Physical, Magical, Mental, Affliction, Tactical), one action type (Instant,
 * Ongoing, Control, Channeled) and any tags (Soulbound, Bypassing, Uncounterable, Unreflectable, True, Invisible).
 * The engine enforces them; `classes` below explains each one. A mode can change a skill's classes (improved Thundera).
 * Targets also take 'other' (one ally, not the user) and 'others' (both allies).
 * A fighter can have a render (full body picture), shown on character select.
 * Skill extras: modes (cost or hits while a mode is on), bonus (extra damage per stack of a mode),
 * requires ({ combo: n }), ignoresInvulnerable, affinity (Black Mage's Spellbook), fx (animation sprites),
 * jack (Red Mage: the skill this slot becomes for each aether she generates), swap (Flee: the skill this slot shows
 * while its own skill is cooling down).
 * Fighters have a group: 'job' (the six job characters) or 'villain' (shown as Boss: missions call them bosses), and a `job`,
 * the title shown under their name (kito, Dec 27: "Job" for the heroes, "Boss" for Vampire Lord and Lich). A fighter with a `mission` is locked until the player completes it
 * (missions.js keeps the count in the browser).
 */
(function (root, factory) {
  const roster = factory();
  if (typeof module === 'object' && module.exports) module.exports = roster;
  else root.FFArenaRoster = roster;
}(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const empty = (n) => ({
    id: `empty-${n}`,
    name: 'Empty Skill',
    description: 'This skill slot is waiting for its real skill.',
    icon: 'art/skill-empty.svg',
    empty: true,
    cost: [],
    cooldown: 0,
    classes: [],
    target: 'self',
    effects: [],
  });

  const attack = (id, aether, classes) => ({
    id: `${id}-attack`,
    name: 'Attack',
    description: 'Deals 20 damage to one enemy. A placeholder until the real kit is in.',
    icon: 'art/skill-attack.svg',
    cost: [aether],
    cooldown: 0,
    classes,
    target: 'enemy',
    effects: [{ type: 'damage', amount: 20 }],
  });

  const guard = (id) => ({
    id: `${id}-guard`,
    name: 'Guard',
    description: 'Becomes invulnerable for 1 turn. A placeholder until the real kit is in.',
    icon: 'art/skill-guard.svg',
    cost: ['random'],
    cooldown: 4,
    classes: ['Instant'],
    target: 'self',
    effects: [{ type: 'invulnerable', turns: 1 }],
  });

  const blank = (id, name, aether, classes, description) => ({
    id,
    name,
    job: name,
    blank: true,
    description,
    portrait: `art/${id}.svg`,
    mainAether: aether,
    skills: [attack(id, aether, classes), empty(2), empty(3), guard(id)],
  });

  const magic = ['Energy', 'Ranged', 'Instant'];
  const hit = { delivery: 'melee', impact: 'impacts/directional_impact_003' };

  const warrior = {
    id: 'warrior',
    group: 'job', // job characters count for the Vampire Lord's mission
    name: 'Warrior (FFI)',
    job: 'Job',
    description: 'A job focused on powerful melee attacks and survivability, the Warrior is a fierce combatant capable of wielding two blades to overwhelm enemies.',
    unlock: 'None',
    portrait: 'art/warrior-face-v2-pixel.png',
    render: 'art/warrior-render-fine-pixel.png',
    // Battlefield sprite from kito's Warrior frames. Dual Wield Mode swaps idle/slash/stab for their two-sword versions.
    sprite: { base: 'art/sprites/warrior-', w: 230, h: 150, ax: 150, feet: 140, faces: 'left', dual: 'dual-wield',
      frames: { idle: 7, idle2: 7, draw: 7, slash: 7, slash2: 7, stab: 7, stab2: 7, hurt: 7, ko: 5, victory: 7 } },
    mainAether: 'strength', // the diamond beside the name in the wide-screen character list
    skills: [
      {
        id: 'warrior-sword-slash', anim: 'slash', name: 'Sword Slash', icon: 'art/warrior-sword-slash-v2-px36.png',
        description: 'The Warrior slashes one enemy with his sword, dealing 20 damage.',
        cost: ['strength'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 20 }],
        modes: { 'dual-wield': { cost: ['random'], hits: 2, scale: 0.5 } },
        fx: hit,
      },
      {
        id: 'warrior-sword-stab', anim: 'stab', name: 'Sword Stab', icon: 'art/warrior-sword-stab-v2-px36.png',
        description: 'The Warrior thrusts his sword into one enemy, dealing 40 damage.',
        cost: ['strength', 'strength'], cooldown: 1, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 40 }],
        modes: { 'dual-wield': { cost: ['strength', 'random'], hits: 2, scale: 0.5 } },
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_004' },
      },
      {
        id: 'warrior-dual-wield-mode', anim: 'draw', name: 'Dual Wield Mode', icon: 'art/warrior-dual-wield-v2-px36.png',
        description: 'The Warrior draws a second blade, gaining 15 damage reduction for 3 turns. During this time, Sword Slash and Sword Stab will cast twice when used, with each cast dealing half of its original damage. Additionally, Sword Slash will cost 1 Random Aether, and Sword Stab will cost 1 Red Aether and 1 Random Aether.',
        cost: ['random', 'random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'reduce', amount: 15, turns: 3 }, { type: 'mode', mode: 'dual-wield', label: 'Dual Wield Mode', turns: 3 }],
        fx: { delivery: 'self', impact: 'fantasy-spells/spell_attack_up_001' },
      },
      {
        id: 'warrior-sword-parry', name: 'Sword Parry', icon: 'art/warrior-sword-parry-v2-px36.png',
        description: 'The Warrior uses his sword to defend himself, becoming invulnerable for 1 turn.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'invulnerable', turns: 1 }],
      },
    ],
  };

  const monk = {
    id: 'monk',
    group: 'job', // job characters count for the Vampire Lord's mission
    name: 'Black Belt (FFI)',
    job: 'Job',
    description: 'A master of unarmed combat, the Black Belt overwhelms enemies with consecutive strikes, building momentum before unleashing powerful finishing attacks.',
    unlock: 'None',
    portrait: 'art/monk-face-v2-pixel.png',
    render: 'art/monk-body-v2-pixel.png',
    // Battlefield sprite from kito's Monk frames.
    sprite: { base: 'art/sprites/monk-', w: 270, h: 150, ax: 150, feet: 140, faces: 'left',
      frames: { idle: 7, punch: 7, uppercut: 7, flurry: 21, hurt: 7, ko: 5, victory: 7 } },
    mainAether: 'intelligence', // the diamond beside the name in the wide-screen character list
    passive: {
      name: 'Combo', icon: 'art/monk-combo-v2-px36.png', comboMax: 10,
      description: 'The Black Belt generates combo points through Punch and Flurry of Punches. The Black Belt can store a maximum of 10 combo points.',
    },
    skills: [
      {
        id: 'monk-punch', anim: 'punch', name: 'Punch', icon: 'art/monk-punch-v2-px36.png',
        description: 'The Black Belt strikes one enemy for 10 damage and gains 1 combo point per strike. Punch adds one strike at 5 combo points and another at 10. Flurry of Punches adds one more strike while active. The number of strikes is set when Punch starts.',
        cost: ['random'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 10 }, { type: 'combo', amount: 1, on: 'self' }],
        extraHitsAtCombo: [5, 10],
        modes: { flurry: { hits: 2 } },
        fx: hit,
      },
      {
        id: 'monk-strong-uppercut', anim: 'uppercut', name: 'Strong Uppercut', icon: 'art/monk-strong-uppercut-v2-px36.png',
        description: 'The Black Belt delivers a powerful uppercut to one enemy, consuming all stored combo points, dealing 10 damage per combo point consumed, and stunning that enemy for 1 turn. This skill requires at least 1 combo point to be used.',
        cost: ['vitality', 'strength'], cooldown: 2, classes: ['Physical', 'Instant'], target: 'enemy',
        requires: { combo: 1 },
        effects: [{ type: 'comboStrike', perPoint: 10 }, { type: 'stun', turns: 1 }],
        fx: { delivery: 'melee', impact: 'impacts/symmetrical_impact_003' },
      },
      {
        id: 'monk-flurry-of-punches', anim: 'flurry', name: 'Flurry of Punches', icon: 'art/monk-flurry-of-punches-v2-px36.png',
        description: 'The Black Belt deals 10 damage to all enemies each turn for 3 turns and gains 1 combo point per turn. During this time, Punch gains one strike on top of its normal combo-point bonuses. Overlapping Flurries stack their damage, with a maximum of 1 combo point from Flurry per turn.',
        cost: ['strength'], cooldown: 2, classes: ['Physical', 'Instant'], target: 'enemies',
        effects: [{ type: 'channel', amount: 10, turns: 3, combo: 1, comboOncePerTurn: true }, { type: 'mode', mode: 'flurry', label: 'Flurry of Punches', turns: 3, on: 'self' }],
        fx: { delivery: 'melee', impact: 'impacts/symmetrical_impact_001' },
      },
      {
        id: 'monk-evasive-dodge', name: 'Evasive Dodge', icon: 'art/monk-evasive-dodge-v2-px36.png',
        description: 'The Black Belt evades incoming attacks, becoming invulnerable for 1 turn.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'invulnerable', turns: 1 }],
      },
    ],
  };

  const blackMage = {
    id: 'black-mage',
    group: 'job', // job characters count for the Vampire Lord's mission
    name: 'Black Mage (FFI)',
    job: 'Job',
    description: 'A master of the black arts, the Black Mage calls on fire, frost and lightning to burn, freeze and strike down enemies, and can lull a foe to sleep before following up with a devastating spell.',
    unlock: 'None',
    portrait: 'art/black-mage-face-v2-pixel.png',
    render: 'art/black-mage-chibi-v2-pixel.png',
    // Battlefield sprite (phone battle): one sheet per animation, frames side by side. w×h is one frame;
    // the feet stand at (ax, feet) inside it; faces says which way the drawings look.
    sprite: { base: 'art/sprites/black-mage-', w: 176, h: 150, ax: 64, feet: 140, faces: 'right',
      frames: { idle: 4, fire: 4, ice: 4, thunder: 6, sleep: 4, hurt: 4, ko: 4, stun: 4, spellbook: 6 } },
    mainAether: 'intelligence', // the diamond beside the name in the wide-screen character list
    passive: {
      name: 'Mage\'s Spellbook', icon: 'art/black-mage-spellbook-v2-px36.png',
      affinities: ['fire', 'frost', 'lightning'], affinityBonus: 10,
      description: 'At the start of each turn, the Black Mage randomly gains one of three magical affinities: Fire, Frost, or Lightning. He can\'t gain the same affinity again until he has gained the other two. When the Black Mage uses a spell that matches his current affinity, it deals 10 additional damage that turn.',
    },
    skills: [
      {
        id: 'black-mage-fire', anim: 'fire', name: 'Fire', icon: 'art/black-mage-fire-v2-px36.png', affinity: 'fire',
        // kito (Dec 29): "15 affliction damage to one enemy + 5 affliction the following turn" (was 5 to all enemies
        // and 5 more on each of his next 2 turns). The 5 comes as the Black Mage ends his next turn.
        description: 'The Black Mage engulfs one enemy in flames, dealing 15 affliction damage to them, followed by 5 affliction damage the following turn.',
        cost: ['strength'], cooldown: 1, classes: ['Affliction', 'Instant'], target: 'enemy',
        effects: [{ type: 'afflict', now: 15, amount: 5, turns: 2 }],
        fx: { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', impact: 'type/fire' },
      },
      {
        id: 'black-mage-ice', anim: 'ice', name: 'Ice', icon: 'art/black-mage-ice-v2-px36.png', affinity: 'frost',
        description: 'The Black Mage freezes one enemy, dealing 15 damage and stunning them for 1 turn.',
        cost: ['wisdom'], cooldown: 1, classes: ['Magical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 15 }, { type: 'stun', turns: 1 }],
        fx: { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', travel: 'impacts/directional_impact_001', impact: 'type/ice' },
      },
      {
        id: 'black-mage-thunder', anim: 'thunder', name: 'Thunder', icon: 'art/black-mage-thunder-v2-px36.png', affinity: 'lightning',
        description: 'The Black Mage strikes one enemy with lightning, dealing 15 piercing damage. Each subsequent turn, the lightning chains to a different enemy, dealing 15 piercing damage until all enemies have been struck. Each enemy can only be struck once per use of this skill.',
        cost: ['intelligence'], cooldown: 1, classes: ['Magical', 'Instant'], target: 'enemy',
        effects: [{ type: 'chain', amount: 15, piercing: true }],
        fx: { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', impact: 'lightning/lightning_strike_001' },
      },
      {
        id: 'black-mage-sleep', anim: 'sleep', name: 'Sleep', icon: 'art/black-mage-sleep-v2-px36.png',
        description: 'The Black Mage puts one enemy to sleep for 2 turns. While asleep, their skills are stunned, their cooldowns are paralyzed and the next damaging skill used on them deals 10 additional damage. If the enemy takes any damage during this time, this effect will be removed.',
        cost: ['intelligence', 'strength'], cooldown: 4, classes: ['Magical', 'Instant', 'Bypassing'], target: 'enemy',
        effects: [{ type: 'sleep', turns: 2, bonus: 10 }],
        fx: { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', impact: 'magic-bursts/round_sparkle_burst_003' },
      },
    ],
  };

  // The Thief's Pickpocket items, shown as pictures under the description, each with a few words (`short`, where
  // {strength} and {wisdom} draw that aether's crystal); tapping one shows its full `text`. Ids match the engine's ITEMS.
  const thiefItems = [
    { id: 'health', name: 'Health Potion', icon: 'art/thief-item-health-px16.png', short: '+15 health', text: 'Restores 15 health to the Thief.' },
    { id: 'mana', name: 'Mana Potion', icon: 'art/thief-item-mana-px16.png', short: 'Steal 1 Aether', text: 'Steals 1 random Aether of any color from that enemy.' },
    { id: 'knife', name: 'Knife Sharpener', icon: 'art/thief-item-knife-px16.png', short: '+5 damage, 3 turns', text: 'Increases the Thief\'s damage by 5 for 3 turns.' },
    { id: 'ring', name: 'Iron Ring', icon: 'art/thief-item-ring-px16.png', short: '+15 DD', text: 'Grants the Thief 15 permanent destructible defense, which lasts until it is broken.' },
    { id: 'coin', name: 'Lucky Coin', icon: 'art/thief-item-coin-px16.png', short: '+1 Luck', text: 'Generates 1 Luck point.' },
  ];
  // Mug (kito, Dec 28): Pickpocket's slot while Thief Gloves is on. Same cost, picture and animation, no cooldown,
  // and it hits for 15 (kito, Dec 28 3:59 PM PT) as it steals two items. It deals damage, so its class is Physical.
  // Pickpocket and Mug spend a Luck point, if he has one, to steal 1 more item (steal `luck`).
  const thiefMug = {
    id: 'thief-mug', anim: 'steal', name: 'Mug', icon: 'art/thief-pickpocket-v2-px36.png',
    description: 'While Thief Gloves is on, Pickpocket becomes Mug. The Thief strikes one enemy for 15 damage and steals 2 of these items from their pocket at random, or 3 if he consumes a Luck point. Their bonuses stack, but the same item can\'t be stolen twice in one turn.',
    items: thiefItems,
    cost: ['vitality'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
    effects: [{ type: 'damage', amount: 15 }, { type: 'steal', count: 2, luck: 1 }],
    fx: { delivery: 'melee', impact: 'impacts/directional_impact_003' },
  };
  const thief = {
    id: 'thief',
    group: 'job', // job characters count for the Vampire Lord's mission
    name: 'Thief (FFI)',
    job: 'Job',
    description: 'A cunning fighter who relies on swiftness, evasion, and luck rather than raw offensive power. The Thief disrupts enemies and steals valuable items to gain an advantage in battle.',
    unlock: 'None',
    portrait: 'art/thief-face-v2-pixel.png',
    render: 'art/thief-full-body-hair-v2-pixel.png',
    // Battlefield sprite cut from kito's Thief sheet. After Pickpocket he holds up what he stole (present-*),
    // and drinks a Health or Mana Potion (drink-*).
    // His standing frames are drawn looking left, the opposite way to every other sheet of his.
    sprite: { base: 'art/sprites/thief-', w: 230, h: 150, ax: 110, feet: 140, faces: 'right', facing: { idle: 'left' },
      frames: { idle: 5, stab: 7, steal: 6, gloves: 8, backflip: 8, hurt: 4, ko: 6,
        'present-health': 4, 'present-mana': 4, 'present-knife': 4, 'present-ring': 4, 'present-coin': 4,
        // kito's sheet (Dec 29): he drinks a stolen Health or Mana Potion before what it gives shows, ending on the
        // empty bottle, and both at once when he steals both in one go (that row's 4th frame left out, on kito's word).
        'drink-health': 5, 'drink-mana': 5, 'drink-both': 4 } },
    mainAether: 'vitality', // the diamond beside the name in the wide-screen character list
    passive: {
      name: 'Luck', icon: 'art/thief-luck-v2-px36.png', luckMax: 3, luckStart: 1,
      description: 'The Thief begins battle with 1 Luck point and can store a maximum of 3 Luck points. Certain skills and items generate Luck points, which are automatically consumed to trigger additional skill effects.',
    },
    skills: [
      {
        id: 'thief-dagger-stab', anim: 'stab', name: 'Dagger Stab', icon: 'art/thief-dagger-stab-v2-px36.png',
        description: 'The Thief stabs one enemy, dealing 20 damage and increasing the cost of their skills by 1 random Aether for 2 turns. If the Thief has a Luck point, he consumes 1 to critically strike the enemy: the 20 damage becomes piercing damage, and they bleed for 5 piercing damage each turn for 2 turns. The cost increase does not stack but can be refreshed. The bleeding damage stacks and cannot be increased.',
        cost: ['vitality'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 20, luckPiercing: true }, { type: 'tax', amount: 1, turns: 2 }, { type: 'bleed', amount: 5, turns: 2, luck: 1 }],
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_004' },
      },
      {
        id: 'thief-pickpocket', anim: 'steal', name: 'Pickpocket', icon: 'art/thief-pickpocket-v2-px36.png',
        description: 'The Thief steals 1 of these items from an enemy\'s pocket at random, or 2 if he consumes a Luck point. Their bonuses stack, but the same item can\'t be stolen twice in one turn.',
        items: thiefItems, // shown as pictures under the description (see thiefItems)
        cost: ['vitality'], cooldown: 1, classes: ['Tactical', 'Instant'], target: 'enemy',
        effects: [{ type: 'steal', count: 1, luck: 1 }],
        // While Thief Gloves is on, this slot is Mug (kito, Dec 28): same cost, picture and animation, no cooldown.
        swapWhile: 'gloves', swap: thiefMug,
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_003' },
      },
      {
        id: 'thief-gloves', anim: 'gloves', name: 'Thief Gloves', icon: 'art/thief-gloves-v2-px36.png',
        description: 'The Thief equips a pair of gloves that enhance his stealing abilities for 4 turns. During this time, Pickpocket becomes Mug, which deals 15 damage, steals two items instead of one and has no cooldown. When used, the Thief generates 1 Luck point.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'mode', mode: 'gloves', label: 'Thief Gloves', turns: 4 }, { type: 'luck', amount: 1, on: 'self' }],
        fx: { delivery: 'self', impact: 'fantasy-spells/spell_attack_up_001' },
      },
      {
        id: 'thief-backflip', anim: 'backflip', name: 'Backflip', icon: 'art/thief-backflip-v2-px36.png',
        description: 'The Thief performs a swift backflip, becoming invulnerable for 1 turn. When this skill ends, the Thief generates 1 Luck point.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'invulnerable', turns: 1, luckOnEnd: 1 }],
      },
    ],
  };

  // Red Mage: every skill improves the other kind for her next turn. Damage skills improve her non-damage
  // skills (Cure, Temper, Haste) and those improve her damage skills; `modes` holds each improved version.
  const DAMAGE_UP = 'red-mage-damage-up';
  const SUPPORT_UP = 'red-mage-support-up';
  const improvesSupport = { type: 'mode', mode: SUPPORT_UP, label: 'Non-damage skills improved', turns: 1, lingers: true, on: 'self' };
  const improvesDamage = { type: 'mode', mode: DAMAGE_UP, label: 'Damage skills improved', turns: 1, lingers: true, on: 'self' };
  const swordSlice = {
    id: 'red-mage-sword-slice', anim: 'slash', name: 'Sword Slice', icon: 'art/red-mage-sword-slice-v2-px36.png',
    description: 'Deals 30 damage to one enemy. For 1 turn, Red Mage\'s non-damage skills are improved. Deals 5 more damage and becomes Uncounterable and Unreflectable if improved.',
    cost: ['vitality', 'random'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
    effects: [{ type: 'damage', amount: 30 }, improvesSupport],
    modes: { [DAMAGE_UP]: { effects: [{ type: 'damage', amount: 35 }, improvesSupport], classes: ['Physical', 'Instant', 'Uncounterable', 'Unreflectable'] } },
    fx: { delivery: 'melee', impact: 'impacts/directional_impact_004' },
  };
  const fira = {
    id: 'red-mage-fira', anim: 'fira', name: 'Fira', icon: 'art/red-mage-fira-v2-px36.png',
    description: 'Deals 25 affliction damage to one enemy and 5 affliction damage the following 2 turns. For 1 turn, Red Mage\'s non-damage skills are improved. Deals all of its damage at once if improved.',
    cost: ['strength', 'random'], cooldown: 0, classes: ['Affliction', 'Instant'], target: 'enemy',
    effects: [{ type: 'afflict', now: 25, amount: 5, turns: 3 }, improvesSupport],
    modes: { [DAMAGE_UP]: { effects: [{ type: 'afflict', amount: 35, once: true }, improvesSupport] } },
    fx: { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', impact: 'type/fire' }, bolt: 'fire',
  };
  const thundera = {
    id: 'red-mage-thundera', anim: 'thundera', name: 'Thundera', icon: 'art/red-mage-thundera-v2-px36.png',
    description: 'Deals 35 piercing damage to one enemy. For 1 turn, Red Mage\'s non-damage skills are improved. Becomes Bypassing and stuns their harmful skills for 1 turn if improved.',
    cost: ['intelligence', 'random'], cooldown: 0, classes: ['Magical', 'Instant'], target: 'enemy',
    effects: [{ type: 'damage', amount: 35, piercing: true }, improvesSupport],
    modes: { [DAMAGE_UP]: { classes: ['Magical', 'Instant', 'Bypassing'],
      effects: [{ type: 'damage', amount: 35, piercing: true }, { type: 'stun', turns: 1, only: 'harmful' }, improvesSupport] } },
    fx: { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', impact: 'lightning/lightning_strike_001' }, bolt: 'lightning',
  };
  const blizzard = {
    id: 'red-mage-blizzard', anim: 'blizzard', name: 'Blizzard', icon: 'art/red-mage-blizzard-v2-px36.png',
    description: 'Deals 15 damage to the enemy team. For 1 turn, Red Mage\'s non-damage skills are improved. Stuns their helpful skills for 1 turn each if improved.',
    cost: ['wisdom', 'random'], cooldown: 1, classes: ['Magical', 'Instant'], target: 'enemies',
    effects: [{ type: 'damage', amount: 15 }, improvesSupport],
    modes: { [DAMAGE_UP]: { effects: [{ type: 'damage', amount: 15 }, { type: 'stun', turns: 1, only: 'helpful' }, improvesSupport] } },
    fx: { delivery: 'area', windup: 'magic-bursts/round_sparkle_burst_002', impact: 'type/ice' }, bolt: 'frost',
  };
  const redMage = {
    id: 'red-mage',
    group: 'job', // job characters count for the Vampire Lord's mission
    name: 'Red Mage (FFI)',
    job: 'Job',
    description: 'A jack of all trades who mixes swordplay with both black and white magic. Every spell she casts sharpens the other kind: her attacks improve her support skills for a turn, and her support skills improve her attacks.',
    unlock: 'None',
    portrait: 'art/red-mage-face-v2-pixel.png',
    render: 'art/red-mage-full-body-v2-pixel.png',
    // Battlefield sprite cut from kito's Red Mage sheet; each skill row has its effect drawn around her.
    sprite: { base: 'art/sprites/red-mage-', w: 200, h: 150, ax: 90, feet: 140, faces: 'left',
      frames: { idle: 6, slash: 7, cure: 7, temper: 7, haste: 7, fira: 7, thundera: 7, blizzard: 7, hurt: 5, ko: 5, victory: 6 } },
    mainAether: 'intelligence', // the diamond beside the name in the wide-screen character list
    passive: {
      name: 'Jack of All Trades', icon: 'art/red-mage-jack-of-all-trades-v2-px36.png', jack: true,
      description: 'Red Mage\'s skill slot 1 will change to a new alternate skill depending on the Aether Red Mage generated at the start of her turn: Green Aether gives Sword Slice, Red Aether gives Fira, Blue Aether gives Thundera and White Aether gives Blizzard. Whichever skill Red Mage uses from slot 1, the slot goes on that skill\'s cooldown and stays on cooldown even if it changes to a different skill.',
    },
    skills: [
      { ...swordSlice, jack: { strength: fira, intelligence: thundera, wisdom: blizzard } },
      {
        id: 'red-mage-cure', anim: 'cure', name: 'Cure', icon: 'art/red-mage-cure-px36.png',
        description: 'Heals Red Mage or an ally 20HP and cleanses all affliction skills from them. For 1 turn, Red Mage\'s damage skills are improved. Heals 10 more health if improved.',
        cost: ['wisdom'], cooldown: 0, classes: ['Tactical', 'Instant'], target: 'ally',
        effects: [{ type: 'heal', amount: 20 }, { type: 'cleanse', kind: 'afflict' }, improvesDamage],
        modes: { [SUPPORT_UP]: { effects: [{ type: 'heal', amount: 30 }, { type: 'cleanse', kind: 'afflict' }, improvesDamage] } },
        fx: { delivery: 'self', impact: 'fantasy-spells/spell_attack_up_001' },
      },
      {
        id: 'red-mage-temper', anim: 'temper', name: 'Temper', icon: 'art/red-mage-temper-v2-px36.png',
        description: 'The next non-affliction hit one ally deals is increased by 5 (stacks). If their skill hits more than once, each hit uses a stack. For 1 turn, Red Mage\'s damage skills are improved. If improved, the stack increases any damage type, affliction included.',
        // kito, Dec 28: was +5 non-affliction damage for 3 turns with a 3-turn cooldown; now the next hit only, stacking, no cooldown.
        cost: ['random'], cooldown: 0, classes: ['Tactical', 'Instant'], target: 'other',
        effects: [{ type: 'temper', amount: 5 }, improvesDamage],
        // kito, Dec 28: improved, Temper boosts every damage type (affliction too) instead of targeting both allies.
        modes: { [SUPPORT_UP]: { effects: [{ type: 'temper', amount: 5, all: true }, improvesDamage] } },
        fx: { delivery: 'self', impact: 'fantasy-spells/spell_attack_up_001' },
      },
      {
        id: 'red-mage-haste', anim: 'haste', name: 'Haste', icon: 'art/red-mage-haste-v2-px36.png',
        description: 'This skill makes Red Mage invulnerable for 1 turn. For 1 turn, Red Mage\'s damage skills are improved. May be used on an ally if improved.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'invulnerable', turns: 1 }, improvesDamage],
        modes: { [SUPPORT_UP]: { target: 'ally' } },
      },
    ],
  };

  const whiteMage = {
    id: 'white-mage',
    group: 'job', // job characters count for the Vampire Lord's mission
    name: 'White Mage (FFI)',
    job: 'Job',
    description: 'A healer of the white arts who keeps her team standing. She silences enemy casters, heals and cleanses her whole team over time, brings fallen allies back with Life and blinks herself or an ally out of harm\'s way.',
    unlock: 'None',
    portrait: 'art/white-mage-face-v2-pixel.png',
    render: 'art/white-mage-full-body-v2-pixel.png',
    // Battlefield sprite cut from kito's White Mage sheets. Her spells play their effect sheets (fx-*) over
    // whoever they land on; Blink on herself plays her own teleport instead.
    sprite: { base: 'art/sprites/white-mage-', w: 240, h: 160, ax: 120, feet: 152, faces: 'right',
      frames: { idle: 8, cast: 12, blink: 10, hurt: 6, ko: 9, victory: 11,
        'fx-silence': 7, 'fx-regen': 7, 'fx-revive': 7, 'fx-blink': 10 } },
    mainAether: 'wisdom', // the diamond beside the name in the wide-screen character list
    skills: [
      {
        id: 'white-mage-silence', anim: 'cast', overlay: 'fx-silence', name: 'Silence', icon: 'art/white-mage-silence-v2-px36.png',
        description: 'Deals 20 piercing damage to one enemy and nullifies all non-damage effects from them for 1 turn. If the target uses a new skill, they take 15 more magical damage.',
        cost: ['wisdom'], cooldown: 1, classes: ['Magical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 20, piercing: true }, { type: 'silence', turns: 1, extra: 15 }],
        fx: { delivery: 'projectile', windup: 'magic-bursts/round_sparkle_burst_002', impact: 'magic-bursts/round_sparkle_burst_003' }, bolt: 'silence',
      },
      {
        id: 'white-mage-regen', anim: 'cast', overlay: 'fx-regen', name: 'Regen', icon: 'art/white-mage-regen-v2-px36.png',
        description: 'For 2 turns, heals your entire team 20HP and cleanses their harmful affliction skills each turn. The turn it is used, your entire team also gains 15 points of destructible defense for 1 turn.',
        cost: ['random', 'random'], cooldown: 3, classes: ['Tactical', 'Control'], target: 'allies',
        // kito, Dec 27: 5 more healing each turn (was 15), and 15 destructible defense for 1 turn on the turn it's used.
        effects: [{ type: 'regen', amount: 20, turns: 2 }, { type: 'defense', amount: 15, turns: 1 }],
        fx: { delivery: 'support', impact: 'fantasy-spells/spell_heal_001' },
      },
      {
        id: 'white-mage-life', anim: 'cast', overlay: 'fx-revive', name: 'Life', icon: 'art/white-mage-life-v2-px36.png',
        description: 'Heals one ally 50HP. This may be used on dead allies, but will permanently increase its cooldown by 2 turns (stacks).',
        cost: ['intelligence', 'wisdom'], cooldown: 1, classes: ['Tactical', 'Instant'], target: 'ally', revives: true,
        effects: [{ type: 'heal', amount: 50, revives: true, cooldownUp: 2 }],
        fx: { delivery: 'support', impact: 'fantasy-spells/spell_heal_001' },
      },
      {
        id: 'white-mage-blink', anim: 'cast', selfAnim: 'blink', overlay: 'fx-blink', name: 'Blink', icon: 'art/white-mage-blink-v2-px36.png',
        description: 'This skill makes White Mage or one ally invulnerable for 1 turn.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'ally',
        effects: [{ type: 'invulnerable', turns: 1 }],
      },
    ],
  };

  // Vampire Lord: the first mission character. A villain, unlocked by winning with job characters.
  const swarmOfBats = {
    id: 'vampire-lord-swarm-of-bats', anim: 'swarm', name: 'Swarm of Bats', icon: 'art/vampire-lord-swarm-of-bats-v2-px36.png',
    description: 'Vampire Lord becomes invulnerable for 2 turns and steals 5HP from the enemy team each turn. During this time, Vampire Lord cannot use a new skill. If they are at 50HP or below, this steals 5 additional health from them.',
    cost: ['vitality', 'wisdom', 'random'], cooldown: 5, classes: ['Physical', 'Ongoing'], target: 'enemies',
    effects: [{ type: 'leech', amount: 5, low: 5, turns: 2 }, { type: 'invulnerable', turns: 2, on: 'self' },
      { type: 'busy', label: 'Swarm of Bats', turns: 2, on: 'self' }],
    // His second steal, as he ends his next turn, plays the aerial swarm.
    again: 'aerial',
    fx: { delivery: 'area', impact: 'impacts/symmetrical_impact_001' },
  };
  const vampireLord = {
    id: 'vampire-lord',
    name: 'Vampire Lord (FFI)',
    group: 'villain',
    job: 'Boss', // the title under his name (kito, Dec 27)
    description: 'A lord of the night who drinks the blood of his prey. The weaker his enemies grow, the harder his claws, gaze and fangs bite, and when he is in danger he scatters into mist or a swarm of bats.',
    unlock: 'Mission: unlock Astos and win 8 battles with a job character',
    // Locked until the player wins 8 battles (Quick or Ranked) with a job character on their team (they don't have to be in a row).
    mission: { id: 'vampire-lord', minLevel: 6, name: 'The Vampire Lord', wins: 8, group: 'job', requiresMission: 'astos',
      text: 'Win 8 battles with a job character on your team: Quick and Ranked wins count. They don\'t have to be in a row. Unlock Astos first.' },
    portrait: 'art/vampire-lord-face-v2-pixel.png',
    render: 'art/vampire-lord-full-body-v2-pixel.png',
    // Battlefield sprite cut from kito's Vampire Lord sheet. Gaze is the cast and eye beam rows together;
    // heavy plays instead of hurt for a hit of 30 or more. His death is the 8 frame Death row kito sent after the first sheet.
    sprite: { base: 'art/sprites/vampire-lord-', w: 300, h: 160, ax: 150, feet: 150, faces: 'right', heavy: 30,
      frames: { idle: 5, slash: 6, claw: 6, gaze: 9, mist: 6, swarm: 6, aerial: 9, hurt: 4, heavy: 4, ko: 8, victory: 4 } },
    mainAether: 'vitality', // the diamond beside the name in the wide-screen character list
    skills: [
      {
        id: 'vampire-lord-vampire-claw', anim: 'claw', name: 'Vampire Claw', icon: 'art/vampire-lord-vampire-claw-v2-px36.png',
        description: 'Deals 15 damage to one enemy each turn for 2 turns. On the second hit, Vampire Lord heals 30% of his missing HP. If target is at 50HP or below, their cooldowns are increased by 1 turn each turn.',
        cost: ['vitality'], cooldown: 1, classes: ['Physical', 'Control'], target: 'enemy',
        effects: [{ type: 'channel', amount: 15, turns: 2, healMissing: 0.3, lowCooldownUp: 1 }],
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_004' },
      },
      {
        id: 'vampire-lord-gaze', anim: 'gaze', name: 'Gaze (Dazzle)', icon: 'art/vampire-lord-gaze-v2-px36.png',
        description: 'Stuns one enemy\'s skills and paralyzes their cooldowns for 1 turn. Vampire Lord will steal 10HP from this target if he uses a new skill on them next turn. If they are at 50HP or below, they also become unable to reduce damage or become invulnerable for 2 turns.',
        cost: ['wisdom'], cooldown: 2, classes: ['Tactical', 'Instant'], target: 'enemy',
        effects: [{ type: 'stun', turns: 1 }, { type: 'freeze', turns: 1 }, { type: 'mark', amount: 10, turns: 1, lingers: true },
          { type: 'expose', turns: 2, below: 50 }],
        // The beam is drawn in his own frames, so nothing flies across.
        fx: { delivery: 'beam', impact: 'magic-bursts/round_sparkle_burst_003' },
      },
      {
        id: 'vampire-lord-vampire-bite', anim: 'slash', name: 'Vampire Bite', icon: 'art/vampire-lord-vampire-bite-v2-px36.png',
        description: 'Deals 35 piercing damage to one enemy and heals Vampire Lord 15HP. If the target is at 50HP or below, removes 1 Red or Blue Aether.',
        cost: ['vitality', 'wisdom'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 35, piercing: true }, { type: 'burnAether', from: ['strength', 'intelligence'], below: 50 },
          { type: 'heal', amount: 15, on: 'self' }],
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_003' },
      },
      {
        id: 'vampire-lord-flee', anim: 'mist', name: 'Flee', icon: 'art/vampire-lord-flee-v2-px36.png',
        description: 'This skill makes Vampire Lord invulnerable for 1 turn. Swaps to Swarm of Bats on cooldown.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'invulnerable', turns: 1 }],
        swap: swarmOfBats,
      },
    ],
  };

  const lich = {
    id: 'lich',
    name: 'Lich',
    job: 'Boss', // the title under his name (kito, Dec 27)
    group: 'villain',
    description: 'An undead sorcerer who drains the life from his enemies, spreads decay, and stops time to unleash his spells all at once.',
    unlock: 'Mission: Rotting Earth',
    mission: { id: 'lich', minLevel: 11, name: 'Rotting Earth', wins: 10, streak: 4, characters: ['vampire-lord'],
      text: 'Win 10 battles with the Vampire Lord on your team, including a streak of 4 wins in a row. Quick and Ranked wins count. A battle without them on your team doesn\'t count or break the streak.' },
    portrait: 'art/lich-face-pixel.png',
    render: 'art/lich-full-body-platform-pixel.png',
    mainAether: 'intelligence',
    sprite: { base: 'art/sprites/lich-', w: 192, h: 200, ax: 96, feet: 194, faces: 'right',
      frames: { idle: 8, move: 8, cast: 8, hurt: 5, ko: 6, victory: 5, 'rotting-earth': 8 },
      overlays: { 'rotting-earth': { w: 112, h: 120 } } },
    skills: [
      {
        id: 'lich-drain', name: 'Lich Drain', icon: 'art/lich-drain-px36.png', anim: 'cast', beam: 'drain-beam',
        description: 'Steals 10 HP from one enemy each turn for 2 turns. On the last turn, the enemy permanently deals 5 less non-affliction damage. This stacks.',
        cost: ['intelligence'], cooldown: 1, classes: ['Magical', 'Channeled'], target: 'enemy',
        effects: [{ type: 'channel', amount: 10, turns: 2, drainHealth: true, finish: [{ type: 'damageDown', amount: 5, permanent: true }] }],
      },
      {
        id: 'lich-decay', name: 'Decay', icon: 'art/lich-decay-px36.png', anim: 'cast', beam: 'decay-beam',
        description: 'Deals 10 affliction damage to one enemy each turn for 2 turns. On the last turn, applies a permanent affliction that deals 5 damage per turn and does not trigger Rotting Earth. Reapplying it does not stack.',
        cost: ['vitality'], cooldown: 1, classes: ['Affliction', 'Channeled'], target: 'enemy',
        effects: [{ type: 'channel', amount: 10, turns: 2, finish: [{ type: 'afflict', amount: 5, delay: true, permanent: true, refresh: true, noRotting: true }] }],
      },
      {
        id: 'lich-deathfrost', name: 'Deathfrost', icon: 'art/lich-deathfrost-px36.png', anim: 'cast', beam: 'frost-beam',
        description: 'Deals 10 damage to one enemy each turn for 2 turns. On the last turn, also deals 15 piercing damage and stuns all of their skills for 1 turn.',
        cost: ['wisdom'], cooldown: 1, classes: ['Magical', 'Channeled'], target: 'enemy',
        effects: [{ type: 'channel', amount: 10, turns: 2, finalDamage: 15, finish: [{ type: 'stun', turns: 1 }] }],
      },
      {
        id: 'lich-stop-time', name: 'Stop Time', icon: 'art/lich-stop-time-px36.png', anim: 'cast', windup: 'move',
        description: 'Fully stuns every other character for 1 turn. Lich’s next harmful skill deals all of its damage immediately and lasts 1 turn.',
        cost: ['random', 'random', 'random'], cooldown: 4, classes: ['Tactical', 'Instant', 'Bypassing'], target: 'everyoneElse',
        effects: [{ type: 'stun', turns: 1 }, { type: 'fastChannel', permanent: true, on: 'self' }],
      },
    ],
    passive: {
      id: 'lich-rotting-earth', name: 'Rotting Earth', icon: 'art/lich-rotting-earth-px36.png', classes: ['Passive', 'Instant'],
      description: 'Enemies that take damage from Lich cannot be healed for 1 turn. If Lich channels a skill on an enemy for both turns, they permanently take 5 additional damage from him. This stacks.',
      rottingEarth: 5,
    },
  };

  const tiamat = {
    id: 'tiamat',
    name: 'Tiamat (FFI)', // (FFI) like the other Final Fantasy I characters (kito, Dec 28)
    job: 'Boss',
    group: 'villain',
    description: 'A six-headed dragon who rules the skies with poisonous breath, elemental blasts, and the power of the Wind Crystal.',
    unlock: 'Mission: The Wind Crystal',
    // kito, Dec 28: Kraken now unlocks Tiamat (it was Marilith, who now unlocks Kraken).
    mission: { id: 'tiamat', minLevel: 16, name: 'The Wind Crystal', wins: 10, streak: 4, characters: ['kraken'],
      text: 'Win 10 battles with Kraken on your team, including 4 wins in a row. Quick and Ranked wins count. A battle without them on your team doesn\'t count or break the streak.' },
    portrait: 'art/tiamat-face-pixel.png',
    render: 'art/tiamat-full-body-pixel.png',
    mainAether: 'intelligence',
    sprite: {
      base: 'art/sprites/tiamat-sixfold-', w: 202, h: 150, ax: 101, feet: 145, faces: 'right',
      dashMotion: 'walk', dual: 'arcane-carapace',
      frames: { idle: 12, idle2: 12, walk: 8, hurt: 3, victory: 4, ko: 4,
        'wind-bite': 6, 'volt-bite': 6, 'venom-bite': 6,
        'wind-cast': 12, 'volt-cast': 12, 'venom-cast': 12, carapace: 12,
        tornado: 8, 'venom-fangs': 8,
        'bolt-1': 6, 'bolt-2': 6, 'bolt-3': 6, 'bolt-4': 6, 'bolt-5': 6, 'bolt-6': 6, 'bolt-7': 6, 'bolt-8': 6 },
      sheets: { hurt: 'art/sprites/tiamat-hurt.png', victory: 'art/sprites/tiamat-victory.png', ko: 'art/sprites/tiamat-ko.png' },
      overlays: {
        tornado: { w: 80, h: 48, launch: { x: 0.23, y: 0.73, frame: 6 } },
        'venom-fangs': { w: 80, h: 48, launch: { x: 0.34, y: 0.56, frame: 6 } },
        ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [
          `bolt-${i + 1}`, { w: 84, h: 48, launch: { x: 0.28, y: 0.40, frame: 6 } },
        ])),
      },
    },
    skills: [
      {
        id: 'tiamat-tempest-breath', name: 'Tempest Breath', icon: 'art/tiamat-hydra-strike-px36.png', anim: 'wind-cast',
        description: 'For 3 turns, the Predatory Heads deal 10 additional damage and their strikes become piercing. The strike gains 1% bonus damage for every 2 HP the target is missing, or 1% per missing HP if the target has 40 HP or less before the hit.',
        cost: ['vitality'], cooldown: 3, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'mode', mode: 'tempest-breath', label: 'Tempest Breath', turns: 3 }],
      },
      {
        id: 'tiamat-voltaic-fangs', name: 'Voltaic Fangs', icon: 'art/tiamat-tri-attack-px36.png', anim: 'volt-cast',
        description: 'For 3 turns, the Reactive Heads deal 10 additional damage and deal 5 piercing damage to all enemies, including the main target, and paralyze their cooldowns for 1 turn. The main target gains one stack that reduces their next non-affliction hit from a harmful skill by 10. Stacks last until used, and each strike consumes one stack.',
        cost: ['intelligence'], cooldown: 3, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'mode', mode: 'voltaic-fangs', label: 'Voltaic Fangs', turns: 3 }],
      },
      {
        id: 'tiamat-venomous-breath', name: 'Venomous Breath', icon: 'art/tiamat-poison-gas-px36.png', anim: 'venom-cast',
        description: 'For 3 turns, the Dominant Heads deal 5 additional damage and their strikes deal affliction damage. Enemies they strike take 10% of their current HP as affliction damage each turn for 2 turns, or 20% if they have at least 60 HP when the poison ticks. The poison stacks. The strike puts the enemy’s last used skill on a 1-turn cooldown, or adds 1 turn if it is already cooling down.',
        cost: ['strength'], cooldown: 3, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'mode', mode: 'venomous-breath', label: 'Venomous Breath', turns: 3 }],
      },
      {
        id: 'tiamat-arcane-carapace', name: 'Arcane Carapace', icon: 'art/tiamat-magic-resistance-px36.png', anim: 'carapace',
        description: 'For 2 turns, Tiamat gains 15 damage reduction against Magical skills and is immune to stuns from Magical skills. Each round, the first enemy to target Tiamat with a harmful Magical skill takes 10 piercing damage after their skill resolves. Tiamat cannot retaliate while her offensive skills are stunned.',
        cost: ['wisdom'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'mode', mode: 'arcane-carapace', label: 'Arcane Carapace', turns: 2 },
          { type: 'reduce', amount: 15, turns: 2, against: ['Magical'] }],
      },
    ],
    passive: {
      id: 'tiamat-sixfold-instinct', name: 'Sixfold Instinct', icon: 'art/tiamat-wind-crystal-px36.png', classes: ['Passive', 'Instant'],
      description: 'Predatory Heads deal 5 damage to the enemy with the lowest health at the end of Tiamat’s turn. Reactive Heads deal 5 damage to the first enemy to use a new harmful skill each round, after it resolves. Dominant Heads deal 5 damage to the enemy with the highest health at the end of the enemy team’s turn. Each pair can strike once per round. The heads cannot strike while Tiamat’s offensive skills are stunned. These strikes cannot trigger one another.',
      sixfold: true, revisedBreaths: true,
    },
  };

  // Marilith (kito, Dec 27): a boss, unlocked with Lich. Flame Sword lights her swords: while it lasts, Sword Slash
  // hits the whole enemy team and burns them for two turns. Her battle sprite swaps to its ignited sheets (sprite.dual).
  // Wrath of a Snake: every enemy skill that damages her adds a sword stack (+5 per stack to her opening slash and Coil), and her
  // face turns to the angry one while she has any.
  const marilith = {
    id: 'marilith',
    name: 'Marilith (FFI)',
    job: 'Boss', // the title under her name (kito, Dec 27)
    group: 'villain',
    description: 'A six-armed snake queen. She crushes one enemy in her coils, sets her swords on fire to cut down the whole enemy team, and every wound only makes her angrier.',
    unlock: 'Mission: The Snake Queen',
    // kito: "4 wins in a row with Lich and 10 games with lich". Missions count wins, the way Lich's own mission does.
    mission: { id: 'marilith', minLevel: 11, name: 'The Snake Queen', wins: 10, streak: 4, characters: ['lich'],
      text: 'Win 10 battles with Lich on your team, including a streak of 4 wins in a row. Quick and Ranked wins count. A battle without them on your team doesn\'t count or break the streak.' },
    portrait: 'art/marlith-face-pixel.png',
    angryPortrait: 'art/marlith-angry-face-pixel.png', // shown while Wrath of a Snake has stacks
    render: 'art/marlith-full-body-platform-pixel.png',
    mainAether: 'strength', // the diamond beside the name in the wide-screen character list
    // Battlefield sprite cut from kito's Marilith sheet. Every *2 sheet is the ignited version, played while Flame Sword
    // is on; the ignited Sword Slash (slash2) is her whole-team fire sweep, since it hits every enemy then.
    // She has no hurt row, so a hit plays her Enrage row: being hurt is what makes her angry.
    sprite: { base: 'art/sprites/marlith-', w: 292, h: 216, ax: 146, feet: 212, faces: 'right', dual: 'flame-sword',
      frames: { idle: 4, idle2: 4, slash: 8, slash2: 8, ignite: 6, coil: 8, coil2: 7, enrage: 5, enrage2: 5,
        hurt: 5, hurt2: 5, victory: 5, victory2: 5, slither: 6, slither2: 6, ko: 7, ko2: 7 },
      sheets: { hurt: 'art/sprites/marlith-enrage.png', hurt2: 'art/sprites/marlith-enrage2.png' } },
    skills: [
      {
        id: 'marlith-sword-slash', anim: 'slash', name: 'Sword Slash', icon: 'art/marlith-sword-slash-px36.png',
        description: 'Marilith deals 5 piercing damage to one enemy, then deals 5 piercing damage to them on each of her next 2 turns. Reapplying the effect refreshes its duration. Wrath of a Snake only boosts the initial hit.',
        cost: ['random'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy', refresh: true,
        effects: [{ type: 'damage', amount: 5, piercing: true }, { type: 'bleed', amount: 5, turns: 2, noWrath: true }],
        modes: { 'flame-sword': { target: 'enemies',
          effects: [{ type: 'afflict', now: 10, amount: 5, turns: 3, noWrath: true }] } },
        fx: hit,
      },
      {
        id: 'marlith-coil', anim: 'coil', name: 'Coil', icon: 'art/marlith-coil-px36.png',
        description: 'Marilith wraps an enemy with her snake-like appendage dealing 10 damage every turn. This skill will end if Marilith is stunned, slept, or dies. This skill can\'t be removed by helpful effects. Coil can only affect one enemy at a time: using it on another enemy ends it on the previous one.',
        cost: ['strength', 'random'], cooldown: 2, classes: ['Physical', 'Control', 'Bypassing'], target: 'enemy',
        // `endless`: hits every turn until something ends it. `exclusive`: a new Coil ends her old one.
        // `uncleansable`: Cleanse and Regen can't take it off.
        exclusive: true, uncleansable: true,
        effects: [{ type: 'channel', amount: 10, turns: 1, endless: true }],
        fx: { delivery: 'melee', impact: 'impacts/symmetrical_impact_003' },
      },
      {
        id: 'marlith-flame-sword', anim: 'ignite', name: 'Flame Sword', icon: 'art/marlith-flame-sword-px36.png',
        description: 'For 2 turns, Sword Slash instead deals 10 affliction damage to all enemies, then burns each of them for 5 affliction damage on each of Marilith’s next 2 turns. Reapplying the burn refreshes its duration. Wrath of a Snake only boosts the initial hit.',
        cost: ['strength', 'strength'], cooldown: 3, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'mode', mode: 'flame-sword', label: 'Flame Sword', turns: 2 }],
        fx: { delivery: 'self', impact: 'type/fire' },
      },
      {
        id: 'marlith-slither-away', anim: 'slither', name: 'Slither Away', icon: 'art/marlith-slither-away-px36.png',
        description: 'Marilith becomes invulnerable for one turn.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'invulnerable', turns: 1 }],
      },
    ],
    passive: {
      id: 'marlith-wrath-of-a-snake', name: 'Wrath of a Snake', icon: 'art/marlith-wrath-of-a-snake-px36.png', classes: ['Passive', 'Instant'],
      description: 'Whenever an enemy skill damages Marilith on the turn it is used, she gains 1 sword stack, up to 5. Each stack adds 5 damage to the opening hit of Sword Slash and every hit of Coil. A skill only grants 1 stack even if it hits her more than once.',
      wrath: 5, wrathMax: 5,
    },
  };

  // Kraken (kito, Dec 28): a boss between Marilith and Tiamat. Ink Supremacy blinds every enemy his harmful skills land
  // on for 2 turns (refreshed, not stacked): a blinded character's next Physical skill misses. Tentacle Slam and Waterga hit twice as often against the blind.
  // Tentacle Counter is invisible and blinds only whoever it counters, for every class of skill.
  const kraken = {
    id: 'kraken',
    name: 'Kraken (FFI)',
    job: 'Boss',
    group: 'villain',
    description: 'A tentacled fiend of the deep who floods the battlefield and blinds his enemies with ink. The blinder they are, the harder he hits.',
    unlock: 'Mission: The Fiend of Water',
    // kito, Dec 28: "make Marilith unlock kraken and kraken unlock Tiamat". The same goal Tiamat had with Marilith.
    mission: { id: 'kraken', minLevel: 16, name: 'The Fiend of Water', wins: 10, streak: 4, characters: ['marilith'],
      text: 'Win 10 battles with Marilith on your team, including 4 wins in a row. Quick and Ranked wins count. A battle without them on your team doesn\'t count or break the streak.' },
    portrait: 'art/kraken-face-pixel.png',
    render: 'art/kraken-platform-pixel.png',
    mainAether: 'intelligence',
    // Battlefield sprite cut from kito's Kraken sheets (Dec 28): the sheet's rows, the Tentacle Slam sheet kito sent after
    // (Dec 29, its checkered background taken out), and his
    // Water Fountain and ink pictures as the effects that play over whoever Waterga and the ink land on. Pixel art in
    // both art settings: the Smooth setting never changes the battlefield (kito, Dec 29).
    sprite: { base: 'art/sprites/kraken-', w: 426, h: 342, ax: 213, feet: 338, faces: 'right',
      frames: { idle: 5, move: 8, hurt: 4, ko: 6, victory: 6, cast: 6, counter: 8, ink: 8, slam: 12, water: 8, splash: 8 },
      overlays: { water: { w: 338, h: 442 }, splash: { w: 436, h: 152, feet: 330 } }, dashMotion: 'move' },
    skills: [
      {
        id: 'kraken-tentacle-slam', name: 'Tentacle Slam', icon: 'art/kraken-tentacle-slam-px36.png', anim: 'slam',
        description: 'Kraken slams an enemy with 4 tentacles, dealing 5 damage per hit. If they are blinded, this skill does 8 hits instead.',
        cost: ['intelligence', 'random'], cooldown: 1, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [...Array(4).fill({ type: 'damage', amount: 5 }), ...Array(4).fill({ type: 'damage', amount: 5, ifHas: 'blind' })],
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_003' },
      },
      {
        id: 'kraken-waterga', name: 'Waterga', icon: 'art/kraken-waterga-px36.png', anim: 'cast', overlay: 'water',
        description: 'Kraken spews water all over the battlefield, dealing 10 damage to all enemies. For 1 turn, they take 5 more damage from Magical skills. Hits twice if the enemy is blinded, and then they take 10 more damage from Magical skills.',
        cost: ['intelligence', 'random'], cooldown: 1, classes: ['Magical', 'Instant'], target: 'enemies',
        // kito, Dec 29: "the +5 magical damage should stack twice if wateraga hits twice".
        effects: [{ type: 'damage', amount: 10 }, { type: 'damage', amount: 10, ifHas: 'blind' },
          { type: 'soak', amount: 5, turns: 1, against: ['Magical'] }, { type: 'soak', amount: 5, turns: 1, against: ['Magical'], ifHas: 'blind' }],
      },
      {
        id: 'kraken-tentacle-counter', name: 'Tentacle Counter', icon: 'art/kraken-tentacle-counter-px36.png', anim: 'cast',
        // kito, Dec 28: invisible; only the countered character is blinded; 20 damage (no 40 damage on the already blinded);
        // and that blind makes them miss with any skill, not only a Physical one.
        description: 'Kraken chooses one enemy and counters the first harmful skill they use. If it is countered, they take 20 damage and are blinded. This blind makes their next harmful skill of any class miss, not only a Physical one. This skill is invisible.',
        cost: ['random'], cooldown: 2, classes: ['Physical', 'Instant', 'Invisible'], target: 'enemy',
        inkless: true, // Ink Supremacy doesn't blind the enemy he uses it on: only a successful counter does
        effects: [{ type: 'snare', amount: 20, turns: 1, blindsAll: true }],
      },
      {
        id: 'kraken-ink-defense', name: 'Ink Defense', icon: 'art/kraken-ink-defense-px36.png', anim: 'ink',
        description: 'For 1 turn, every harmful skill the enemy uses on Kraken\'s team is redirected to Kraken, he takes 20% less damage, and anyone who uses a harmful skill on him is blinded.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [{ type: 'redirect', turns: 1, blinds: true }, { type: 'reduce', amount: 0, percent: 20, turns: 1 }],
      },
    ],
    passive: {
      id: 'kraken-ink-supremacy', name: 'Ink Supremacy', icon: 'art/kraken-ink-supremacy-px36.png', classes: ['Passive', 'Instant'],
      description: 'Whenever Kraken uses a harmful skill on an enemy, they are blinded for 2 turns, or until they miss with one Physical skill. Blinding them again starts the 2 turns over. Kraken does double attacks to any enemy that is blinded.',
      ink: true, blindTurns: 2,
    },
  };

  // Ninja (kito, Dec 29): a job, unlocked through the Thief (in Final Fantasy I the Thief becomes the Ninja). Kit from
  // kito's kit sheet. Stealth is a new invulnerability: nothing gets through it, Bypassing skills included, and it ends
  // as soon as she uses a new skill. Smoke Bomb and Kaginawa give it for 1 turn, and it stays on through her next turn so
  // she can use Katana from it (`lingers`, the way Red Mage's "for 1 turn" modes do).
  // Ninja Tools: slot 3 shows a different one of its three tools each turn (`tools`), and Shuriken's slot turns into
  // Fukiya once its 3 throws are spent (`swap` with `swapWhen: 'spent'`). Each tool has an equip animation (equip-*).
  const ninjaStealth = { type: 'stealth', turns: 1, on: 'self' };
  const ninjaFukiya = {
    id: 'ninja-fukiya', name: 'Fukiya', icon: 'art/ninja-fukiya-px36.png', anim: 'blowgun', projectile: 'dart',
    description: 'One enemy is dealt 5 affliction damage and their non-affliction damage is reduced by 10 for 1 turn, each turn for 2 turns. On the first turn, removes 1 random Aether from that enemy. If used from Stealth, this deals 10 affliction damage instead and removes 1 random Aether each turn.',
    cost: [], cooldown: 1, classes: ['Affliction', 'Instant'], target: 'enemy',
    // `stealthBonus`: used from Stealth, each of its hits deals that much more (the hit on her next turn too).
    // kito, Dec 29: "Make ninjas Fukiya 5 affliction normally and 10 during stealth".
    stealthBonus: 5,
    effects: [{ type: 'afflict', amount: 5, turns: 2, damageDown: 10, burnFromStealth: true }, { type: 'burnAether', from: ['strength', 'intelligence', 'vitality', 'wisdom'] }],
  };
  const ninjaCaltrops = {
    id: 'ninja-caltrops', name: 'Caltrops', icon: 'art/ninja-caltrops-px36.png', anim: 'caltrops', tool: 'caltrops',
    description: 'Permanently, enemies that use a new harmful skill are dealt 3 piercing damage (stacks).',
    cost: ['random'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemies',
    effects: [{ type: 'caltrops', amount: 3, permanent: true }],
  };
  const ninjaMetsubushi = {
    id: 'ninja-metsubushi', name: 'Metsubushi', icon: 'art/ninja-metsubushi-px36.png', anim: 'egg', projectile: 'egg-fly', overlay: 'burst', tool: 'eggshell',
    description: 'One enemy is fully Blinded for 2 turns, or until they use a new skill, and is dealt 5 affliction damage. A harmful skill they use while Blinded misses, of any class. Metsubushi can\'t be used on an enemy already affected by it.',
    cost: ['random'], cooldown: 0, classes: ['Affliction', 'Instant'], target: 'enemy', unlessAffected: true,
    // kito, Dec 29: "make Metsubushi last 3 turns or until they use a new skill and make it unusable on an already affected enemy",
    // then "Actually make it 2 turns".
    // `full`: a harmful skill of theirs misses, of any class; the blind ends once they use any new skill.
    effects: [{ type: 'blind', turns: 2, full: true }, { type: 'afflict', amount: 5, once: true }],
  };
  const ninjaKaginawa = {
    id: 'ninja-kaginawa', name: 'Kaginawa', icon: 'art/ninja-kaginawa-px36.png', anim: 'hook', then: 'stealth-in', tool: 'hook',
    description: 'The Ninja removes all enemy skills from herself and is Stealthed for 1 turn. Stealth\'s invulnerability cannot be bypassed.',
    // kito, Dec 29: "make ninjas kaginawa 1 random instead".
    cost: ['random'], cooldown: 3, classes: ['Tactical', 'Instant'], target: 'self',
    effects: [{ type: 'cleanse', kind: 'harmful' }, ninjaStealth],
  };
  const ninja = {
    id: 'ninja',
    group: 'job', // a job, like the six starters (kito's kit sheet: "Ninja (Job)")
    name: 'Ninja (FFI)',
    job: 'Job',
    description: 'A shadow of the Thief\'s trade. The Ninja slips into Stealth where no attack can follow, strikes from it with her katana, and pulls a different tool from her kit every turn.',
    unlock: 'Mission: Stalker Of The Night',
    mission: { id: 'ninja', minLevel: 1, name: 'Stalker Of The Night', wins: 5, characters: ['thief'], modes: ['ranked', 'quick'],
      text: 'Win 5 Ranked or Quick battles with the Thief on your team.' },
    portrait: 'art/ninja-face-pixel.png',
    render: 'art/ninja-moonlight-chunkier-pixel.png',
    mainAether: 'strength',
    // Battlefield sprite cut from kito's Ninja sheet (Dec 29): every frame drawn on it. Her own animations share one box;
    // the shuriken, egg, dart and the egg's burst are effects that fly or play on whoever she aims at (overlays).
    // While she's in Stealth she stands in her Stealth loop instead of her idle.
    sprite: { base: 'art/sprites/ninja-', w: 353, h: 128, ax: 105, feet: 120, faces: 'right', stealthIdle: 'stealth',
      frames: { idle: 3, move: 7, hurt: 3, victory: 3, ko: 4, katana: 4, throw: 3, shuriken: 4, caltrops: 4, toss: 2, smoke: 5,
        egg: 4, 'egg-fly': 2, burst: 4, blowgun: 3, dart: 4, hook: 3, 'stealth-in': 4, stealth: 4,
        'equip-eggshell': 4, 'equip-blowgun': 4, 'equip-hook': 4, 'equip-caltrops': 4 },
      overlays: { shuriken: { w: 48, h: 48, feet: 72 }, 'egg-fly': { w: 73, h: 42, feet: 69 }, dart: { w: 67, h: 29, feet: 62 },
        burst: { w: 105, h: 100, feet: 150 } },
      dashMotion: 'move' },
    passive: {
      id: 'ninja-tools', name: 'Ninja Tools', icon: 'art/ninja-tools-px36.png', classes: ['Passive', 'Instant'],
      description: 'Skill slot 3 will randomly cycle through its 3 different alternates each turn. The same skill cannot repeat two turns in a row.',
    },
    skills: [
      {
        id: 'ninja-katana', name: 'Katana', icon: 'art/ninja-katana-px36.png', anim: 'katana',
        description: 'Deals 33 piercing damage to one enemy. May only be used from Stealth. If this contributes to the kill of an enemy (they die the same turn it\'s used on them), the Ninja tosses another Smoke Bomb at her feet and its effect is re-applied to her.',
        cost: ['random', 'random'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
        requires: { stealth: true },
        // `killStealth`: an enemy it hit who is down by the end of her turn gives her Smoke Bomb's Stealth again.
        killStealth: 'ninja-smoke-bomb',
        effects: [{ type: 'damage', amount: 33, piercing: true }],
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_004' },
      },
      {
        id: 'ninja-shuriken', name: 'Shuriken', icon: 'art/ninja-shuriken-px36.png', anim: 'throw', projectile: 'shuriken',
        description: 'Deals 20 piercing damage to one enemy, bypasses invulnerability, and cannot miss. Executes the enemy if the hit drops them to 5 HP or less. From Stealth, deals 5 more damage and executes at 10 HP or less. The Ninja carries 3 Shuriken per match, then switches to Fukiya.',
        cost: ['random'], cooldown: 0, classes: ['Physical', 'Instant', 'Bypassing'], target: 'enemy',
        uses: 3, stealthBonus: 5, cannotMiss: true,
        effects: [{ type: 'damage', amount: 20, piercing: true, executeAt: 5, stealthExecuteAt: 10 }],
        // Out of Shuriken, the slot is Fukiya for the rest of the battle, with her blowgun equip animation.
        swap: ninjaFukiya, swapWhen: 'spent', equip: 'equip-blowgun',
      },
      // Ninja Tools: the slot shows one of these, a different one each turn.
      { ...ninjaCaltrops, tools: [ninjaCaltrops, ninjaMetsubushi, ninjaKaginawa] },
      {
        id: 'ninja-smoke-bomb', name: 'Smoke Bomb', icon: 'art/ninja-smoke-bomb-px36.png', windup: 'toss', anim: 'smoke', then: 'stealth-in',
        description: 'The Ninja becomes stealthed for 1 turn. Stealth\'s invulnerability cannot be bypassed and ends if the Ninja uses a new skill.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        effects: [ninjaStealth],
      },
    ],
  };

  // Master (kito, Dec 29): a job, the Black Belt's class change, unlocked through him. Kit from kito's kit sheet.
  // Awakening Breath puts him in the `awakening` mode for 2 turns: his battle frames switch to the blue-aura set (kito: "the
  // animation frames with him having a blue aura around him is during awakening breath"), and Reflecting Strike and
  // Retaliatory Strikes cost less random Aether (kito, Dec 29: "make retaliatory strikes cost 1 random during awakening
  // breath"); Evasion Guard makes a skill of any class miss.
  const master = {
    id: 'master',
    group: 'job', // a job, like the six starters (kito's kit sheet: "Master")
    name: 'Master (FFI)',
    job: 'Job',
    description: 'The Black Belt\'s training complete. The Master turns an enemy\'s strike back on the foe he marked, guards his allies behind a barrier of a thousand palms, and awakens his breath to fight on past any blow.',
    unlock: 'Mission: The Fruits Of My Training',
    mission: { id: 'master', minLevel: 1, name: 'The Fruits Of My Training', wins: 5, characters: ['monk'], modes: ['ranked', 'quick'],
      text: 'Win 5 Ranked or Quick battles with the Black Belt on your team.' },
    portrait: 'art/master-face-pixel.png',
    render: 'art/master-full-body-v3-pixel.png',
    mainAether: 'vitality',
    // Battlefield sprite cut from kito's two Master sheets (Dec 29): the plain one, and the blue-aura one for while
    // Awakening Breath is on (`dual`: each animation's name with a 2, and his awakening stance). Every frame is drawn
    // on one canvas; `size` draws the box larger than the others' so he stands as tall as the Black Belt while the
    // palm barrier still fits above him.
    sprite: { base: 'art/sprites/master-', w: 276, h: 202, ax: 137, feet: 181, faces: 'right', size: 1.19, dual: 'awakening',
      frames: { idle: 4, walk: 5, move: 4, hurt: 5, victory: 5, ko: 5, palm: 5, barrier: 6, exhale: 5, guard: 3, idle2: 4, walk2: 4, move2: 4, hurt2: 5, victory2: 4, ko2: 6, palm2: 5, barrier2: 6, awaken: 4, guard2: 3 },
      dashMotion: 'move' },
    skills: [
      {
        id: 'master-reflecting-strike', name: 'Reflecting Strike', icon: 'art/master-reflecting-strike-px36.png', anim: 'palm', linger: 250,
        description: 'Deals 30 damage to one enemy and marks them for 1 turn. For 1 turn, the first new enemy harmful skill that targets the Master is reflected to the marked target. The mark is invisible.',
        cost: ['vitality', 'random'], cooldown: 1, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 30 }, { type: 'reflectMark', turns: 1 }],
        modes: { awakening: { cost: ['random', 'random'] } },
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_003' },
      },
      {
        id: 'master-awakening-breath', name: 'Awakening Breath', icon: 'art/master-awakening-breath-px36.png', windup: 'exhale', anim: 'awaken', linger: 600,
        description: 'For 2 turns, the Master ignores enemy non-damage effects, deals 5 more damage, and cannot have his health reduced below 1HP. During this time, Reflecting Strike costs 2 random Aether and Retaliatory Strikes costs 1 random Aether. This skill may be used even while stunned.',
        cost: ['wisdom'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self',
        whileStunned: true,
        effects: [{ type: 'mode', mode: 'awakening', label: 'Awakening Breath', turns: 2, on: 'self' }, { type: 'ignore', what: 'nonDamage', turns: 2, on: 'self' },
          { type: 'boost', amount: 5, turns: 2, on: 'self' }, { type: 'endure', turns: 2, on: 'self' }],
      },
      {
        id: 'master-retaliatory-strikes', name: 'Retaliatory Strikes', icon: 'art/master-retaliatory-strikes-px36.png', anim: 'barrier', linger: 800,
        description: 'Grants the Master\'s entire team 20 points of destructible defense for 2 turns. Any enemy that uses a new skill on a member of your team is dealt 15 damage (once). If the DD is destroyed on an ally, this will not deal damage to an enemy who attacks them.',
        cost: ['random', 'random'], cooldown: 3, classes: ['Physical', 'Instant'], target: 'allies',
        effects: [{ type: 'defense', amount: 20, turns: 2 }, { type: 'retaliate', amount: 15, turns: 2 }],
        modes: { awakening: { cost: ['random'] } },
      },
      {
        id: 'master-evasion-guard', name: 'Evasion Guard', icon: 'art/master-evasion-guard-px36.png', anim: 'exhale', counterAnim: 'guard',
        description: 'Target the Master or an ally for 1 turn. The next new enemy physical skill used on them will miss, and the attacking enemy is dealt 15 damage. If Awakening Breath is active, this will make the first new enemy skill of any class miss instead. This is invisible.',
        cost: ['vitality'], cooldown: 2, classes: ['Physical', 'Instant', 'Invisible'], target: 'ally',
        effects: [{ type: 'counter', turns: 1, amount: 15, against: ['Physical'], miss: true }],
        modes: { awakening: { effects: [{ type: 'counter', turns: 1, amount: 15, miss: true }] } },
      },
    ],
  };

  // Knight (kito, Dec 29): a job, the Warrior's class change, unlocked through him. Kit from kito's kit sheet.
  // Shield Throw puts him in the `shieldless` mode through his next turn: Shield Slam and Shield Guard can't be used,
  // Sword Lunge gives no destructible defense, and his battle frames switch to the set where he has no shield (kito: "Make
  // sure to use the frames without a shield when he throws his and doesn't have one").
  const noShield = 'Can\'t be used without his shield: it was thrown.';
  const knightLunge = [{ type: 'damage', amount: 15 }, { type: 'taunt', turns: 1 }];
  const knight = {
    id: 'knight',
    group: 'job', // a job, like the six starters (kito's kit sheet: "Knight")
    name: 'Knight (FFI)',
    job: 'Job',
    description: 'The Warrior\'s oath fulfilled. The Knight draws every blow to himself, slams and hurls his shield to shut enemies down, and raises it over his whole team.',
    unlock: 'Mission: Power Isn\'t Everything',
    mission: { id: 'knight', minLevel: 1, name: 'Power Isn\'t Everything', wins: 5, characters: ['warrior'], modes: ['ranked', 'quick'],
      text: 'Win 5 Ranked or Quick battles with the Warrior on your team.' },
    portrait: 'art/knight-face-v2-pixel.png',
    render: 'art/knight-full-body-pixel.png',
    mainAether: 'strength',
    // Battlefield sprite cut from kito's Knight sheets (Dec 29). `dual`: while his shield is thrown each animation's
    // name with a 2 plays (frames where he has no shield). `dodge` plays when a skill misses him; `shield-fly` is the
    // thrown shield. `size` draws the box larger so Shield Guard's dome fits while he stands as tall as the Warrior.
    sprite: { base: 'art/sprites/knight-', w: 438, h: 186, ax: 156, feet: 155, faces: 'right', size: 1.22, dual: 'shieldless',
      frames: { idle: 8, walk: 8, move: 8, victory: 8, hurt: 4, ko: 8, lunge: 6, slam: 7, throw: 5, guard: 7, dodge: 8,
        idle2: 2, walk2: 2, move2: 2, hurt2: 3, victory2: 3, lunge2: 7, dodge2: 8, 'shield-fly': 4 },
      overlays: { 'shield-fly': { w: 117, h: 85, feet: 85 } },
      dashMotion: 'move' },
    passive: {
      // kito, Dec 29: "make the passive this instead" (it was a 20% chance after each new skill). `ruse`: the new skills it takes.
      id: 'knight-ruse', name: 'Ruse', icon: 'art/knight-ruse-px36.png', classes: ['Passive', 'Instant'], ruse: 3,
      description: 'After Knight uses 3 new skills, the next enemy harmful skill used on him will miss. This effect cannot stack.',
    },
    skills: [
      {
        id: 'knight-sword-lunge', name: 'Sword Lunge', icon: 'art/knight-sword-lunge-px36.png', anim: 'lunge',
        description: 'Deals 15 damage to one enemy and forces them to only be able to target Knight with new harmful skills for 1 turn. If Knight has his shield, he raises it gaining 15 destructible defense for 1 turn.',
        cost: ['strength'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy',
        effects: [...knightLunge, { type: 'defense', amount: 15, turns: 1, on: 'self' }],
        modes: { shieldless: { effects: knightLunge } },
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_004' },
      },
      {
        id: 'knight-shield-slam', name: 'Shield Slam', icon: 'art/knight-shield-slam-px36.png', anim: 'slam',
        description: 'Deals 35 damage to one enemy and stuns their harmful skills for 1 turn. Passive: Ruse will guarantee the first enemy skill used against him misses for 1 turn. This cannot be used without his shield.',
        cost: ['vitality', 'strength'], cooldown: 2, classes: ['Physical', 'Instant'], target: 'enemy',
        requires: { notMode: 'shieldless', reason: noShield },
        effects: [{ type: 'damage', amount: 35 }, { type: 'stun', turns: 1, only: 'harmful' }, { type: 'ruse', on: 'self' }],
        fx: { delivery: 'melee', impact: 'impacts/directional_impact_003' },
      },
      {
        id: 'knight-shield-throw', name: 'Shield Throw', icon: 'art/knight-shield-throw-px36.png', anim: 'throw', projectile: 'shield-fly',
        // kito, Dec 29: "have the ricochet deal only 10 damage and silence the second enemy without cancelling their active skills".
        description: 'Deals 20 damage to one enemy, silences their skills for 1 turn, and cancels their active harmful non-instant skills. The following turn, the shield bounces to a random different enemy, dealing 10 damage to them and silencing their skills for 1 turn. For 1 turn, Knight loses his shield.',
        cost: ['vitality'], cooldown: 2, classes: ['Physical', 'Instant'], target: 'enemy',
        bounce: [{ type: 'damage', amount: 10 }, { type: 'silence', turns: 1, extra: 0 }],
        effects: [{ type: 'damage', amount: 20 }, { type: 'silence', turns: 1, extra: 0 }, { type: 'cancelActive' }, { type: 'bounce' },
          { type: 'mode', mode: 'shieldless', label: 'Shield Thrown', turns: 1, lingers: true, on: 'self' }],
      },
      {
        id: 'knight-shield-guard', name: 'Shield Guard', icon: 'art/knight-shield-guard-px36.png', anim: 'guard', linger: 600,
        description: 'For 1 turn, all members of your team gain 50% unpierceable damage reduction. This cannot be used without a shield.',
        cost: ['random'], cooldown: 2, classes: ['Tactical', 'Instant'], target: 'allies',
        requires: { notMode: 'shieldless', reason: noShield },
        effects: [{ type: 'reduce', amount: 0, percent: 50, unpierceable: true, turns: 1 }],
      },
    ],
  };

  // Black Wizard (kito, Dec 29): a job, the Black Mage's class change, unlocked through him. Kit from kito's kit sheet, with
  // ZAP! changed on kito's word (Dec 29: "Make ZAP! 5 piercing with a +5 damage bonus from QAKE instead"), and QAKE renamed
  // QUAKE (kito, Dec 30: "can we rename QAKE to QUAKE"; its id stays black-wizard-qake, so saved stats keep counting): QUAKE leaves
  // enemies Fractured (ZAP! does more to them), ZAP! leaves them Electrified (BANE does more to them each turn), QUAKE's
  // damage makes BANE last longer, and NUKE does more for each of his other skills on an enemy and ends them.
  const blackWizard = {
    id: 'black-wizard',
    group: 'job', // a job, like the six starters (kito's kit sheet: "Black Wizard")
    name: 'Black Wizard (FFI)',
    job: 'Job',
    description: 'The Black Mage\'s mastery complete. The Black Wizard splits the earth, sends lightning through whatever it cracked, poisons the air around his enemies and ends it all with one catastrophic blast.',
    unlock: 'Mission: Phenomenal Destructive Power',
    mission: { id: 'black-wizard', minLevel: 1, name: 'Phenomenal Destructive Power', wins: 5, characters: ['black-mage'], modes: ['ranked', 'quick'],
      text: 'Win 5 Ranked or Quick battles with the Black Mage on your team.' },
    portrait: 'art/black-wizard-face-pixel.png',
    render: 'art/black-wizard-full-body-pixel.png',
    mainAether: 'vitality',
    // Battlefield sprite cut from kito's Black Wizard sheet (Dec 29), at the sheet's own scale. Every frame faces right,
    // toward the enemy team (two of the sheet's hit frames were drawn facing left and are mirrored). The earthquake,
    // skeleton flash, poison cloud and blast play on whoever he hits; the lightning ball flies to them. `size` draws the
    // box larger so NUKE's rings fit over his head while he stands as tall as the others (the plain stretch of
    // beam under the rings is taken out, so they hang just over his raised hand and show in the top row too).
    sprite: { base: 'art/sprites/black-wizard-', w: 189, h: 163, ax: 96, feet: 153, faces: 'right', size: 1.31,
      frames: { idle: 5, walk: 6, hurt: 3, ko: 4, victory: 4, cast: 7, quake: 8, zap: 5, bane: 7, nuke: 7,
        'quake-fx': 6, 'zap-hit': 4, 'bane-gas': 5, 'nuke-blast': 3, 'zap-bolt': 5 },
      overlays: { 'quake-fx': { w: 175, h: 143, feet: 141 }, 'zap-hit': { w: 93, h: 128, feet: 125 }, 'bane-gas': { w: 193, h: 117, feet: 115 },
        'nuke-blast': { w: 220, h: 130, feet: 127 }, 'zap-bolt': { w: 106, h: 80 } } },
    skills: [
      {
        id: 'black-wizard-qake', name: 'QUAKE', icon: 'art/black-wizard-qake-px36.png', anim: 'quake', overlay: 'quake-fx', overlayWait: 380,
        description: 'Black Wizard causes a devastating earthquake, dealing 20 damage to all enemies. For 3 turns, affected enemies are Fractured and take 5 additional piercing damage from ZAP!',
        cost: ['vitality', 'random'], cooldown: 2, classes: ['Magical', 'Instant'], target: 'enemies', refresh: true,
        effects: [{ type: 'damage', amount: 20, extendAfflict: 1, extendMax: 3 }, { type: 'fracture', turns: 3 }],
      },
      {
        id: 'black-wizard-zap', name: 'ZAP!', icon: 'art/black-wizard-zap-px36.png', anim: 'zap', projectile: 'zap-bolt', overlay: 'zap-hit', overlayWait: 0,
        description: 'Black Wizard strikes all enemies with lightning, dealing 5 piercing damage and an additional 5 piercing damage to Fractured enemies. For 3 turns, affected enemies are Electrified and take 5 additional affliction damage from BANE each turn.',
        cost: ['intelligence'], cooldown: 2, classes: ['Magical', 'Instant'], target: 'enemies', refresh: true,
        effects: [{ type: 'damage', amount: 5, piercing: true, vsKind: 'fracture', vsAmount: 5 }, { type: 'electrify', turns: 3 }],
      },
      {
        id: 'black-wizard-bane', name: 'BANE', icon: 'art/black-wizard-bane-px36.png', anim: 'bane', overlay: 'bane-gas', overlayWait: 300,
        description: 'Black Wizard poisons all enemies, dealing 10 affliction damage each turn for 3 turns. Whenever an affected enemy receives damage from QUAKE, the duration of BANE on that enemy is extended by 1 turn, up to a maximum remaining duration of 3 turns.',
        cost: ['vitality', 'random'], cooldown: 3, classes: ['Magical', 'Instant'], target: 'enemies', refresh: true,
        effects: [{ type: 'afflict', amount: 10, turns: 3, vsKind: 'electrify', vsAmount: 5 }],
      },
      {
        id: 'black-wizard-nuke', name: 'NUKE', icon: 'art/black-wizard-nuke-px36.png', anim: 'nuke', overlay: 'nuke-blast', overlayWait: 560,
        description: 'Black Wizard unleashes a catastrophic magical explosion, dealing 25 piercing damage to all enemies. For each of his other skills currently affecting an enemy, NUKE deals 10 additional piercing damage to that enemy and ends those effects.',
        cost: ['strength', 'strength', 'random'], cooldown: 4, classes: ['Magical', 'Instant'], target: 'enemies',
        effects: [{ type: 'damage', amount: 25, piercing: true, consume: 10 }],
      },
    ],
  };

  // White Wizard (kito, Dec 30): the White Mage's class change. Kit from kito's kit sheet, word for word; kito: "make sure to
  // include the guardian angel and make it linger above the character it's affecting as if it was another character".
  const whiteWizard = {
    id: 'white-wizard',
    group: 'job', // a job, like the six starters (kito's kit sheet: "White Wizard")
    name: 'White Wizard (FFI)',
    job: 'Job',
    description: 'The White Mage\'s mastery complete. The White Wizard turns holy light into healing for his allies or a burning curse for his enemies, sets a guardian angel over an ally to catch them if they fall, and caps the damage his team takes with Protera.',
    unlock: 'Mission: From Faith to Divinity',
    mission: { id: 'white-wizard', minLevel: 1, name: 'From Faith to Divinity', wins: 5, characters: ['white-mage'], modes: ['ranked', 'quick'],
      text: 'Win 5 Ranked or Quick battles with the White Mage on your team.' },
    portrait: 'art/white-wizard-face-pixel.png',
    render: 'art/white-wizard-full-body-pixel.png',
    mainAether: 'wisdom',
    // Battlefield sprite cut from kito's White Wizard sheets (Dec 30), every frame facing right, toward the enemy team (the
    // base sheet was drawn mirrored, numbered right to left). He stands 100 px tall in a box tall enough for the guardian
    // angel leaving his hand on Guardian Spirit's last frame and Holy's rings, so `size` keeps him as tall as the others.
    // Effects on whoever he aims at are drawn at his own scale (their boxes are his frames' size times `size`).
    // `angel`: the guardian angel's strips (kito: "I've included it's own sprite and animations for it reviving and healing
    // as well"). While Guardian Spirit is on an ally, the angel lingers above their head, looping `idle`; it plays `heal`
    // as it heals them, `revive` when it saves them, and `fade` as it leaves.
    sprite: { base: 'art/sprites/white-wizard-', w: 299, h: 195, ax: 152, feet: 160, faces: 'right', size: 1.72,
      frames: { idle: 6, walk: 8, hurt: 6, ko: 8, victory: 6, cast: 6, orbs: 8, summon: 9, nova: 10, shield: 5,
        'holy-orb': 7, 'orb-burst': 5, 'holy-pillars': 8, 'holy-wave': 6, 'shield-arc': 5,
        'angel-summon': 8, 'angel-idle': 8, 'angel-heal': 8, 'angel-revive': 9, 'angel-fade': 5 },
      overlays: { 'holy-orb': { w: 71, h: 68 }, 'holy-wave': { w: 83, h: 87 },
        'orb-burst': { w: 206, h: 203, feet: 191 }, 'holy-pillars': { w: 186, h: 203, feet: 177 }, 'shield-arc': { w: 261, h: 244, feet: 237 },
        'angel-summon': { w: 217, h: 382, feet: 377 }, 'angel-idle': { w: 217, h: 382, feet: 377 }, 'angel-heal': { w: 217, h: 382, feet: 377 },
        'angel-revive': { w: 217, h: 382, feet: 377 }, 'angel-fade': { w: 217, h: 382, feet: 377 } },
      angel: { summon: 'angel-summon', idle: 'angel-idle', heal: 'angel-heal', revive: 'angel-revive', fade: 'angel-fade',
        scale: 0.72, lift: -0.1, back: 0.35 } },
    skills: [
      {
        id: 'white-wizard-focused-holy', name: 'Focused Holy', icon: 'art/white-wizard-focused-holy-px36.png',
        anim: 'orbs', projectile: 'holy-orb', overlay: 'orb-burst', overlayWait: 0,
        description: 'Heals one ally 15HP every turn for 3 turns or deals 15 affliction damage to one enemy every turn for 3 turns.',
        // kito's sheet: one ally or one enemy (target 'anyone'); each effect lands only on its side.
        cost: ['wisdom'], cooldown: 1, classes: ['Affliction', 'Channeled'], target: 'anyone',
        effects: [{ type: 'mend', amount: 15, turns: 3, side: 'ally' }, { type: 'afflict', amount: 15, turns: 3, side: 'enemy' }],
      },
      {
        id: 'white-wizard-guardian-spirit', name: 'Guardian Spirit', icon: 'art/white-wizard-guardian-spirit-px36.png',
        // The angel itself appears over the ally (its summon frames, then it lingers there: app.js syncAngel).
        anim: 'summon',
        description: 'For 3 turns, one ally is given a guardian angel that watches over them. Every turn, they heal 15HP and if they die their health will instead be set to 30HP, they are made Invulnerable for 1 turn, and this effect will end. This skill is invisible.',
        // kito's sheet: Tactical, Instant, and "This skill is invisible" (the Invisible tag).
        cost: ['intelligence', 'wisdom'], cooldown: 4, classes: ['Tactical', 'Instant', 'Invisible'], target: 'ally',
        effects: [{ type: 'guardian', amount: 15, turns: 3, revive: 30 }],
      },
      {
        id: 'white-wizard-holy', name: 'Holy', icon: 'art/white-wizard-holy-px36.png', anim: 'nova', overlay: 'holy-pillars', overlayWait: 480,
        description: 'Deals 20 damage to all enemies and heals your team 20HP.',
        cost: ['wisdom', 'random'], cooldown: 2, classes: ['Magical', 'Instant'], target: 'enemies',
        effects: [{ type: 'damage', amount: 20 }, { type: 'heal', amount: 20, on: 'allies' }],
      },
      {
        id: 'white-wizard-protera', name: 'Protera', icon: 'art/white-wizard-protera-px36.png',
        anim: 'shield', projectile: 'holy-wave', overlay: 'shield-arc', overlayWait: 0,
        description: 'The next 3 enemy damaging skills that deal damage to White Wizard or one selected ally will have their damage capped to 25. While affected, the target receives 5 extra HP from every healing effect. This cannot be used on an already affected ally.',
        cost: ['random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'ally', unlessAffected: true,
        effects: [{ type: 'cap', amount: 25, count: 3, healBonus: 5 }],
      },
    ],
  };

  // Red Wizard (kito, Dec 30): the Red Mage's class change. Kit from kito's kit sheet, word for word, with kito's change the
  // same day: "Make powerful fire stun helpful skills not harmful". kito: "his mission should unlock him after 5 wins with
  // red mage". His spells feed each other: Powerful Fire after Thunder Bolt hits the other enemies harder and stuns their
  // helpful skills, Thunder Bolt after Powerful Fire also paralyzes cooldowns, Reflect counters every enemy who uses a new
  // skill on him and makes Dualcast cheaper, and every hit he lands builds Arcane Resonance toward a blast.
  const redWizard = {
    id: 'red-wizard',
    group: 'job', // a job, like the six starters (kito's kit sheet: "Red Wizard")
    name: 'Red Wizard (FFI)',
    job: 'Job',
    description: 'A versatile spellcaster who combines offensive black magic with defensive white magic, alternating between spells to amplify their effects and overwhelm enemies with accumulated magical energy.',
    unlock: 'Mission: From Jack to Master',
    mission: { id: 'red-wizard', minLevel: 1, name: 'From Jack to Master', wins: 5, characters: ['red-mage'], modes: ['ranked', 'quick'],
      text: 'Win 5 Ranked or Quick battles with the Red Mage on your team.' },
    portrait: 'art/red-wizard-face-pixel.png',
    render: 'art/red-wizard-full-body-pixel.png',
    mainAether: 'strength',
    // Battlefield sprite cut from kito's Red Wizard sheet (Dec 30), at the sheet's own scale. Every frame faces right, toward
    // the enemy team: the sheet drew his idle, walk, cast, victory and death frames (and each spell's first, standing frame,
    // and his last hit frame) facing left, so those are mirrored. He stands 94 px tall in a box tall enough for Reflect's
    // mirror, so `size` keeps him as tall as the other mages. Powerful Fire's blue fireball flies to its target (the split
    // fireballs fly to the other enemies the following turn), Thunder Bolt's black and white lightning and Dualcast's blue
    // fire beam stretch to whoever they hit, Thunder Bolt shows their skeleton, Reflect's mirror sends a fireball back at
    // whoever it counters, and Arcane Resonance's soulflame burns on an enemy as stacks build and blasts at 3. `beamFrom`
    // starts his beams at his casting hand, not the middle of his tall box.
    sprite: { base: 'art/sprites/red-wizard-', w: 216, h: 148, ax: 76, feet: 141, faces: 'right', size: 1.22, beamFrom: { x: 0.2, y: 0.4 },
      frames: { idle: 4, walk: 5, hurt: 4, ko: 5, victory: 4, cast: 5, fire: 6, bolt: 5, dual: 6, mirror: 4, 'mirror-counter': 5,
        fireball: 3, 'fire-split': 3, 'bolt-hit': 4, 'reflect-fire': 2, soulflame: 6, 'soul-burst': 5 },
      overlays: { fireball: { w: 71, h: 62 }, 'fire-split': { w: 57, h: 40 }, 'reflect-fire': { w: 71, h: 34 },
        'bolt-hit': { w: 116, h: 98, feet: 95 }, soulflame: { w: 139, h: 131, feet: 127 }, 'soul-burst': { w: 227, h: 168, feet: 148 } } },
    passive: {
      id: 'red-wizard-arcane-resonance', name: 'Arcane Resonance', icon: 'art/red-wizard-arcane-resonance-px36.png',
      description: 'Whenever Red Wizard deals damage to an enemy, they permanently gain 1 stack of Arcane Resonance. When an enemy reaches 3 stacks, all 3 stacks are removed and they receive 15 affliction damage that cannot be ignored.',
      resonance: { stacks: 3, amount: 15 },
    },
    skills: [
      {
        id: 'red-wizard-powerful-fire', name: 'Powerful Fire', icon: 'art/red-wizard-powerful-fire-px36.png',
        anim: 'fire', projectile: 'fireball',
        description: 'Deals 15 affliction damage to one enemy. The following turn, deals 5 affliction damage to the other enemies. If \'Thunder\' was used last turn, this secondary damage is increased by 5 and stuns their helpful skills for 1 turn.',
        // The secondary damage lands as he ends his next turn (kito, Dec 29: effects act as their user ends a turn). 'Thunder'
        // is his Thunder Bolt, used on his last turn.
        cost: ['strength'], cooldown: 0, classes: ['Affliction', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 15 },
          { type: 'afflict', amount: 5, turns: 2, delay: true, on: 'otherEnemies', unlessUsedLastTurn: 'red-wizard-thunder-bolt', tickFx: true },
          { type: 'afflict', amount: 10, turns: 2, delay: true, on: 'otherEnemies', ifUsedLastTurn: 'red-wizard-thunder-bolt', hitStun: 1, hitStunOnly: 'helpful', tickFx: true }],
        // The following turn, a split fireball flies to each of the other enemies.
        tickFx: { projectile: 'fire-split' },
      },
      {
        id: 'red-wizard-thunder-bolt', name: 'Thunder Bolt', icon: 'art/red-wizard-thunder-bolt-px36.png',
        anim: 'bolt', beam: 'bolt-beam', overlay: 'bolt-hit', overlayWait: 0,
        description: 'Deals 20 piercing damage to one enemy and stuns their harmful skills for 1 turn. If \'Powerful Fire\' was used last turn, this skill also paralyzes the target\'s cooldowns for 1 turn.',
        cost: ['random'], cooldown: 1, classes: ['Magical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 20, piercing: true }, { type: 'stun', turns: 1, only: 'harmful' },
          { type: 'freeze', turns: 1, ifUsedLastTurn: 'red-wizard-powerful-fire' }],
      },
      {
        id: 'red-wizard-dualcast', name: 'Dualcast', icon: 'art/red-wizard-dualcast-px36.png', anim: 'dual', beam: 'dual-beam',
        description: 'For 3 turns, deals 10 piercing damage to one enemy, applying 2 additional stacks of \'Arcane Resonance\', and deals 5 affliction damage to all other enemies, applying 1 additional stack to each.',
        // kito's sheet: Affliction, Channeled (it ends if he is stunned, the enemy goes invulnerable or he uses a new skill).
        cost: ['strength', 'random', 'random'], cooldown: 3, classes: ['Affliction', 'Channeled'], target: 'enemy',
        effects: [{ type: 'channel', amount: 10, turns: 3, piercing: true, notAffliction: true, resonance: 2 },
          { type: 'channel', amount: 5, turns: 3, on: 'otherEnemies', resonance: 1 }],
      },
      {
        id: 'red-wizard-reflect', name: 'Reflect', icon: 'art/red-wizard-reflect-px36.png', anim: 'mirror',
        description: 'For 1 turn, all enemies that use a new skill on Red Wizard will be countered and dealt 15 affliction damage. This skill is invisible. For each enemy countered, \'Dualcast\' will cost 1 less random aether for 1 turn. If all 3 enemies are countered, \'Dualcast\' will be free to cast.',
        // kito's sheet: Affliction, Instant, and "This skill is invisible" (the Invisible tag). A counter stops the skill and
        // cancels it, then strikes back (kito, Dec 29).
        cost: ['wisdom'], cooldown: 2, classes: ['Affliction', 'Instant', 'Invisible'], target: 'self',
        effects: [{ type: 'counter', turns: 1, amount: 15, every: true, discount: 'red-wizard-dualcast' }],
        // When it counters, his mirror flares and sends a fireball back at them.
        counterAnim: 'mirror-counter', counterFx: { projectile: 'reflect-fire' },
      },
    ],
  };

  const astos = {
    id: 'astos',
    group: 'villain',
    name: 'Astos',
    job: 'Boss',
    description: 'The Dark Elf king twists time and cloaks his allies in fog. His lightning can leave a slowed enemy helpless against the Reaper.',
    unlock: 'Mission: The Dark Elf',
    mission: { id: 'astos', minLevel: 1, name: 'The Dark Elf', wins: 2, streak: 2, group: 'job', encounter: true,
      text: 'Win 2 battles in a row with at least one Job character on your team to enter the trial. Quick and Ranked wins count. Defeat Astos and his Piscodemons in the trial to unlock Astos.' },
    portrait: 'art/astos-face-pixel.png',
    render: 'art/astos-full-body-pixel.png',
    mainAether: 'intelligence',
    sprite: { base: 'art/sprites/astos-', w: 150, h: 132, ax: 62, feet: 125, faces: 'right',
      frames: { idle: 5, hurt: 3, walk: 5, victory: 4, ko: 4, cast: 3, charge: 5, bolt: 2, lightning: 4,
        slow: 3, hourglass: 4, fog: 3, 'fog-cloud': 4, reaper: 3, 'reaper-cut': 5 },
      overlays: { hourglass: { w: 48, h: 52, feet: 123 }, 'fog-cloud': { w: 150, h: 70, feet: 88 },
        'reaper-cut': { w: 215, h: 164, feet: 137 } } },
    skills: [
      {
        id: 'astos-bolt', name: 'Bolt', icon: 'art/astos-bolt-px36.png', windup: 'charge', anim: 'bolt', projectile: 'lightning',
        description: 'Deals 25 piercing damage to one enemy and paralyzes their cooldowns and stuns their helpful skills for 2 turns. An enemy affected by Slow is fully stunned instead.',
        cost: ['intelligence'], cooldown: 1, classes: ['Magical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 25, piercing: true }, { type: 'boltStun', turns: 2 }, { type: 'freeze', turns: 2 }],
      },
      {
        id: 'astos-slow', name: 'Slow', icon: 'art/astos-slow-px36.png', anim: 'slow', overlay: 'hourglass', overlayWait: 100,
        description: 'For 3 turns, one enemy’s cooldowns are increased by 2 turns. Their next harmful skill deals half damage, hits each target at most once, and any effects that would last longer than 1 turn last just 1 turn. Slow then ends. Cannot be used on an enemy already affected by Slow.',
        cost: ['random'], cooldown: 1, classes: ['Tactical', 'Instant'], target: 'enemy', unlessAffected: true,
        effects: [{ type: 'slow', turns: 3 }],
      },
      {
        id: 'astos-fog', name: 'Fog', icon: 'art/astos-fog-px36.png', anim: 'fog', overlay: 'fog-cloud', overlayWait: 120,
        description: 'For 3 turns, the team’s skills cannot miss. The first enemy Physical skill used on each ally during the first turn misses them. During the second turn, the first enemy Magical skill used on each ally misses them. Fog cannot be ignored.',
        cost: ['intelligence', 'wisdom'], cooldown: 4, classes: ['Tactical', 'Instant', 'True'], target: 'allies',
        effects: [{ type: 'fog', turns: 3, lingers: true }],
      },
      {
        id: 'astos-reaper', name: 'Reaper', icon: 'art/astos-reaper-px36.png', anim: 'reaper', overlay: 'reaper-cut', overlayWait: 160,
        description: 'Instantly defeats one enemy. Astos must be in Fog, and the enemy must still be fully stunned by the improved Bolt. Slow itself does not have to be active.',
        cost: ['random'], cooldown: 3, classes: ['Magical', 'Instant'], target: 'enemy',
        requires: { reaper: true },
        effects: [{ type: 'execute' }],
      },
    ],
  };

  // Warmech (kito, Dec 30): the FFI superboss. Kit from kito's kit sheet, word for word; War Lasers' classes from kito
  // ("War lasers classes should be affliction, action": Action is Ongoing). War Missiles and Nuclear Strike mark enemies
  // (Locked On over their head) and strike as Warmech ends the mark's last turn; War Booster Blowback sets the missiles off
  // early on whoever attacks him; his Regenerator heals him each turn and turns healing past 100 into defense.
  const warmech = {
    id: 'warmech',
    group: 'villain',
    name: 'Warmech (FFI)',
    job: 'Boss',
    description: 'The war machine that guards the Flying Fortress. It locks missiles onto its enemies, sweeps them with twin lasers, calls down a nuclear strike and blasts anyone who comes close with its boosters, repairing itself all the while.',
    unlock: 'Mission: The Flying Fortress',
    // kito, Dec 30: "4 in a row with Tiamat. And 10 Wins with Tiamat", "No job": the same goal as the other bosses' missions,
    // with Tiamat, the boss before him.
    mission: { id: 'warmech', minLevel: 16, name: 'The Flying Fortress', wins: 10, streak: 4, characters: ['tiamat'],
      text: 'Win 10 battles with Tiamat on your team, including 4 wins in a row. Quick and Ranked wins count. A battle without them on your team doesn\'t count or break the streak.' },
    portrait: 'art/warmech-face-pixel.png',
    render: 'art/warmech-full-body-pixel.png',
    mainAether: 'strength',
    // Battlefield sprite cut from kito's Warmech sheet (Dec 30), drawn 2x. Every frame faces right, toward the enemy team.
    // He stands about 140 px tall in a box tall enough for his missiles, charge rings and death smoke, so `size` draws
    // him bigger than the others, as the bosses are. `beamFrom` starts War Lasers' beams at his head, not his middle.
    // The effects: his missile and nuclear shell in flight, the lock-on reticle, the missile strike, the burn and the
    // mushroom cloud (from the sheet's effect rows; `scale` draws them bigger), and the twin laser beam that stretches to each enemy.
    sprite: { base: 'art/sprites/warmech-', assetVersion: 'warmech-remake-3', w: 400, h: 224, ax: 192, feet: 208, faces: 'right', size: 1.8, beamFrom: { x: 0.2, y: 0.42 },
      frames: { idle: 8, walk: 7, hurt: 6, ko: 12, victory: 6, cast: 8, repair: 9, missiles: 12, laser: 10, nuke: 10, boost: 11,
        missile: 4, shell: 4, lock: 9, strike: 11, burn: 9, mushroom: 12 },
      overlays: { missile: { w: 112, h: 52 }, shell: { w: 168, h: 80 }, lock: { w: 168, h: 224, feet: 208, scale: 1.2 },
        strike: { w: 240, h: 240, feet: 224, scale: 1.3 }, burn: { w: 240, h: 240, feet: 224, scale: 1.2 },
        mushroom: { w: 272, h: 240, feet: 228, scale: 1.6 } } },
    passive: {
      id: 'warmech-regenerator', name: 'Regenerator', icon: 'art/warmech-regenerator-px36.png', anim: 'repair',
      description: 'Warmech heals 10 health every turn, reduced to 5 while at 50 health or below. Any excess healing beyond 100 health is converted into destructible defense, up to a maximum of 30 destructible defense from this passive.',
      // Heals as he ends each of his turns (kito, Dec 29: effects act as their user ends a turn).
      regenerator: { amount: 10, low: 5, lowAt: 50, defenseMax: 30 },
    },
    skills: [
      {
        id: 'warmech-war-missiles', name: 'War Missiles', icon: 'art/warmech-war-missiles-px36.png', anim: 'missiles',
        description: 'Marks one enemy for 2 turns and a random enemy for 3 turns. When a mark expires, that enemy takes 15 damage that bypasses invulnerability. This damage is increased by 10 if the enemy is stunned by Nuclear Strike. Multiple marks may coexist. This skill cannot be reflected.',
        // kito's sheet: Physical, Instant, and "This skill cannot be reflected" (the Unreflectable tag). The random enemy can
        // be the one he picked: "Multiple marks may coexist".
        cost: ['random', 'random'], cooldown: 1, classes: ['Physical', 'Instant', 'Unreflectable'], target: 'enemy',
        effects: [{ type: 'timedHit', amount: 15, turns: 2, bypass: true, stunBonus: 10 },
          { type: 'timedHit', amount: 15, turns: 3, bypass: true, stunBonus: 10, on: 'randomEnemy' }],
        // A missile flies to each enemy it marks and locks on; when the mark expires a missile dives on them.
        markFx: { projectile: 'missile', overlay: 'lock' }, detonateFx: { overlay: 'strike' },
      },
      {
        id: 'warmech-war-lasers', name: 'War Lasers', icon: 'art/warmech-war-lasers-px36.png', anim: 'laser', beam: 'beam', overlay: 'burn', overlayWait: 0,
        description: 'Deals 15 affliction damage to all enemies for 2 turns. During this time, whenever an enemy uses a new harmful skill on Warmech, that enemy takes 10 affliction damage.',
        cost: ['strength', 'random'], cooldown: 4, classes: ['Affliction', 'Ongoing'], target: 'enemies',
        effects: [{ type: 'afflict', amount: 15, turns: 2 }, { type: 'thorns', amount: 10, turns: 2, on: 'self' }],
        thornsFx: { overlay: 'burn' },
      },
      {
        id: 'warmech-nuclear-strike', name: 'Nuclear Strike', icon: 'art/warmech-nuclear-strike-px36.png', anim: 'nuke',
        description: 'Marks one enemy for 2 turns. When the mark expires, if the enemy is targetable, they take 45 damage and have their physical and tactical skills stunned for 2 turns.',
        // kito's sheet: Magical, Action (Ongoing): the mark pauses while he is stunned or they are invulnerable, so it only
        // strikes an enemy he can target when it expires.
        cost: ['intelligence', 'random'], cooldown: 3, classes: ['Magical', 'Ongoing'], target: 'enemy',
        effects: [{ type: 'timedHit', amount: 45, turns: 2, stun: 2, against: ['Physical', 'Tactical'] }],
        markFx: { overlay: 'lock' }, detonateFx: { projectile: 'shell', overlay: 'mushroom', shake: true },
      },
      {
        id: 'warmech-war-booster-blowback', name: 'War Booster Blowback', icon: 'art/warmech-war-booster-blowback-px36.png', anim: 'cast',
        description: 'For 1 turn, the first enemy to use a new harmful skill on Warmech takes 40 affliction damage, and all War Missiles marks on that enemy immediately activate. This skill is invisible.',
        // kito's sheet: Affliction, Instant, and "This skill is invisible" (the Invisible tag).
        cost: ['strength', 'strength'], cooldown: 3, classes: ['Affliction', 'Instant', 'Invisible'], target: 'self',
        effects: [{ type: 'blowback', amount: 40, turns: 1, detonates: 'warmech-war-missiles' }],
        // When it goes off, his boosters fire and the attacker burns.
        blowbackFx: { anim: 'boost', overlay: 'burn' },
      },
    ],
  };

  const barrettWallace = {
    id: 'barrett-wallace', group: 'job', name: 'Barrett Wallace (FF7)', job: 'Hero', unlock: 'None',
    description: 'The leader of Avalanche builds his Limit as the fight heats up, then unleashes it through his gun-arm or a devastating summon.',
    portrait: 'art/barrett-wallace-face-pixel.png', render: 'art/barrett-wallace-full-body-pixel.png',
    mainAether: 'strength',
    sprite: { base: 'art/sprites/barrett-wallace-', w: 168, h: 172, ax: 74, feet: 164, faces: 'right', size: 1.24,
      dual: 'steelskin', beamFrom: { x: .37, y: .49 }, frames: { idle: 6, walk: 8, hurt: 4, ko: 6, victory: 6, cast: 8,
        gatling: 8, gatling2: 8, charge: 8, charge2: 8, beam: 8, beam2: 8, steelskin: 8, idle2: 4, release: 4, taunt: 8, laser: 8, bullet: 4 },
      overlays: { laser: { w: 168, h: 45 }, bullet: { w: 51, h: 23 } } },
    passive: {
      id: 'barrett-wallace-limiter', name: 'Barrett Limiter', icon: 'art/barrett-wallace-limiter-px36.png',
      description: 'Every time Barrett uses a new harmful skill or takes damage from an enemy, he gains 10 points towards his limiter (max 50). If he has max limiter and gains 30 more points without spending it, Limit Break activates and Tetra Disaster may be used. Catastrophe and Tetra Disaster do not charge the limiter.',
      limiter: { max: 50, charge: 10, overflow: 30 },
    },
    skills: [
      {
        id: 'barrett-wallace-gatling-gun', name: 'Gatling Gun', icon: 'art/barrett-wallace-gatling-gun-px36.png', anim: 'gatling', projectile: 'bullet',
        description: 'Deals 10 physical damage to a random enemy and 5 piercing damage to a random enemy. This strikes one additional time each consecutive use (stacks). Passing a turn resets the streak.',
        cost: ['random'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'randomEnemy', consecutivePairs: true,
        effects: [{ type: 'damage', amount: 10 }, { type: 'damage', amount: 5, piercing: true }],
      },
      {
        id: 'barrett-wallace-catastrophe', name: 'Catastrophe', icon: 'art/barrett-wallace-catastrophe-px36.png', anim: 'beam', windup: 'charge', beam: 'laser',
        description: 'Consumes all Barrett’s limiter to deal piercing damage to one enemy equal to the amount consumed.',
        cost: ['random', 'random', 'random'], cooldown: 0, classes: ['Physical', 'Instant'], target: 'enemy', spendLimit: true,
        effects: [{ type: 'limitDamage' }],
      },
      {
        id: 'barrett-wallace-tetra-disaster', name: 'Tetra Disaster (Summon)', icon: 'art/barrett-wallace-tetra-disaster-px36.png',
        description: 'Deals 35 piercing damage to the enemy team and fully stuns them for 1 turn. This skill may only be used if Limit Break is active. This bypasses invulnerability and cannot be countered or reflected. This consumes all Barrett’s limiter and ends Limit Break.',
        cost: ['vitality','strength','intelligence'], cooldown: 4,
        classes: ['Physical', 'Instant', 'Bypassing', 'Uncounterable', 'Unreflectable'], target: 'enemies',
        requires: { limitBreak: true }, spendLimit: true, cinematic: 'tetra-disaster',
        effects: [{ type: 'damage', amount: 35, piercing: true }, { type: 'stun', turns: 1 }],
      },
      {
        id: 'barrett-wallace-steelskin', name: 'Steelskin', icon: 'art/barrett-wallace-steelskin-px36.png', anim: 'steelskin',
        description: 'Barrett gains 20 points of permanent destructible defense and 50% unpierceable damage reduction for 3 turns. During this time, this skill becomes Lifesaver.',
        cost: ['random','random'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'self', swapWhile: 'steelskin',
        effects: [{ type: 'defense', amount: 20, permanent: true },
          { type: 'reduce', amount: 0, percent: 50, unpierceable: true, turns: 3 },
          { type: 'mode', mode: 'steelskin', label: 'Steelskin', turns: 3 }],
        swap: {
          id: 'barrett-wallace-lifesaver', name: 'Lifesaver', icon: 'art/barrett-wallace-lifesaver-px36.png', anim: 'taunt',
          description: 'Barrett taunts the enemy team for 1 turn, forcing them to only use new harmful skills on him.',
          cost: ['random'], cooldown: 0, classes: ['Tactical', 'Instant'], target: 'enemies',
          effects: [{ type: 'taunt', turns: 1 }],
        },
      },
    ],
  };

  // Warrior of Light (kito, Dec 31): skill 4 is invisible and spends one sword on the first attacker.
  // The character keeps its original ID so existing unlocks and saved teams still work.
  const warriorOfLight = {
    id: 'soldier-of-light', group: 'hero', name: 'Warrior of Light (FFI)', job: 'Hero',
    description: 'The first hero in the franchise. Warrior of Light protects his comrades using the power of light. When he gathers enough light, he can shine it upon his enemies.',
    unlock: 'Mission: The Light of the Six',
    mission: { id: 'soldier-of-light', minLevel: 16, name: 'The Light of the Six', wins: 4, each: true,
      characters: ['white-wizard', 'black-wizard', 'knight', 'master', 'ninja', 'red-wizard'], modes: ['ranked', 'quick'],
      text: 'Complete a separate streak of 4 Ranked or Quick wins with each of these characters on your team: White Wizard, Black Wizard, Knight, Master, Ninja, and Red Wizard. A battle can count for more than one of them.' },
    portrait: 'art/warrior-of-light-face-pixel.png',
    render: 'art/warrior-of-light-full-body-pixel.png',
    mainAether: 'wisdom',
    sprite: { base: 'art/sprites/warrior-of-light-', assetVersion: 'warrior-of-light-1', w: 144, h: 128, ax: 72, feet: 117, faces: 'right',
      frames: { idle: 4, walk: 4, float: 4, fly: 4, hurt: 3, ko: 4, victory: 3, cast: 5, attack: 5, summon: 5,
        wave: 4, shield: 5, barrier: 4, ultimate: 5, conjure: 5, throw: 5,
        'sword-fx': 4, 'wave-fx': 3, 'shield-fx': 3, 'barrier-fx': 4, 'ultimate-fx': 3, 'swords-fx': 3, 'swords-vertical-fx': 5 },
      overlays: Object.fromEntries(['sword-fx', 'wave-fx', 'shield-fx', 'barrier-fx', 'ultimate-fx', 'swords-fx', 'swords-vertical-fx']
        .map(name => [name, { w: 132, h: 104, ax: 66, feet: 91 }])),
    },
    passive: { id: 'soldier-of-light-swords', name: 'Swords of Light', icon: 'art/warrior-of-light-swords-px36.png',
      description: 'Whenever Warrior of Light finishes a skill, a Sword of Light forms around him, up to 3. His team gains 10 unpierceable damage reduction per sword. If he starts his turn with 3 swords, he throws them, dealing 10 piercing damage to the enemy team and bypassing invulnerability. He loses all 3 swords.',
      swordsOfLight: { max: 3, reduction: 10, damage: 10 },
    },
    skills: [
      {
        id: 'soldier-of-light-wave', name: 'Wave of Light', icon: 'art/warrior-of-light-wave-px36.png',
        anim: 'wave', projectile: 'wave-fx', lightWave: true, refresh: true,
        description: 'Deals 20 piercing damage to one enemy. On the following turn, it costs 1 random Aether and still deals 20 piercing damage. It also makes the enemy ignore all helpful effects for 1 turn. Then the cost and effect return to normal whether the improved skill was used or skipped. The helpful-effect block does not stack.',
        cost: ['strength'], cooldown: 0, classes: ['Magical', 'Instant'], target: 'enemy',
        effects: [{ type: 'damage', amount: 20, piercing: true }, { type: 'ignore', what: 'helpful', turns: 1, lightWaveOnly: true }],
      },
      {
        id: 'soldier-of-light-shield', name: 'Shield of Light', icon: 'art/warrior-of-light-shield-px36.png',
        anim: 'shield', overlay: 'shield-fx', counterAnim: 'shield',
        description: 'Raises a shield for himself or one ally for 1 turn, countering the first harmful skill used on them. On a successful counter, if Warrior of Light has a Sword of Light, he spends 1 sword to deal 10 piercing damage to the attacker. His next Barrier of Light then costs 2 random Aether instead of 2 Wisdom.',
        cost: ['wisdom'], cooldown: 1, classes: ['Tactical', 'Instant'], target: 'ally',
        effects: [{ type: 'counter', turns: 1, lightSwordDamage: 10 }],
      },
      {
        id: 'soldier-of-light-barrier', name: 'Barrier of Light', icon: 'art/warrior-of-light-barrier-px36.png',
        anim: 'barrier', overlay: 'barrier-fx', lightBarrier: true,
        description: 'His team becomes invulnerable and ignores affliction damage for 1 turn. Each ally also gains 20 destructible defense that lasts until destroyed.',
        cost: ['wisdom', 'wisdom'], cooldown: 4, classes: ['Tactical', 'Instant'], target: 'allies',
        effects: [{ type: 'invulnerable', turns: 1 }, { type: 'defense', amount: 20, permanent: true }, { type: 'ignore', what: 'affliction', turns: 1 }],
      },
      {
        id: 'soldier-of-light-ultimate', name: 'Ultimate Defense', icon: 'art/warrior-of-light-ultimate-px36.png',
        anim: 'ultimate', overlay: 'ultimate-fx',
        description: 'Warrior of Light or one ally ignores all harmful effects for 1 turn. This skill is invisible to the enemy. If the first enemy to use a new harmful skill on the protected fighter does so while Warrior of Light has a Sword of Light, he spends 1 sword to deal 20 piercing damage to that enemy.',
        cost: ['random'], cooldown: 4, classes: ['Invisible'], target: 'ally',
        effects: [{ type: 'ignore', what: 'harmful', turns: 1 }, { type: 'lightGuard', turns: 1, lightSwordDamage: 20 }],
      },
    ],
  };

  const roster = [
    warrior,
    monk,
    thief,
    redMage,
    whiteMage,
    blackMage,
    ninja, // a job, after the six starters: the Thief unlocks her (kito, Dec 29)
    master, // a job: the Black Belt unlocks him (kito, Dec 29)
    knight, // a job: the Warrior unlocks him (kito, Dec 29)
    blackWizard, // a job: the Black Mage unlocks him (kito, Dec 29)
    whiteWizard, // a job: the White Mage unlocks him (kito, Dec 30)
    redWizard, // a job: the Red Mage unlocks him (kito, Dec 30)
    barrettWallace, // after the last Job (kito)
    warriorOfLight,
    astos,
    vampireLord,
    lich,
    marilith, // before Tiamat (kito, Dec 28)
    kraken, // between Marilith and Tiamat: Marilith unlocks him and he unlocks Tiamat (kito, Dec 28)
    tiamat,
    warmech, // the last boss for now (kito, Dec 30)
  ];

  const aether = {
    strength: { name: 'Strength', colour: '#e3343c' },
    intelligence: { name: 'Intelligence', colour: '#2f7ff0' },
    vitality: { name: 'Agility', colour: '#2fbf5b' },
    wisdom: { name: 'Wisdom', colour: '#f4f4f8' },
    random: { name: 'Random', colour: '#15151c' },
  };

  const affinities = {
    fire: { name: 'Fire', colour: '#ff7a3d' },
    frost: { name: 'Frost', colour: '#8fdcff' },
    lightning: { name: 'Lightning', colour: '#ffe14a' },
  };

  // Every class a skill can have, in kito's three tiers, with the short text pages show for it.
  const classes = {
    damage: {
      Physical: 'A physical attack, like a blade or a fist. Effects that only stop Physical skills work on it.',
      Magical: 'A spell. Effects that only stop Magical skills work on it.',
      Mental: 'An attack on the mind. Effects that only stop Mental skills work on it.',
      Affliction: 'Its damage is affliction damage: it goes straight through damage reduction and destructible defense.',
      Tactical: 'Deals no damage: healing, defense, stuns and other effects.',
    },
    action: {
      Instant: 'Its effects keep going until they end, even if the user is stunned or the target becomes invulnerable.',
      Ongoing: 'Its effects pause while the user is stunned or the target is invulnerable, then carry on. They end if the user dies.',
      Control: 'Like Ongoing, but its effects end for good if the user is stunned or the target becomes invulnerable.',
      Channeled: 'Like Control, and its effects also end if the user uses a new skill.',
    },
    tags: {
      Soulbound: 'Its effects end when the user dies.',
      Bypassing: 'Ignores invulnerability: it can target invulnerable enemies and keeps working on them.',
      Uncounterable: 'Counter effects can\'t stop it.',
      Unreflectable: 'Reflect effects can\'t send it back.',
      True: 'Unignorable: effects that make a character ignore skills don\'t work on it.',
      Invisible: 'The enemy team can\'t see its effects on anyone.',
    },
  };

  return { roster, aether, affinities, classes };
}));
