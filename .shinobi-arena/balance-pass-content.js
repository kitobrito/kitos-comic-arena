'use strict';

// December 11 balance pass: new skill text, costs and cooldowns for 11 characters (the battle changes are in
// combat-kits.js), Young Tenten's Weapon Scroll, and the missions that unlock each changed character again.
// Loaded after the other content files and before character-edits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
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
  const weapons = 'Shuriken (30%: 4 damage), Kunai (25%: 5), Sword (15%: 6, with a 35% chance to deal 16 instead), ' +
    'Hooked Sword (15%: 6, then 4 affliction damage for 2 turns), Scythe (10%: 13 piercing) or Mace (5%: 18 and a ' +
    '1-turn physical and chakra stun)';
  const tentenArt = file => ({ asset: art.push('art/tenten/' + file) - 1, kind: 'pageborda', alt: '', title: '' });
  if (tenten) {
    tenten.images.find(ref => ref.kind === 'pageborda').asset = art.push('art/tenten/portrait.jpg') - 1;
    tenten.skills[0] = skill({ images: [tentenArt('endless-arsenal.jpg')] }, 'Weapon Scroll: Endless Arsenal',
      `For 3 turns, Tenten throws 1 random weapon at each enemy every turn: ${weapons}. Each enemy hit gains 1 ` +
      '\'Twin Rising Dragons Trap\' stack per turn. While active, this becomes \'Weapon Scroll: Single Volley\'. Cannot be ' +
      'countered.',
      'None', 'Physical, Action, Ranged.', 'taijutsu');
    tenten.skills[4] = skill({ images: [tentenArt('single-volley.jpg')] }, 'Weapon Scroll: Single Volley',
      'Tenten throws 1 random weapon at each enemy, the same way as \'Weapon Scroll: Endless Arsenal\'. Each enemy hit ' +
      'gains 1 \'Twin Rising Dragons Trap\' stack, at most 1 per turn across all of Tenten\'s skills. This skill cannot ' +
      'be countered.',
      '1', 'Physical, Instant, Ranged.', 'random');
    edit('/chars/tenten', 'Twin Rising Dragons Trap', { description: 'Tenten uses multiple projectiles on all ' +
      'enemies, dealing 15 piercing damage to them and an additional 5 damage for every stack of \'Weapon Scroll: ' +
      'Endless Arsenal\' on them, removing all stacks afterwards. This skill cannot be countered.' });
    edit('/chars/tenten', 'Twin Rising Dragons Full Release', { classes: 'Physical, Action, Ranged.',
      cost: ['random', 'random'], cooldown: '4',
      description: '\'Weapon Scroll: Endless Arsenal\' and \'Weapon Scroll: Single Volley\' permanently throw 1 more ' +
      'different weapon at each enemy. This stacks. Tenten becomes invulnerable to non-mental skills for 1 turn. For 2 ' +
      'turns, she throws 1 random weapon at 3 random enemies each turn, and \'Twin Rising Dragons Trap\' also stuns all ' +
      'physical and chakra skills for 1 turn.' });
    // New pictures for Twin Rising Dragons Trap and Full Release; their chakra icons stay as they are.
    for (const [name, file] of [['Twin Rising Dragons Trap', 'trap.png'], ['Twin Rising Dragons Full Release', 'full-release.png']]) {
      const changed = tenten.skills.find(entry => entry.name === name);
      if (changed) changed.images = [tentenArt(file), ...changed.images.filter(ref => ref.kind === 'page-energy')];
    }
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
    const reconstructionArt = { images: [{ asset: art.push('art/alliance-ohnoki/reconstruction.jpg') - 1,
      kind: 'skill', alt: '', title: '' }] };
    ohnoki.skills[5] = skill(reconstructionArt, 'Dust Release: Reconstruction',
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

  // Every other changed character is unlocked again through their mission, from the start (missions.js lists
  // them as mission-only). Tenten stays a starter with no requirements, so everyone keeps her.
  const restarted = ['/mission/red-hot-habanero', '/mission/the-young-rinnegan-bearer',
    '/mission/the-blue-beast-of-the-leaf', '/mission/the-speed-of-lightning', '/mission/hashirama\'s-granddaughter',
    '/mission/the-twin-dragons', '/mission/the-forest-reborn', '/mission/the-will-of-stone',
    '/mission/yugito,-the-path-of-pain', '/mission/the-new-puppet-master'];
  for (const mission of globalThis.shinobiMissions) {
    if (restarted.includes(mission.id)) mission.progressKey = mission.id + '-rework-dec11';
  }
})();
