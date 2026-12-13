/*
 * Shinobi Arena: the most recently released and reworked characters, read from the news posts
 * (/api/news?arena=shinobi, newest first). Used by the New Releases/Reworks page.
 *
 * A post counts when its title announces a new character ("joins", "New character:") or a rework
 * ("rework", "becomes"). Each character block in it is a release when it is marked newDrop, and a
 * rework otherwise. A post that only reworks a character (for example "Edo Tensei Pakura is reworked")
 * counts its characters as reworks even when they carry newDrop. Small balance updates, shorter skill
 * text and roster moves are not releases or reworks, so they are left out.
 */
(function (root) {
  'use strict';

  var JOIN = /\bjoins?\b|new character:/i;
  var REWORK = /rework|\bbecomes?\b/i;

  function recent(posts) {
    var seen = new Set();
    var list = [];
    (posts || []).forEach(function (post) {
      var title = typeof (post && post.title) === 'string' ? post.title : '';
      var joins = JOIN.test(title);
      var reworks = REWORK.test(title);
      if (!joins && !reworks) return;
      var blocks = (post.blocks || []).filter(function (block) { return block && block.type === 'character' && typeof block.id === 'string'; });
      var hasNewDrop = blocks.some(function (block) { return block.newDrop; });
      blocks.forEach(function (block) {
        var kind;
        if (block.newDrop) kind = reworks && !joins ? 'rework' : 'new';
        else if (reworks) kind = 'rework';
        else if (!hasNewDrop) kind = 'new';
        else return;
        if (seen.has(block.id)) return;
        seen.add(block.id);
        list.push({ id: block.id, kind: kind });
      });
    });
    return list;
  }

  var api = { recent: recent };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ShinobiReleases = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
