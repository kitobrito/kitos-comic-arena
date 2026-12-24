'use strict';

/* Final Fantasy Arena roster.
 *
 * The six starters are blank on purpose: each one has a working basic attack and a guard so battles
 * can be played, plus two empty skill slots waiting for their real kits. To build a character out,
 * replace their skills here. Each skill takes:
 *   name, description, icon (picture in art/), cost (aether: strength, intelligence, vitality, wisdom,
 *   random), cooldown (own turns), classes, target ('enemy', 'enemies', 'ally', 'allies', 'self'),
 *   and effects, applied to every target in order:
 *     { type: 'damage', amount, piercing }     damage (piercing ignores damage reduction)
 *     { type: 'afflict', amount, turns }       damage every turn, ignores defense and reduction
 *     { type: 'heal', amount }                 restores health
 *     { type: 'defense', amount, turns }       destructible defense
 *     { type: 'reduce', amount, turns }        damage reduction
 *     { type: 'invulnerable', turns }          harmful skills can't target them
 *     { type: 'stun', turns }                  can't use skills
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

  const melee = ['Physical', 'Melee', 'Instant'];
  const magic = ['Energy', 'Ranged', 'Instant'];
  const roster = [
    blank('warrior', 'Warrior', 'strength', melee, 'A sword-and-shield fighter. Blank for now, ready for a full kit.'),
    blank('black-belt', 'Black Belt', 'vitality', melee, 'A bare-handed martial artist. Blank for now, ready for a full kit.'),
    blank('thief', 'Thief', 'vitality', melee, 'A quick blade who strikes first. Blank for now, ready for a full kit.'),
    blank('red-mage', 'Red Mage', 'intelligence', magic, 'Part sword, part spell. Blank for now, ready for a full kit.'),
    blank('white-mage', 'White Mage', 'wisdom', magic, 'A healer of the white arts. Blank for now, ready for a full kit.'),
    blank('black-mage', 'Black Mage', 'intelligence', magic, 'A caster of the black arts. Blank for now, ready for a full kit.'),
  ];

  const aether = {
    strength: { name: 'Strength', colour: '#e3343c' },
    intelligence: { name: 'Intelligence', colour: '#2f7ff0' },
    vitality: { name: 'Vitality', colour: '#2fbf5b' },
    wisdom: { name: 'Wisdom', colour: '#f4f4f8' },
    random: { name: 'Random', colour: '#15151c' },
  };

  return { roster, aether };
}));
