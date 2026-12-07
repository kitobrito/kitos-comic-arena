'use strict';

const title = 'Hatake Kakashi (S) rework';
const key = 'shinobi-kakashi-rework-v2';
const id = '6a211c11000000000000002b';
const summary = 'Lightning Beast Fang alternates its stun and can follow up on a successful Shadow Clone counter. Kakashi can toggle his Mangekyou Sharingan to use Space-Time Amputation and Space-Time Defense. All players must complete From Teacher to Partner from the start to unlock him.';
const skills = ['Lightning Beast Fang', 'Lightning Release: Shadow Clone', 'Kakashi Mangekyou Sharingan',
    'Earth Release Mud Wall', 'Space-Time Amputation', 'Space-Time Defense'];

module.exports = async function publishShinobiKakashiRework(news, appState, ObjectId) {
    if (await appState.findOne({ key })) return;
    const publishedAt = new Date();
    await news.updateOne({ _id: new ObjectId(id) }, {
        $set: { title, paragraphs: [summary], blocks: [
            { type: 'paragraph', text: summary },
            { type: 'character', id: '/chars/hatake-kakashi-(s)', skills },
        ], changes: [], updatedAt: publishedAt },
        $setOnInsert: { arena: 'shinobi', author: 'Arena Team', createdAt: publishedAt },
    }, { upsert: true });
    await appState.updateOne({ key }, { $setOnInsert: { publishedAt } }, { upsert: true });
};
