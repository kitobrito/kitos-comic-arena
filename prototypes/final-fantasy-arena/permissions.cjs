'use strict';

const { launchState } = require('./launch.cjs');

const isAdmin = user => String(user?.role || '').trim().toLowerCase() === 'admin';
const isTester = user => user?.finalFantasyArenaTester === true;
const isPublic = () => launchState.status().live;
const canPlay = user => isAdmin(user) || isTester(user) || (isPublic() && Boolean(user));
const canPreviewApprovals = user => isAdmin(user) && String(user.username ?? '').trim().toLowerCase() === 'kito';

module.exports = { isAdmin, isTester, canPlay, canPreviewApprovals, isPublic };
