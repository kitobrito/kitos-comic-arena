/*
 * Shinobi Arena Settings > Glossary: what each effect word in the skill text means (banish, silence, delay,
 * paralyze, fear, stun, drain, taunt and the rest). Opens from the character select's Settings, the classic menu
 * and the battle options menu. These are the general rules; a skill's own text can add to them.
 */
(function () {
  'use strict';

  // [term, meaning]. Kept in alphabetical order so players can scan it.
  var TERMS = [
    ['Affliction damage', 'Damage that goes straight past damage reduction and destructible defense. A character who is immune to affliction damage takes none.'],
    ['Banish', 'A banished character is treated as if they were dead until it ends: they are out of the battle, so they can\'t use skills and skills can\'t reach them. A team whose members are all dead or banished at the same time loses.'],
    ['Barrier', 'Points that soak up the damage a character deals, rather than the damage they take. Their non-affliction damage goes into the Barrier first until it runs out.'],
    ['Blind', 'A blinded harmful skill hits a random enemy instead of the one its user picked.'],
    ['Cannot be countered', 'Counter effects can\'t stop this skill.'],
    ['Cannot be reflected', 'Reflect effects can\'t send this skill back.'],
    ['Chakra removal', 'Removing chakra takes it out of the enemy team\'s pool. Stealing chakra takes it and gives it to the user\'s team.'],
    ['Channeled', 'A class. Like Control: the skill\'s lasting effects end the moment its user is stunned for that kind of skill or a harmful one\'s target becomes invulnerable, and when its user dies. They also end when its user uses a new skill.'],
    ['Control', 'A class. The skill\'s lasting effects end the moment its user is stunned for that kind of skill or a harmful one\'s target becomes invulnerable, and when its user dies.'],
    ['Cooldown', 'The number of turns before a skill can be used again.'],
    ['Counter', 'A counter waits for an enemy to use a skill on the character. That skill is stopped, and the counter\'s own effect happens instead.'],
    ['Damage reduction', 'Takes points (or a percentage) off each hit of non-affliction damage. Piercing damage goes past it unless it is unpierceable.'],
    ['Delay', 'A delayed skill does nothing when it is used and takes effect that many turns later. Some skills cancel delayed skills, so they never happen.'],
    ['Destructible defense', 'Extra points that soak up damage before health does, until they are destroyed. Affliction damage goes past them.'],
    ['Drain', 'Draining or stealing health deals that much damage to the target and heals the user by the same amount.'],
    ['Evasion', 'A chance, below 100%, to evade a new harmful enemy skill. An evaded skill is nullified. A character with evasion shows a speed blur on their portrait with their chance in the middle.'],
    ['Fear', 'A feared character can\'t use new harmful skills on whoever feared them.'],
    ['Harmful and helpful', 'Harmful skills are used on enemies (damage, stuns and the like). Helpful skills are used on yourself or allies (healing, defense, buffs).'],
    ['Heal', 'Gives back health, up to the character\'s maximum health.'],
    ['Ignore', 'A character who ignores an effect (such as stuns, or non-damage effects) is not affected by it while that lasts. "Ignores helpful effects" means helpful skills do nothing for them.'],
    ['Instant', 'A class. The skill\'s lasting effects keep working until they run out, even if its user is stunned or dies, or the target becomes invulnerable.'],
    ['Invisible', 'The enemy team can\'t see this skill or its effects until it is revealed or triggered.'],
    ['Invulnerable', 'An invulnerable character can\'t be targeted by new enemy skills (or by the kind of skills named, such as "invulnerable to helpful skills"). Skills that ignore invulnerability still reach them.'],
    ['Isolate', 'An isolated character can only be reached by, and only reach, the character they are isolated with.'],
    ['Mark', 'A mark is a tag on a character that makes other skills work differently on them, as the marking skill says.'],
    ['Nullify', 'A guaranteed block: the nullified skill has no effect at all on that character. The skill says which skills it nullifies, such as the next harmful physical or chakra skill used on them.'],
    ['Ongoing', 'A class. The skill\'s lasting effects pause (are interrupted, not cancelled) while its user is stunned for that kind of skill, or while a harmful one\'s target is invulnerable, and end when its user dies.'],
    ['Paralyze', 'Paralyzed cooldowns don\'t go down, so the character\'s skills stay on cooldown until it ends.'],
    ['Piercing damage', 'Damage that goes past damage reduction (but not unpierceable damage reduction). Destructible defense still soaks it up.'],
    ['Reflect', 'A reflected skill goes back to its user (or to whoever the reflecting skill names) instead of hitting its target.'],
    ['Remove', 'Removing skills or effects ends them early. "Removes harmful effects" ends the harmful skills affecting that character.'],
    ['Sealed tailed beast', 'A tailed beast\'s Sealed skill seals it inside one ally for the rest of the match. A character can hold only one tailed beast per match, so an ally who already has one sealed inside them can\'t be chosen. Tailed beasts themselves can\'t become jinchuuriki, so a tailed beast ally can\'t be chosen either.'],
    ['Silence', 'A silenced skill still deals its damage, but none of its other effects (stuns, marks, healing, damage reduction and the like) happen. When a character is silenced, every skill they use is silenced.'],
    ['Stack', 'An effect that stacks adds up each time it is applied, instead of just resetting.'],
    ['Stun', 'A stunned character can\'t use skills (or the kind of skills named, such as "non-mental skills") while the stun lasts.'],
    ['Taunt', 'A taunted enemy\'s new harmful skills can only target the character who taunted them.'],
    ['Unpierceable damage reduction', 'Damage reduction that piercing damage can\'t get past.'],
  ];

  // New terms (Settings > Terms, ../scripts/shinobi-terms.js): the same list with Shield, Armor, Untargetable and Exposed, and the
  // classes that replaced "ignores invulnerability", "cannot be countered" and the rest. Classic terms shows TERMS as is.
  var RENAMED = {
    'Cannot be countered': ['Uncounterable', 'A class. Counter effects can\'t stop this skill.'],
    'Cannot be reflected': ['Unreflectable', 'A class. Reflect effects can\'t send this skill back.'],
    'Damage reduction': ['Armor', 'Takes points (or a percentage) off each hit of non-affliction damage. Piercing damage goes past it unless it is unpierceable. Called damage reduction in classic terms.'],
    'Destructible defense': ['Shield', 'Extra points that soak up damage before health does, until they are destroyed. Affliction damage goes past them. Called destructible defense in classic terms.'],
    'Unpierceable damage reduction': ['Unpierceable Armor', 'Armor that piercing damage can\'t get past.'],
    'Invisible': ['Invisible', 'A class. The enemy team can\'t see this skill or its effects until it is revealed or triggered.'],
    'Invulnerable': ['Untargetable', 'An Untargetable character can\'t be targeted by new enemy skills (or by the kind of skills named, such as "Untargetable to helpful skills"). Bypassing skills still reach them. Called invulnerable in classic terms.'],
  };
  var ADDED = [
    ['Bypassing', 'A class. The skill still reaches Untargetable characters. "Bypassing damage" in a skill\'s text means only that damage does.'],
    ['Exposed', 'An Exposed character can\'t reduce damage or become Untargetable. To Expose a character is to make them Exposed.'],
    ['Soulbound', 'A class for an Instant skill whose lasting effects end when its user dies.'],
    ['Unignorable', 'A class. Effects that let a character ignore skills can\'t ignore this one.'],
  ];
  function shownTerms() {
    var terms = window.ShinobiTerms;
    if (!terms || terms.classic()) return TERMS;
    return TERMS.map(function (t) {
      if (RENAMED[t[0]]) return RENAMED[t[0]];
      return [t[0], terms.newText(t[1]).replace('Skills that ignore invulnerability still reach them.', 'Bypassing skills still reach them.')];
    }).concat(ADDED).sort(function (a, b) { return a[0].localeCompare(b[0]); });
  }

  var backdrop = null;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  var css = '.shg-backdrop{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;background:rgba(5,3,2,.62);font-family:"Arena Condensed","Roboto Condensed",Arial,sans-serif}'
    + '.shg-backdrop[hidden]{display:none}'
    + '.shg-card{box-sizing:border-box;display:flex;flex-direction:column;width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);padding:18px;border:1.5px solid rgba(255,150,50,.85);border-radius:16px;'
    + 'background:radial-gradient(ellipse at 50% 0%,rgba(190,80,10,.3),transparent 60%),linear-gradient(180deg,#160f0c,#0a0807);box-shadow:0 0 22px rgba(240,120,20,.5),0 18px 40px #000b;color:#f3e9de}'
    + '.shg-card header{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}'
    + '.shg-card h2{margin:0;color:#fff;font:400 30px/1 "Arena Brush","Caveat Brush",cursive}'
    + '.shg-close{width:34px;height:34px;border:1.5px solid rgba(255,210,160,.45);border-radius:9px;background:#120d0b;color:#fff;font-size:22px;line-height:1;cursor:pointer}'
    + '.shg-sub{margin:0 0 10px;color:#cdbfb2;font-size:13px}'
    + '.shg-search{box-sizing:border-box;width:100%;margin:0 0 10px;padding:9px 11px;border:1.5px solid rgba(255,210,160,.4);border-radius:9px;background:#120d0b;color:#fff;font:15px/1.2 inherit}'
    + '.shg-list{flex:1;min-height:0;overflow:auto;margin:0;padding:0 4px 0 0}'
    + '.shg-term{margin:0 0 8px;padding:10px 12px;border:1.5px solid rgba(255,210,160,.25);border-radius:12px;background:rgba(20,14,11,.9)}'
    + '.shg-term dt{margin:0 0 3px;color:#ffc27a;font-weight:700;font-size:16px}'
    + '.shg-term dd{margin:0;font-size:14px;line-height:1.35}'
    + '.shg-empty{margin:8px 2px;color:#cdbfb2;font-size:14px}'
    + '.shg-terms{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;cursor:pointer}'
    + '.shg-terms input{width:17px;height:17px;accent-color:#ff9a2e}';

  function render(query) {
    var q = String(query || '').trim().toLowerCase();
    var shown = shownTerms().filter(function (t) { return !q || (t[0] + ' ' + t[1]).toLowerCase().indexOf(q) >= 0; });
    backdrop.querySelector('.shg-list').innerHTML = shown.length
      ? shown.map(function (t) { return '<div class="shg-term"><dt>' + esc(t[0]) + '</dt><dd>' + esc(t[1]) + '</dd></div>'; }).join('')
      : '<p class="shg-empty">No term matches that.</p>';
  }

  function open() {
    if (!backdrop) {
      var style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
      backdrop = document.createElement('div');
      backdrop.className = 'shg-backdrop';
      backdrop.innerHTML = '<section class="shg-card" role="dialog" aria-modal="true" aria-labelledby="shg-title">'
        + '<header><h2 id="shg-title">Glossary</h2><button type="button" class="shg-close" aria-label="Close">&times;</button></header>'
        + '<p class="shg-sub">What each effect in the skill text means.</p>'
        + '<label class="shg-terms"><input type="checkbox" class="shg-classic"> Classic terms (destructible defense, damage reduction, invulnerable and the old classes)</label>'
        + '<input class="shg-search" type="search" placeholder="Search terms" aria-label="Search terms">'
        + '<dl class="shg-list"></dl></section>';
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop || e.target.closest('.shg-close')) backdrop.hidden = true;
      });
      backdrop.querySelector('.shg-search').addEventListener('input', function (e) { render(e.target.value); });
      backdrop.querySelector('.shg-classic').addEventListener('change', function (e) {
        if (window.ShinobiTerms) window.ShinobiTerms.set(e.target.checked ? 'classic' : 'new');
        render(backdrop.querySelector('.shg-search').value);
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && backdrop && !backdrop.hidden) backdrop.hidden = true; });
      document.body.appendChild(backdrop);
    }
    backdrop.querySelector('.shg-search').value = '';
    var classic = backdrop.querySelector('.shg-classic');
    classic.checked = Boolean(window.ShinobiTerms && window.ShinobiTerms.classic());
    classic.parentNode.hidden = !window.ShinobiTerms;
    render('');
    backdrop.hidden = false;
  }
  window.ShinobiGlossary = { open: open, TERMS: TERMS, shownTerms: shownTerms };

  // Entry points beside "User interface": the classic character select menu and the battle options menu.
  // (The Arena character select adds its own Glossary button to its Settings panel.)
  document.addEventListener('DOMContentLoaded', function () {
    var menu = document.querySelector('#arena-menu');
    if (menu) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'ss-menu-item';
      item.textContent = 'Glossary';
      item.addEventListener('click', function () { menu.hidden = true; open(); });
      menu.insertBefore(item, menu.querySelector('#match-status'));
    }
    var battleMenu = document.querySelector('#battle-menu');
    if (battleMenu) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sh-glossary-battle-btn';
      b.textContent = 'Glossary';
      b.style.cssText = 'display:block;width:100%;margin:0 0 6px;padding:7px 10px;border:1px solid #ffffff55;border-radius:7px;background:#ffffff14;color:#fff;font:700 13px/1.1 sans-serif;text-align:left;cursor:pointer';
      b.addEventListener('click', function () { open(); });
      var ui = battleMenu.querySelector('.sh-ui-battle-btn');
      battleMenu.insertBefore(b, ui ? ui.nextSibling : battleMenu.firstChild);
    }
  });
})();
