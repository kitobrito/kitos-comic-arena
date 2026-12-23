'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const fighter = roster.find(entry => entry.id === '/chars/hyuuga-hiashi-(s)');
  if (!fighter) return;

  const chakra = { random: 3, taijutsu: 11, bloodline: 24, genjutsu: 40 };
  const picture = (file, kind) => ({ asset: art.push('art/hiashi-rework/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, classes, file, ...costs) => ({
    name, description, cooldown, classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  fighter.previousName = fighter.name;
  fighter.name = 'Hiashi Hyuuga (S)';
  fighter.bio = 'Hiashi leads the Hyuuga clan and uses the Gentle Fist to disrupt his enemies’ chakra. Naruto’s Kyuubi chakra strengthens both his attacks and defenses.';
  fighter.unlock = 'Mission: The Master Hyuuga';
  fighter.images = [...fighter.images.filter(ref => ref.kind !== 'pageborda'), picture('portrait.jpg', 'pageborda')];
  fighter.skills = [
    skill('Hiashi Air Vacuum Palm',
      'Deals 20 damage to one enemy and freezes their cooldowns for 1 turn. While Hiashi Kyuubi Cloak is active, deals 25 piercing damage and freezes cooldowns for 2 turns.',
      'None', 'Chakra, Melee, Instant.', 'vacuum-palm.jpg', 'genjutsu'),
    skill('Air Vacuum Palm Wall',
      'For 1 turn, reflects the selected enemy’s next new harmful skill onto a random enemy at half damage. Each reflected target permanently gains 1 turn on their cooldowns. This stacks. While Hiashi Kyuubi Cloak is active, the skill reflects onto a second random enemy if possible. This effect is invisible until triggered.',
      '2', 'Chakra, Ranged, Instant.', 'palm-wall.jpg', 'taijutsu'),
    skill('Kyuubi-Enhanced Air Vacuum Palm',
      'Deals 30 piercing damage to one enemy and puts their ready skills on a 2-turn cooldown. Uses 1 stack of Hiashi Kyuubi Cloak.',
      '2', 'Physical, Ranged, Instant.', 'kyuubi-vacuum-palm.jpg', 'bloodline', 'random'),
    skill('Hiashi Defense',
      'Hiashi becomes invulnerable for 1 turn. While Hiashi Kyuubi Cloak is active, he also heals 10 health per turn for 2 turns.',
      '4', 'Physical, Instant.', 'defense.jpg', 'random'),
    skill('Passive: Hiashi Kyuubi Cloak',
      'Hiashi starts with 3 stacks. While he has a stack, he gains 20% unpierceable damage reduction, ignores enemy chakra drains and removals, and can use Kyuubi-Enhanced Air Vacuum Palm. Each new harmful enemy skill that reaches Hiashi uses 1 stack.',
      'None', 'Passive, Instant.', 'kyuubi-cloak.png'),
  ];

  const mission = globalThis.shinobiMissions.find(entry => entry.id === '/mission/the-master-hyuuga');
  if (mission) {
    mission.requirements = ['Rank: At least ANBU'];
    mission.rankGated = true;
    mission.objectives = ['Win 8 battles with Hyuuga Neji.'];
    mission.rewards = [fighter.name];
    mission.image = picture('mission.jpg', 'mission');
  }
})();
