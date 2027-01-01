'use strict';

const isAdmin = user => String(user?.role || '').trim().toLowerCase() === 'admin';
const isTester = user => user?.finalFantasyArenaTester === true;
const canPlay = user => isAdmin(user) || isTester(user);
const canPreviewRanger = user => isAdmin(user) && String(user.username ?? '').trim().toLowerCase() === 'kito';

module.exports = { isAdmin, isTester, canPlay, canPreviewRanger };
