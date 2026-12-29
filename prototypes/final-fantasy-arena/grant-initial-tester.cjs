'use strict';

module.exports = async function grantInitialTester(users) {
    // Match the existing account and only grant once. An explicit admin decision takes precedence.
    return users.updateOne(
        { username: 'dymcks', createdAt: new Date('2026-12-28T23:46:42.277Z'), finalFantasyArenaTester: { $exists: false } },
        { $set: { finalFantasyArenaTester: true } }
    );
};
