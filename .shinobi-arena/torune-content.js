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
      skill('Nano Beetles Cloud', 'Infects one enemy with one stack of each infection tier for 5 turns. Each turn, Primary deals 8, Lesser 4, Minor 2 and Trace 1 affliction damage. An infected fighter passes a one-tier-weaker infection to the targets of their Melee skills and to anyone who uses a helpful skill on them.',
        0, 'nano-beetles-cloud.png', 'Physical, Instant, Ranged, Unique, Affliction.', 'bloodline', 'random'),
      skill('Kunai Swipe', 'Choose an enemy. They pay 1 more random chakra for their skills for 1 turn, and each of their allies takes 15 damage. If the chosen enemy is infected, a random other enemy also gets a one-tier-weaker infection.',
        1, 'kunai-swipe.png', 'Physical, Instant, Melee.', 'random'),
      skill('Beetle Armor', 'Torune gains 25 destructible defense and 5 permanent damage reduction (stacks up to 2 times). While he has this reduction, his Physical or Melee skills give their targets Lesser infection, and enemies who use Physical or Melee skills on him get Minor infection. When the destructible defense breaks, he gains 1 random chakra.',
        4, 'beetle-armor.png', 'Physical, Instant, Unique, Affliction.', 'bloodline'),
      skill('Insect Retrieval', 'On an enemy: upgrades each of their infections by one tier; Primary infections are used up and deal 8 affliction damage each. On an ally: cures their infections and heals 12 health per infection. On Torune: cures his whole team, healing 6 health per infection, and gives him 10 destructible defense.',
        2, 'insect-retrieval.png', melee, 'bloodline'),
      skill('Passive: Venomous Nano-Sized Insects', 'Infection tiers, strongest first: Primary, Lesser, Minor, Trace. Spreading always gives the next weaker tier, and Trace cannot spread. Four stacks of the same tier on an enemy merge into one stack of the next stronger tier (Primary stacks up to 4). When an infected enemy is defeated, a random surviving enemy gets Lesser infection.',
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
