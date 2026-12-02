'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/et-mokuton-madara-(s)';
  const mission = 'The Forest Reborn';
  const chakra = { bloodline: 24, genjutsu: 40, random: 3 };
  function picture(file, kind) {
    const asset = art.push('art/madara/' + file) - 1;
    return { asset, kind, alt: '', title: '' };
  }
  function skill(name, description, cooldown, classes, file, ...cost) {
    return {
      name, description, cooldown: String(cooldown), classes, chakra: '',
      images: [picture(file, 'skill'), ...cost.map(type => ({
        asset: chakra[type], kind: 'page-energy', alt: type, title: type,
      }))],
    };
  }
  roster.push({
    id,
    name: 'ET Mokuton Madara (S)',
    bio: 'Reanimated by Kabuto, Madara harnesses Hashirama’s stolen power, twisting nature itself to shield allies, crush enemies, and sustain himself through overwhelming battles.',
    images: [picture('portrait.png?v=mokuton-2', 'pageborda')],
    unlock: 'Mission: ' + mission,
    skills: [
      skill('Deep Forest Emergence', 'For 3 turns, Madara’s team gains 5 permanent destructible defense and all enemies take 5 damage each turn. Replaced by Sleeping Forest Pollen while active.',
        3, 'Physical, Action, Ranged, Unique.', 'deep-forest.jpg', 'bloodline', 'random'),
      skill('Great Forest Fire', 'Deals 5 damage to all enemies. This damage cannot be increased. If Deep Forest Emergence is active, the damage repeats every turn for the rest of the match. This effect stacks.',
        1, 'Chakra, Instant, Ranged.', 'great-forest-fire.png', 'random'),
      skill('Wood Entanglement', 'Deals 15 piercing damage to one enemy and stuns their harmful skills for 1 turn. Hits all enemies during Deep Forest Emergence. Replaced by Madara’s Wood Dragon on the following turn.',
        1, 'Physical, Instant, Ranged, Unique.', 'wood-entanglement.jpg', 'bloodline'),
      skill('Madara Wood Clones', 'For 4 turns, Madara’s team gains 15% unpierceable damage reduction and ignores chakra drain and removal.',
        4, 'Chakra, Instant, Unique.', 'wood-clones.jpg', 'bloodline', 'genjutsu'),
      skill('Sleeping Forest Pollen', 'Deals 15 affliction damage to one enemy each turn for 3 turns. Whenever they use a new physical, chakra, or mental skill, that class is stunned on their next turn. Cannot target an enemy already affected.',
        0, 'Physical, Instant, Ranged, Affliction, Unique.', 'forest-pollen.jpg', 'genjutsu', 'random'),
      skill('Madara’s Wood Dragon', 'Deals 35 damage to one enemy, steals 1 non-bloodline chakra, and grants Madara 15 permanent destructible defense. During Deep Forest Emergence, costs 1 Bloodline and 1 random chakra.',
        0, 'Physical, Instant, Ranged, Unique.', 'wood-dragon.jpg', 'bloodline', 'bloodline'),
      skill('Passive: Senju Implantation', 'Each time Madara uses a skill, he heals 5 health, or 10 health if he is below 50 health.',
        0, 'Chakra, Instant, Unique, Passive.', 'senju-implantation.jpg'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-forest-reborn',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 1 battle with Uchiha Madara or Senju Hashirama.'],
    rewards: ['ET Mokuton Madara (S)'],
    unlocks: [id],
  });

  const susanooId = '/chars/edo-tensei-susanoo-madara-(s)';
  const susanooMission = 'The Mountain-Cutting Susanoo';
  const susanooArt = (file, kind) => ({ asset: art.push('art/susanoo-madara/' + file) - 1, kind, alt: '', title: '' });
  const melee = 'Chakra, Instant, Melee.';
  function susanooSkill(name, description, cooldown, file, classes, ...cost) {
    return { name, description, cooldown: String(cooldown), classes, chakra: '',
      images: [susanooArt(file, 'skill'), ...cost.map(type => ({
        asset: type === 'random' ? 3 : 5, kind: 'page-energy', alt: type, title: type,
      }))] };
  }
  roster.push({
    id: susanooId,
    name: 'Edo Tensei Susanoo Madara (S)',
    bio: 'Reanimated Madara raises Susanoo’s armor and unleashes its full power once his defenses are complete.',
    unlock: 'Mission: ' + susanooMission,
    images: [susanooArt('portrait.png?v=rinnegan-3', 'pageborda')],
    skills: [
      susanooSkill('Susanoo Slice', 'Deals 25 piercing damage to one enemy, plus 10 if they have 40 HP or less. Madara gains 10 permanent destructible defense.',
        2, 'susanoo-slice.png', melee, 'ninjutsu'),
      susanooSkill('Madara Yasaka Beads', 'Deals 15 piercing damage to one enemy and to a random different enemy. Each target takes 10 more if at 40 HP or less. Madara gains 10 permanent destructible defense.',
        2, 'yasaka-beads.png', 'Chakra, Ranged, Instant.', 'ninjutsu'),
      susanooSkill('Skeletal Punch', 'Deals 20 damage to one enemy, plus 10 if they have 40 HP or less, and stuns their non-affliction skills for 1 turn. Madara gains 10 permanent destructible defense.',
        2, 'skeletal-punch.png', melee, 'ninjutsu'),
      susanooSkill('Skeletal Defense', 'Madara takes 15 affliction damage, gains 20 permanent destructible defense, and reduces his active cooldowns by 1 turn.',
        2, 'skeletal-defense.png', 'Chakra, Instant, Affliction.'),
      susanooSkill('Passive: Perfect Susanoo', 'When Madara reaches 50 total destructible defense from his own skills, he removes harmful effects and ignores enemy non-damage effects. All four skills become Mountain Cutter for his next 3 turns.',
        0, 'perfect-susanoo.png', 'Chakra, Instant.'),
      susanooSkill('Mountain Cutter', 'Deals 25 piercing damage to all enemies, plus 10 to each at 40 HP or less. This skill ignores invulnerability and cannot be countered or reflected.',
        0, 'mountain-cutter.png', melee, 'ninjutsu', 'random', 'random'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-mountain-cutting-susanoo',
    name: susanooMission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jinchuuriki'],
    objectives: ['Win 10 battles with Gaara of the Desert or Uchiha Madara.'],
    rewards: ['Edo Tensei Susanoo Madara (S)'],
    unlocks: [susanooId],
    image: susanooArt('mission.jpg', 'mission'),
  });
})();
