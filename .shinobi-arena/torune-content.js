'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/edo-tensei-torune-aburame-(s)';
  const mission = 'The Sealed Swarm';
  const picture = (file, kind) => ({ asset: art.push('art/edo-torune/' + file) - 1, kind, alt: '', title: '' });
  const melee = 'Physical, Instant, Melee, Unique, Affliction.';
  function skill(name, description, cooldown, file, classes, ...costs) {
    const images = [picture(file, 'skill')];
    for (const cost of costs) images.push({ asset: cost === 'bloodline' ? 24 : 3, kind: 'page-energy', alt: cost, title: cost });
    return { name, description, cooldown: String(cooldown), classes, chakra: costs.length ? '' : 'None', images };
  }
  const edoFuu = roster.findIndex(fighter => fighter.id === '/chars/edo-tensei-fuu-(s)');
  roster.splice(edoFuu < 0 ? roster.length : edoFuu + 1, 0, {
    id,
    name: 'Edo Tensei Torune Aburame (S)',
    bio: 'A reanimated Root operative from the Aburame clan, Torune uses venomous nano-sized insects that spread through combat.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.png', 'pageborda')],
    skills: [
      skill('Nano Beetles Cloud', 'Inflicts one infection of each tier for 5 turns. Each turn, Primary deals 8, Lesser deals 4, Minor deals 2, and Trace deals 1 affliction damage. Infected fighters spread a weaker infection to their targets when they use a Melee skill, and to anyone who uses a helpful skill on them.',
        0, 'nano-beetles-cloud.png', 'Physical, Instant, Ranged, Unique, Affliction.', 'bloodline', 'random'),
      skill('Kunai Swipe', 'Select an enemy. Deals 15 damage to each of their allies and adds 1 random chakra to their skill costs for 1 turn. If the selected enemy is infected, spreads one weaker infection to a random other enemy.',
        1, 'kunai-swipe.png', 'Physical, Instant, Melee.', 'random'),
      skill('Beetle Armor', 'Gains 25 destructible defense and 5 stacking permanent damage reduction. As long as Torune has this damage reduction, his Physical or Melee skills apply Lesser infection and enemies who attack him with Physical or Melee skills gain Minor infection. When the destructible defense breaks, Torune gains 1 random chakra.',
        3, 'beetle-armor.png', 'Physical, Instant, Unique, Affliction.', 'bloodline'),
      skill('Insect Retrieval', 'On an ally, removes their infections and heals 12 HP per stack. On an enemy, upgrades each infection one tier and detonates Primary stacks for 8 affliction damage each. On Torune, removes infections from his team, heals 6 HP per stack, and grants 10 destructible defense.',
        2, 'insect-retrieval.png', melee, 'bloodline'),
      skill('Passive: Venomous Nano-Sized Insects', 'Infected enemies spread one Lesser infection to a random surviving enemy when defeated. Primary infections spread Lesser infections (4 damage), Lesser spreads Minor (2 damage), and Minor spreads Trace (1 damage). Trace cannot spread. On enemies, four infections of the same lower tier combine into one of the next tier: Trace becomes Minor, Minor becomes Lesser, and Lesser becomes Primary. Primary can stack up to four times.',
        0, 'venomous-insects.png', 'Physical, Instant, Affliction, Unique.'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/the-sealed-swarm',
    name: mission,
    category: 'Tales Missions',
    requirements: ['Rank: At least Jounin'],
    objectives: ['Win 10 battles with Aburame Shino or Aburame Torune (S).'],
    rewards: ['Edo Tensei Torune Aburame (S)'],
    unlocks: [id],
    image: picture('mission.jpg', 'mission'),
  });
})();
