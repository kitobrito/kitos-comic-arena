'use strict';

const invites = [
    { username: 'dymcks', createdAt: new Date('2026-12-28T23:46:42.277Z') },
    { username: 'AceHunterIce', createdAt: new Date('2026-12-29T00:36:09.101Z') },
];

module.exports = async function grantInitialTester(users) {
    // Match the existing accounts. An explicit admin decision takes precedence on every deploy.
    await users.updateMany(
        { $or: invites, finalFantasyArenaTester: { $exists: false } },
        { $set: { finalFantasyArenaTester: true } }
    );
};
