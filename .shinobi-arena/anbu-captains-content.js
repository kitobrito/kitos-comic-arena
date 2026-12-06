'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const ibiki = roster.findIndex(fighter => fighter.id === '/chars/morino-ibiki-(s)');
  let position = ibiki < 0 ? roster.length : ibiki + 1;
  function captain(slug, name, bio, mission, allies, buildSkills) {
    const id = '/chars/' + slug;
    const picture = (file, kind) => ({
      asset: art.push('art/' + slug + '/' + file + '.jpg') - 1, kind, alt: '', title: '',
    });
    const skill = (name, description, cooldown, file, classes, ...costs) => ({
      name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: '',
      images: [picture(file, 'skill'), ...costs.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))],
    });
    roster.splice(position++, 0, {
      id, name, bio, unlock: 'Mission: ' + mission, images: [picture('portrait', 'pageborda')], skills: buildSkills(skill),
    });
    globalThis.shinobiMissions.push({
      id: '/mission/recruit-' + slug,
      name: mission,
      category: 'Tales Missions',
      requirements: ['Rank: At least ANBU'],
      rankGated: true,
      objectives: ['Win 8 battles with ' + allies + '.'],
      rewards: [name],
      unlocks: [id],
      image: picture('mission', 'mission'),
    });
  }

  const sealDescription = 'Performs one ANBU hand seal toward activating your team’s Wind Guillotine, Dropping Lid, and Fried Pottery.';
  const markDuration = ' The mark ends if its caster dies before it activates.';
  captain('bird-mask-anbu-captain', 'Bird Mask ANBU Captain',
    'A masked ANBU captain who uses Wind Style and coordinates techniques through hand seals.',
    'Recruit the Bird Mask Captain', 'Hatake Kakashi or Uzuki Yugao', skill => [
      skill('Wind Shear', 'Deals 20 piercing damage to one enemy. For 1 turn, that enemy deals 5 less non-affliction damage and their harmful skills lose their non-damage effects.',
        0, 'wind-shear', 'Chakra, Instant, Ranged.', 'genjutsu'),
      skill('Wind Guillotine', 'Marks one enemy. After your team uses 2 ANBU hand seals, the mark activates, dealing 50 piercing damage and permanently lowering the enemy’s non-affliction damage by 10. The damage reduction stacks. This skill cannot be used again while the mark is active.' + markDuration,
        2, 'wind-guillotine', 'Chakra, Instant, Ranged.', 'genjutsu', 'genjutsu'),
      skill('ANBU Tiger Seal', sealDescription,
        0, 'anbu-tiger-seal', 'Chakra, Instant.'),
      skill('ANBU Arm Block', 'Bird Mask ANBU Captain becomes invulnerable for 1 turn.',
        4, 'anbu-arm-block', 'Physical, Instant.', 'random'),
    ]);
  captain('boar-masked-anbu-captain', 'Boar Masked ANBU Captain',
    'A masked ANBU captain who uses Earth Style and space-time techniques.',
    'Recruit the Boar Masked Captain', 'Yamato (S) or Sai (S)', skill => [
      skill('Sticky Earth Drop', 'For 2 turns, deals 15 damage each turn to one enemy and delays their harmful skills by 2 turns. Cannot target an enemy already affected by Sticky Earth Drop.',
        1, 'sticky-earth-drop', 'Physical, Control, Ranged.', 'bloodline', 'random'),
      skill('Dropping Lid', 'Marks one enemy. After your team uses 2 ANBU hand seals, the mark activates, stunning the enemy for 2 turns, dealing 40 damage, and canceling their delayed skills. Cannot be used again while the mark is active.' + markDuration,
        0, 'dropping-lid', 'Physical, Ranged, Instant.', 'taijutsu', 'taijutsu'),
      skill('ANBU Summoning Seal', sealDescription, 0, 'anbu-summoning-seal', 'Chakra, Instant.'),
      skill('Space Time Portal', 'Boar Masked ANBU Captain becomes invulnerable for 1 turn. On his next turn, Sticky Earth Drop costs 1 less random chakra and ignores invulnerability.',
        4, 'space-time-portal', 'Chakra, Instant.', 'random'),
    ]);
  captain('zo', 'Zo', 'An ANBU captain who uses Earth Style to bind enemies and set up his team’s attacks.',
    'Recruit Zo', 'Shimura Danzo (S) or Shinobi Alliance Sai (S)', skill => [
    skill('Sixteen Pillar Bind', 'Deals 5 piercing damage to one enemy each turn, plus 5 more if they are stunned. This effect stacks and ends when Zo dies.',
      1, 'sixteen-pillar-bind', 'Chakra, Instant, Ranged.', 'ninjutsu'),
    skill('Brick Oven', 'Gives one enemy 35 permanent Barrier, which absorbs their outgoing non-affliction damage. This Barrier stacks. Fried Pottery needs one less ANBU hand seal while the target has this Barrier.',
      2, 'brick-oven', 'Physical, Instant, Ranged.', 'random', 'random'),
    skill('Fried Pottery', 'Marks one enemy. After your team uses 2 ANBU hand seals, the mark activates, dealing 20 affliction damage and then 15 affliction damage each turn for the rest of the match. This effect cannot stack. Cannot be used again while the mark is active.' + markDuration,
      0, 'fried-pottery', 'Affliction, Instant, Ranged.', 'ninjutsu', 'ninjutsu'),
    skill('ANBU Hand Seal', sealDescription, 0, 'anbu-hand-seal', 'Chakra, Instant.'),
  ]);
})();
