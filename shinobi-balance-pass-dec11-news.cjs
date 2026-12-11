'use strict';

const title = 'Balance update: Tenten’s Weapon Scroll and 10 more characters';
const key = 'shinobi-balance-pass-dec11-v5';
const id = '6a211c110000000000000042';
const paragraphs = [
    'Tenten: Weapon Scroll: Endless Arsenal replaces Twin Rising Dragons. For 1 taijutsu chakra, Tenten throws a random weapon at each enemy every turn for 3 turns: shuriken, kunai, sword, hooked sword, scythe or, rarely, a mace that stuns physical and chakra skills for 1 turn. Each enemy hit gains one Twin Rising Dragons Trap stack per turn, and their icon lists every weapon that hit them that turn. While it runs, it becomes Weapon Scroll: Single Volley, one more weapon at each enemy for 1 random chakra. Twin Rising Dragons Full Release now costs 2 random chakra and permanently makes Endless Arsenal and Single Volley throw one more weapon each time it is used. For 2 turns it also throws a weapon at 3 random enemies and makes the trap stun. The hooked sword makes enemies bleed for 4 affliction damage for 2 turns. Tenten also has a new portrait and new skill pictures.',
    'Young Kushina: Fierce Punch no longer stuns. Dropping Kick now stuns non-mental skills, costs 1 taijutsu and 1 random chakra and has a 2 turn cooldown.',
    'Young Nagato (S): Wind Style: Air Bullets deals 40 damage during Rinnegan Dominion (was 50).',
    'Shinobi War Might Guy (S): Superhuman Leaf Hurricane deals 40 damage (was 45) and has a 1 turn cooldown. Daytime Tiger’s cooldown is now 3 turns.',
    'Shinobi War A (S): Version 2 Lightning Cloak’s dodge chance grows by 10% per harmful skill, up to 40% (was 15%, up to 90%), and resets when A is stunned.',
    'Shinobi War Tsunade (S): the empowered Strength of a Hundred Seal heals 30 health and gives 1 random chakra (was 50 health and 2 chakra), and its cooldown now applies.',
    'Twin Dragons Might Guy: Twin Dragons Nunchaku no longer lowers Dragon’s Wings’ cooldown.',
    'Edo Tensei Wood Style Madara (S): Great Forest Fire’s repeating damage stacks up to 3 times.',
    'Shinobi War Ohnoki (S): Dust Release: Massive Cube deals 30 damage with the golem and 25 without (was 35 and 30). New skill: for 2 turns after Dust Release: Skyscraper, it becomes Dust Release: Reconstruction, which heals Ohnoki 20 health, rebuilds the golem and removes harmful effects from him.',
    'Edo Tensei Yugito (S): Fiery Mouse Hairball costs 1 ninjutsu chakra. Nibi: Rage Punch costs 1 bloodline chakra and finishes enemies at 15 health or less (was 10). Yugito: Rinnegan Awareness keeps her damage stacks for that turn.',
    'Shinobi War Kankuro (S): Puppet Mastery regains 5 damage reduction at the start of each of his turns, up to 25. Puppet Manipulation: Sasori deals 5 more damage and has a 1 turn cooldown.',
    'The other 10 changed characters are unlocked again through their missions, with progress starting over. Tenten is still a starter, so everyone keeps her.',
];

module.exports = async function publishShinobiBalancePassDec11(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = [
        { type: 'paragraph', text: paragraphs[0] },
        { type: 'character', id: '/chars/tenten', skills: ['Weapon Scroll: Endless Arsenal', 'Weapon Scroll: Single Volley',
            'Twin Rising Dragons Trap', 'Twin Rising Dragons Full Release'] },
        { type: 'paragraph', text: paragraphs[1] },
        { type: 'character', id: '/chars/young-kushina', skills: ['Fierce Punch', 'Dropping Kick'] },
        { type: 'paragraph', text: paragraphs[2] },
        { type: 'character', id: '/chars/young-nagato-(s)', skills: ['Wind Style: Air Bullets'] },
        { type: 'paragraph', text: paragraphs[3] },
        { type: 'character', id: '/chars/shinobi-war-might-guy-(s)', skills: ['Superhuman Leaf Hurricane', 'Daytime Tiger'] },
        { type: 'paragraph', text: paragraphs[4] },
        { type: 'character', id: '/chars/shinobi-alliance-a-(s)', skills: ['Version 2 Lightning Cloak'] },
        { type: 'paragraph', text: paragraphs[5] },
        { type: 'character', id: '/chars/shinobi-alliance-tsunade-(s)', skills: ['Tsunade: Strength of a Hundred Seal'] },
        { type: 'paragraph', text: paragraphs[6] },
        { type: 'character', id: '/chars/twin-dragons-might-guy', skills: ['Dragon’s Wings'] },
        { type: 'paragraph', text: paragraphs[7] },
        { type: 'character', id: '/chars/et-mokuton-madara-(s)', skills: ['Great Forest Fire'] },
        { type: 'paragraph', text: paragraphs[8] },
        { type: 'character', id: '/chars/shinobi-alliance-ohnoki-(s)', skills: ['Dust Release: Massive Cube',
            'Dust Release: Skyscraper', 'Dust Release: Reconstruction'] },
        { type: 'paragraph', text: paragraphs[9] },
        { type: 'character', id: '/chars/edo-tensei-yugito-(s)', skills: ['Fiery Mouse Hairball', 'Nibi: Rage Punch',
            'Passive: Nibi Awakening'] },
        { type: 'paragraph', text: paragraphs[10] },
        { type: 'character', id: '/chars/shinobi-alliance-kankuro-(s)', skills: ['Kankuro: Puppet Mastery',
            'Puppet Manipulation: Sasori'] },
        { type: 'paragraph', text: paragraphs[11] },
        { type: 'link', text: 'Open the Missions page', href: '/shinobi-missions' },
    ];
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
