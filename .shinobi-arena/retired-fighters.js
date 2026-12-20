'use strict';

// Keep retired fighters available to matches already recorded, but out of new squads.
const retiredHachibiBee = globalThis.shinobiRoster.roster.find(fighter => fighter.id === '/chars/hachibi-bee-(s)');
if (retiredHachibiBee) retiredHachibiBee.retired = true;
