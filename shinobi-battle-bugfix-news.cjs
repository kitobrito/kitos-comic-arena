'use strict';

const title = 'Battle bug fixes: copied skills, Deidara (S), Fuu (Reanimated), Sasori (True Form) and half points';
const key = 'shinobi-battle-bugfix-news-v1';
const id = '6a211c11000000000000006e';
const paragraphs = [
    'We went through the battle rules and fixed these bugs.',
    'Copied and mirrored skills: some skills only worked for the character who charged them up, so a copy errored out instead of working. Skills copied by Yagura Karatachi (Reanimated)\'s Hook Staff Tilt, Ino Yamanaka (Shinobi War), Hatake Kakashi, Shimura Danzo (S) and Zetsu (S) now work. A copied Tsukumo, Armored Susanoo, Izanami, Susanoo Arrow or Animal Path Summoning acts as if it were used for the first time, and a copied Killer Bee (Eight-Tailed) tail skill hits as the first tail. Before, Killer Bee\'s copied tail skill could break the target\'s destructible defense.',
    'Ino Yamanaka (Shinobi War): her copied skill no longer errors out when Uchiha Shisui (S)\'s Kotoamatsukami makes her use it a second time.',
    'Deidara (S): C2 now keeps its repeat damage when a delay makes it land after his clay phase, or when Yagura mirrors it.',
    'Fuu (Reanimated): her recast skill no longer freezes the battle when a delay makes it land later. It repeats the skill she used before it.',
    'Sasori (True Form): Red Secret Technique: Dance of 100 Puppets no longer errors out when he uses it again while his non-damage effects are blocked.',
    'Half points: damage is now rounded before destructible defense and barriers absorb it, so a damage cut like 25% no longer leaves half a point of defense behind. Isobu\'s Three Tailed Defense now heals back whole health.',
];

module.exports = async function publishShinobiBattleBugfixes(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    const blocks = paragraphs.map(text => ({ type: 'paragraph', text }));
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs, blocks, changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
