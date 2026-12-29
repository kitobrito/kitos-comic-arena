'use strict';

const isAdmin = user => String(user?.role || '').trim().toLowerCase() === 'admin';
const isTester = user => user?.finalFantasyArenaTester === true;
const canPlay = user => isAdmin(user) || isTester(user);

module.exports = { isAdmin, isTester, canPlay };
