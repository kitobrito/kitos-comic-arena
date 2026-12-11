'use strict';

// December 11 balance pass: new skill text, costs and cooldowns for 11 characters (the battle changes are in
// combat-kits.js), Young Tenten's Weapon Scroll, and the missions that unlock each changed character again.
// Loaded after the other content files and before character-edits.js.
(() => {
  const { roster } = globalThis.shinobiRoster;
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const fighter = id => roster.find(entry => entry.id === id);
  const energy = type => ({ asset: chakra[type], kind: 'page-energy', alt: type, title: type });
  const picture = skill => skill.images.filter(ref => ref.kind !== 'page-energy');
  // Changes one skill. `cost` (chakra types) replaces its chakra cost; everything else replaces that field.
  function edit(id, name, { cost, ...fields }) {
    const skill = fighter(id)?.skills.find(entry => entry.name === name);
    if (!skill) return;
    Object.assign(skill, fields);
    if (cost) skill.images = [...picture(skill), ...cost.map(energy)];
  }
  // A new skill using an existing skill's picture.
  function skill(art, name, description, cooldown, classes, ...cost) {
    return { name, description, cooldown, classes, chakra: '', images: [...picture(art), ...cost.map(energy)] };
  }

  // Young Tenten: Weapon Scroll: Endless Arsenal replaces Twin Rising Dragons; Single Volley is catalog skill 4.
  const tenten = fighter('/chars/tenten');
  const weapons = 'Each weapon is drawn from her scroll: Shuriken (30%) deals 4 damage. Kunai (25%) deals 5 damage. ' +
    'Sword (15%) deals 6 damage with a 35% chance to deal 10 more. Hooked Sword (15%) deals 6 damage and makes the ' +
    'target bleed for 2 affliction damage each turn for 5 turns. Scythe (10%) deals 13 piercing damage. Mace (5%) ' +
    'deals 18 damage and stuns the target’s physical and chakra skills for 1 turn.';
  if (tenten) {
    const twinDragons = tenten.skills[0];
    tenten.skills[0] = skill(twinDragons, 'Weapon Scroll: Endless Arsenal',
      `Tenten unseals her weapon scroll and throws 4 weapons at random enemies each turn for 2 turns. ${weapons} ` +
      'Every turn this skill damages an enemy adds a stack for \'Twin Rising Dragons Trap\'. While active, this skill ' +
      'is replaced by \'Weapon Scroll: Single Volley\'. This skill cannot be countered.',
      'None', 'Physical, Action, Ranged.', 'taijutsu', 'random');
    tenten.skills[4] = skill(twinDragons, 'Weapon Scroll: Single Volley',
      'Tenten throws one more volley of 4 weapons at random enemies, drawn the same way as \'Weapon Scroll: Endless ' +
      'Arsenal\'. Every enemy it damages gains a stack for \'Twin Rising Dragons Trap\'. This skill cannot be countered.',
      'None', 'Physical, Instant, Ranged.', 'taijutsu');
    edit('/chars/tenten', 'Twin Rising Dragons Trap', { description: 'Tenten uses multiple projectiles on all ' +
      'enemies, dealing 15 piercing damage to them and an additional 5 damage for every stack of \'Weapon Scroll: ' +
      'Endless Arsenal\' on them, removing all stacks afterwards. This skill cannot be countered.' });
    edit('/chars/tenten', 'Twin Rising Dragons Full Release', { description: 'Tenten becomes invulnerable to ' +
      'non-mental skills for 1 turn and improves her skills for the next 3 times they are used. \'Weapon Scroll: ' +
      'Endless Arsenal\' will last 3 turns instead of 2, and \'Twin Rising Dragons Trap\' will also stun all physical ' +
      'and chakra skills for 1 turn. This skill does not stack.' });
  }

  edit('/chars/young-kushina', 'Dropping Kick', { cooldown: '2', cost: ['taijutsu', 'random'],
    description: 'Kushina drops down with a powerful kick, dealing 10 damage to one enemy and stunning their ' +
      'non-mental skills for 1 turn. The following turn, \'Fierce Punch\' will deal 10 additional damage.' });

  edit('/chars/young-nagato-(s)', 'Wind Style: Air Bullets', { cooldown: '1',
    description: 'Nagato shoots multiple bullets of air at one enemy, dealing 25 damage and stunning their skills ' +
      'for 1 turn. During \'Rinnegan Dominion\', this skill will deal 15 additional damage.' });

  edit('/chars/shinobi-war-might-guy-(s)', 'Superhuman Leaf Hurricane', { cooldown: '1',
    description: 'Deals 40 damage to one enemy and opens the 6th Gate for 2 turns. While active, Guy cannot be ' +
      'healed and this skill becomes Morning Peacock. This skill cannot be countered.' });
  edit('/chars/shinobi-war-might-guy-(s)', 'Daytime Tiger', { cooldown: '3' });

  edit('/chars/shinobi-alliance-a-(s)', 'Version 2 Lightning Cloak', {
    description: 'Unlocks A’s other skills and becomes Lightning Straight. Consecutive harmful skills add 10% dodge ' +
      'chance, up to 40%, and refresh the chance to dodge one enemy skill for 1 turn. If A is stunned, the dodge ' +
      'chance resets.' });

  edit('/chars/shinobi-alliance-tsunade-(s)', 'Tsunade: Strength of a Hundred Seal', {
    description: 'Tsunade taps into her seal. If Tsunade has 75 health or less, she will instantly heal 15 health. ' +
      'The next time Tsunade uses a skill, it will be empowered. If this skill is used while empowered, it will heal ' +
      'Tsunade 30 health and grant her 1 random chakra, and this skill’s cooldown still applies.' });

  edit('/chars/twin-dragons-might-guy', 'Dragon’s Wings', { cooldown: '4',
    description: 'Guy reflects all enemy physical and chakra skills used on him for 1 turn and increases the damage ' +
      'of Twin Dragons Nunchaku by 5 for 2 turns. This skill’s cooldown cannot be lowered.' });

  edit('/chars/et-mokuton-madara-(s)', 'Great Forest Fire', {
    description: 'Deals 5 damage to all enemies. This damage cannot be increased. If Deep Forest Emergence is ' +
      'active, the damage repeats every turn for the rest of the match. This effect stacks up to 3 times.' });

  const ohnoki = fighter('/chars/shinobi-alliance-ohnoki-(s)');
  edit('/chars/shinobi-alliance-ohnoki-(s)', 'Dust Release: Massive Cube', {
    description: 'Destroys all enemy destructible defense and deals 25 piercing damage to each enemy that cannot be ' +
      'reduced, or 30 while the golem lives. On Ohnoki’s next turn, Skyscraper costs 1 random chakra instead of 1 ' +
      'genjutsu.' });
  const skyscraper = ohnoki?.skills.find(entry => entry.name === 'Dust Release: Skyscraper');
  if (skyscraper) {
    ohnoki.skills[5] = skill(skyscraper, 'Dust Release: Reconstruction',
      'After Dust Release: Skyscraper is used, it becomes this skill for Ohnoki’s next 2 turns. Ohnoki heals 20 ' +
      'health, rebuilds the Stone Golem with 25 destructible defense and removes harmful effects from himself.',
      '4', 'Chakra, Instant.', 'random');
  }

  edit('/chars/edo-tensei-yugito-(s)', 'Fiery Mouse Hairball', { cost: ['ninjutsu'], classes: 'Chakra, Instant, Ranged.' });
  edit('/chars/edo-tensei-yugito-(s)', 'Nibi: Rage Punch', { cost: ['bloodline'],
    description: 'Yugito destroys all destructible defense of one enemy, deals 15 piercing damage to them and kills ' +
      'them if their health drops to 15 or less.' });
  edit('/chars/edo-tensei-yugito-(s)', 'Passive: Nibi Awakening', {
    description: 'Every time Yugito uses a new harmful skill, she gains 10 additional damage, stacking up to 30. ' +
      'Using \'Yugito: Rinnegan Awareness\' keeps her stacks for that turn. If Yugito passes 2 turns without using a ' +
      'new harmful skill, her skills will cost 1 random chakra for 1 turn.' });

  edit('/chars/shinobi-alliance-kankuro-(s)', 'Kankuro: Puppet Mastery', {
    description: 'Kankuro prepares his puppets, gaining 25 unpierceable damage reduction. If Kankuro is targeted by ' +
      'a new harmful non-affliction damaging skill, he loses 5 points of damage reduction from this skill. At the ' +
      'start of each of his turns, he regains 5 points, up to 25. If used while active, it will be re-applied.' });
  edit('/chars/shinobi-alliance-kankuro-(s)', 'Puppet Manipulation: Sasori', { cooldown: '1',
    description: 'Kankuro targets all enemies, dealing 5 damage plus damage equal to the damage reduction ' +
      '\'Kankuro: Puppet Mastery\' currently has. If \'Kankuro: Puppet Mastery\' has 15 points of damage reduction or ' +
      'less, this skill will cost 1 less random chakra.' });

  // Every changed character is unlocked again through their mission, from the start (missions.js lists them as
  // mission-only). Young Tenten was a starter, so she gets a mission of her own.
  if (tenten) {
    const name = 'The Weapon Scroll';
    tenten.unlock = 'Mission: ' + name;
    globalThis.shinobiMissions.push({
      id: '/mission/the-weapon-scroll',
      name,
      category: 'Tales Missions',
      requirements: ['Rank: At least Genin'],
      objectives: ['Win 10 battles with Rock Lee or Hyuuga Neji.'],
      rewards: ['Tenten'],
      unlocks: ['/chars/tenten'],
      image: { ...tenten.images.find(ref => ref.kind === 'pageborda'), kind: 'mission' },
    });
  }
  const restarted = ['/mission/red-hot-habanero', '/mission/the-young-rinnegan-bearer',
    '/mission/the-blue-beast-of-the-leaf', '/mission/the-speed-of-lightning', '/mission/hashirama\'s-granddaughter',
    '/mission/the-twin-dragons', '/mission/the-forest-reborn', '/mission/the-will-of-stone',
    '/mission/yugito,-the-path-of-pain', '/mission/the-new-puppet-master'];
  for (const mission of globalThis.shinobiMissions) {
    if (restarted.includes(mission.id)) mission.progressKey = mission.id + '-rework-dec11';
  }
})();
