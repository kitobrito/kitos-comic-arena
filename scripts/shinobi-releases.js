/*
 * Shinobi Arena: the most recently released and reworked characters, read from the news posts
 * (/api/news?arena=shinobi, newest first). Used by the New Releases/Reworks page.
 *
 * A post counts when its title announces a new character ("joins", "New character:") or a rework
 * ("rework", "becomes"). Each character block in it is a release when it is marked newDrop, and a
 * rework otherwise. A post that only reworks a character (for example "Edo Tensei Pakura is reworked")
 * counts its characters as reworks even when they carry newDrop. Small balance updates, shorter skill
 * text and roster moves are not releases or reworks, so they are left out. A character block marked newDrop is a release
 * whatever the post's title says, unless the title announces a rework. Roundup posts can also
 * announce releases and reworks in the paragraph that introduces a character block.
 */
(function (root) {
  'use strict';

  var JOIN = /\bjoins?\b|new character:/i;
  var REWORK = /rework|\bbecomes?\b/i;
  var LAUNCH_TITLE = 'Shinobi Arena launch and December 1 update';
  var FIRST_FIGHTERS = [
    '/chars/edo-tensei-susanoo-madara-(s)',
    '/chars/et-mokuton-madara-(s)',
  ];
  // The combined news post mentions seven launch fighters without tagging them individually.
  // These are the fighters added by the original launch, PR #188.
  var LAUNCH_FIGHTERS = [
    '/chars/shinobi-war-might-guy-(s)',
    '/chars/edo-tensei-torune-aburame-(s)',
    '/chars/shinobi-alliance-darui-(s)',
    '/chars/shinobi-alliance-ohnoki-(s)',
    '/chars/shinobi-alliance-a-(s)',
  ].concat(FIRST_FIGHTERS);

  // Fixes from the team: these three were new characters, not reworks, and these two are not releases or reworks at
  // all, whatever their old news posts say.
  var KIND = {
    '/chars/uchiha-obito-(s)': 'new',
    '/chars/rehabilitated-obito-(s)': 'new',
    '/chars/ten-tailed-obito-(s)': 'new',
  };
  var LEFT_OUT = ['/chars/tobi-(s)', '/chars/chiyo-(s)'];

  function recent(posts) {
    var seen = new Set();
    var list = [];
    function add(id, kind) {
      if (!kind || seen.has(id) || LEFT_OUT.indexOf(id) >= 0) return;
      seen.add(id);
      list.push({ id: id, kind: KIND[id] || kind });
    }
    (posts || []).forEach(function (post) {
      var title = typeof (post && post.title) === 'string' ? post.title : '';
      var joins = JOIN.test(title);
      var reworks = REWORK.test(title);
      var blocks = post?.blocks || [];
      var hasNewDrop = blocks.some(function (block) { return block?.type === 'character' && block.newDrop; });
      var announcement;
      blocks.forEach(function (block) {
        if (!block) return;
        if (!joins && !reworks && (block.type === 'paragraph' || block.type === 'divider')) {
          var text = block.text || '';
          announcement = /^New character[:,]/i.test(text) ? 'new'
            : /^(?:[^:]+ rework|[^:]+ with a new kit):/i.test(text) ? 'rework' : undefined;
        }
        if (block.type !== 'character' || typeof block.id !== 'string') return;
        var kind;
        // A post whose title doesn't say "joins" (like "Juubi - Ten-Tails takes the whole team") still releases the
        // character it marks newDrop.
        if (!joins && !reworks) kind = block.newDrop ? 'new' : announcement;
        else if (block.newDrop) kind = reworks && !joins ? 'rework' : 'new';
        else if (reworks) kind = 'rework';
        else if (!hasNewDrop) kind = 'new';
        add(block.id, kind);
      });
      // The original launch preceded the December 1 updates in this post.
      if (title === LAUNCH_TITLE) LAUNCH_FIGHTERS.forEach(function (id) { add(id, 'new'); });
    });
    // Keep the original two additions at the bottom even if a later post features them.
    return list.filter(function (entry) { return !FIRST_FIGHTERS.includes(entry.id); })
      .concat(FIRST_FIGHTERS.map(function (id) {
        return list.find(function (entry) { return entry.id === id; });
      }).filter(Boolean));
  }

  var api = { recent: recent };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ShinobiReleases = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
