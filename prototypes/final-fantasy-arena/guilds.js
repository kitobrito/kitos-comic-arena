'use strict';

/* Fantasy Arena guilds (/fantasy/guilds, kito Dec 31). Without ?name= it shows your guild (or the form to start one)
 * and the guild ladder; with ?name=GUILD, that guild's page: members, roles, and Join or Leave. The server
 * (social.cjs) decides who may do what; this page only offers what it says you can. */
(() => {
  const root = '/fantasy-arena/';
  const $ = id => document.getElementById(id);
  const number = new Intl.NumberFormat();
  const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  const wanted = new URLSearchParams(location.search).get('name') || '';
  const profileHref = name => '/fantasy/profile?player=' + encodeURIComponent(name);
  const guildHref = name => '/fantasy/guilds?name=' + encodeURIComponent(name);
  // What each guild level may do (the same as the Comic and Pokémon clan panels).
  const POWERS = {
    clanLeader: 'Runs the guild: gives any role, makes roles, removes members, can hand on the leadership',
    leader: 'Gives roles and removes members below Leader, makes roles below Leader',
    captain: 'Gives roles and removes members below Captain, makes roles below Captain',
    lieutenant: 'No guild powers',
    member: 'No guild powers',
    trial: 'No guild powers',
  };
  let page = null;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function link(href, text, className) { const node = element('a', text, className); node.href = href; return node; }
  function button(text, onClick, className = 'profile-button') {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }
  async function getJson(path) {
    const response = await fetch(root + path, { credentials: 'same-origin', cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error || 'Unavailable'), { status: response.status });
    return result;
  }
  async function send(path, body) {
    const response = await fetch(root + path, { method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'That didn\'t work. Try again.');
    return result;
  }
  const tagged = guild => (guild.abbreviation ? `[${guild.abbreviation}] ` : '') + guild.name;
  const expBadge = earns => element('span', earns ? 'EARNS EXP' : 'NO EXP', 'guild-exp-badge' + (earns ? '' : ' is-off'));

  // ---------------------------------------------------------------- the ladder
  function ladderRow(guild, mine) {
    const row = element('li', null, 'guild-ladder-row' + (mine ? ' is-mine' : ''));
    row.append(element('b', String(guild.position).padStart(2, '0'), 'guild-position'));
    const text = element('div', null, 'guild-ladder-text');
    text.append(link(guildHref(guild.name), tagged(guild), 'profile-name-link'),
      element('span', `Level ${guild.level} · ${number.format(guild.experience)} EXP · ${guild.members} ${guild.members === 1 ? 'member' : 'members'}`));
    row.append(text);
    return row;
  }
  async function showList() {
    const data = await getJson('social/guilds');
    const mine = $('guild-mine');
    const form = $('guild-create');
    if (data.mine) {
      mine.replaceChildren(element('p', null, 'guild-mine-line'));
      mine.firstChild.append(link(guildHref(data.mine.name), tagged(data.mine), 'profile-name-link'),
        ` · ${data.mine.role}` + (data.mine.position ? ` · Ladder #${data.mine.position}` : ''));
      mine.firstChild.append(' ', expBadge(data.mine.earnsExp));
      form.hidden = true;
    } else {
      mine.replaceChildren();
      form.hidden = false;
    }
    const list = $('guild-ladder');
    const draw = () => {
      const text = $('guild-search').value.trim().toLowerCase();
      const rows = data.guilds.filter(guild => !text || guild.name.toLowerCase().includes(text) || guild.abbreviation.toLowerCase().includes(text));
      list.replaceChildren(...rows.map(guild => ladderRow(guild, data.mine && guild.name.toLowerCase() === data.mine.name.toLowerCase())));
      if (!rows.length) list.append(element('li', data.guilds.length ? 'No guild matches that.' : 'No guilds yet. Start the first one!', 'profile-note'));
    };
    $('guild-search').oninput = draw;
    draw();
    $('guild-list-view').hidden = false;
  }
  $('guild-create').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = form.querySelector('[role="status"]');
    status.textContent = 'Starting your guild…';
    try {
      const result = await send('social/guild/create', { name: form.elements.name.value, abbreviation: form.elements.abbreviation.value, about: form.elements.about.value });
      location.href = guildHref(result.name);
    } catch (error) { status.textContent = error.message; }
  });

  // ---------------------------------------------------------------- one guild
  async function act(path, body, status, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await send(path, body);
      await showGuild();
    } catch (error) { status.textContent = error.message; }
  }

  function hero(guild, you) {
    document.title = `${guild.name} · Guilds · Fantasy Arena`;
    const crest = $('guild-crest');
    crest.replaceChildren();
    if (guild.avatarUrl) { const img = element('img'); img.src = guild.avatarUrl; img.alt = ''; crest.append(img); }
    else crest.append(element('span', guild.abbreviation || guild.name.slice(0, 2)));
    $('guild-name').textContent = tagged(guild);
    $('guild-level').textContent = `Guild level ${guild.level}` + (guild.position ? ` · Ladder #${guild.position}` : '');
    const progress = guild.progress || {};
    $('guild-exp-bar').value = progress.forNext ? Math.min(100, Math.round(progress.into * 100 / progress.forNext)) : 100;
    $('guild-exp').textContent = progress.forNext ? `${number.format(guild.experience)} EXP · ${number.format(progress.toNext)} to next level`
      : `${number.format(guild.experience)} EXP · Max level`;
    const facts = [`${guild.members} ${guild.members === 1 ? 'member' : 'members'}`];
    if (guild.createdBy) facts.push(`Founded by ${guild.createdBy}`);
    if (guild.createdAt && Number.isFinite(new Date(guild.createdAt).getTime())) facts.push(day.format(new Date(guild.createdAt)));
    $('guild-facts').textContent = facts.join(' · ');
    $('guild-about').textContent = guild.about;
    $('guild-about').hidden = !guild.about;
    const actions = $('guild-actions');
    const status = $('guild-members-status');
    if (you.member) {
      actions.replaceChildren(element('span', `You are ${you.role}`, 'guild-you'),
        button('Leave guild', () => act('social/guild/leave', {}, status, `Leave ${guild.name}?`), 'profile-button is-quiet'));
    } else if (you.inOtherGuild) {
      actions.replaceChildren(element('span', 'You are in another guild. Leave it to join this one.', 'profile-note'));
    } else {
      actions.replaceChildren(button('Join guild', () => act('social/guild/join', { name: guild.name }, status)));
    }
  }

  function roleOptions(selectedTier, selectedName) {
    const select = element('select');
    select.setAttribute('aria-label', 'Role');
    for (const role of page.roles.filter(entry => entry.assignable)) {
      const option = element('option', role.custom ? `${role.label} (${page.words[role.tier]})` : role.label);
      option.value = JSON.stringify([role.tier, role.name]);
      if (role.tier === selectedTier && role.name === selectedName) option.selected = true;
      select.append(option);
    }
    return select;
  }

  function members() {
    const list = $('guild-members');
    const status = $('guild-members-status');
    list.replaceChildren(...page.members.map(member => {
      const row = element('li', null, 'profile-peer guild-member');
      if (member.arena?.avatarUrl) { const img = element('img'); img.src = member.arena.avatarUrl; img.alt = ''; row.append(img); }
      else row.append(element('span', member.name.slice(0, 1).toUpperCase(), 'guild-member-initial'));
      const text = element('div');
      // Members who can't open Fantasy Arena yet have no profile here.
      text.append(member.arena ? link(profileHref(member.name), member.name, 'profile-name-link') : element('strong', member.name));
      const line = element('p', member.role + ' · ');
      line.append(expBadge(member.earnsExp));
      text.append(line);
      text.append(element('p', member.arena ? `${member.arena.rank} · Lv ${member.arena.level}` + (member.arena.online ? ' · Online' : '') : 'Not on Fantasy Arena yet', 'guild-member-arena'));
      row.append(text);
      if (member.manageable) {
        const tools = element('div', null, 'guild-member-tools');
        const select = roleOptions(member.tier, member.roleName);
        const save = button('Give role', () => {
          const [tier, role] = JSON.parse(select.value);
          const text = tier === 'clanLeader' && !role ? `Make ${member.name} the Guild Leader? You become a Leader.` : null;
          act('social/guild/member', { username: member.name, tier, role }, status, text);
        });
        tools.append(select, save, button('Remove', () => act('social/guild/remove', { username: member.name }, status, `Remove ${member.name} from the guild?`), 'profile-button is-quiet'));
        row.append(tools);
      }
      return row;
    }));
  }

  function roles() {
    const list = $('guild-roles');
    const status = $('guild-roles-status');
    list.replaceChildren(...page.roles.map(role => {
      const row = element('li', null, 'profile-peer guild-role' + (role.custom ? '' : ' is-standard'));
      const text = element('div');
      text.append(element('strong', role.label));
      const line = element('p', (role.custom ? `Powers like ${page.words[role.tier]} · ` : '') + `${role.members} ${role.members === 1 ? 'member' : 'members'} · `);
      line.append(expBadge(role.earnsExp));
      text.append(line, element('p', POWERS[role.tier], 'guild-role-powers'));
      row.append(text);
      if (role.editable) {
        const tools = element('div', null, 'guild-member-tools');
        tools.append(button(role.earnsExp ? 'Stop earning EXP' : 'Earn EXP', () =>
          act('social/guild/role', { tier: role.tier, name: role.name, previousName: role.name, earnsExp: !role.earnsExp }, status), 'profile-button is-quiet'));
        if (role.custom) {
          tools.append(button('Rename', () => {
            const name = window.prompt(`New name for ${role.label}`, role.label);
            if (name && name.trim() && name.trim() !== role.name) act('social/guild/role', { tier: role.tier, name: name.trim(), previousName: role.name, earnsExp: role.earnsExp }, status);
          }, 'profile-button is-quiet'), button('Delete', () => act('social/guild/role/delete', { tier: role.tier, name: role.name }, status,
            `Delete the ${role.label} role?` + (role.members ? ` Its members become ${page.words[role.tier]}.` : '')), 'profile-button is-quiet'));
        }
        row.append(tools);
      }
      return row;
    }));
    const form = $('guild-role-form');
    const tiers = [...new Set(page.roles.filter(role => role.editable).map(role => role.tier))];
    form.hidden = !tiers.length;
    const select = form.elements.tier;
    select.replaceChildren(...tiers.map(tier => { const option = element('option', page.words[tier]); option.value = tier; return option; }));
    if (tiers.includes('member')) select.value = 'member';
  }
  $('guild-role-form').addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    act('social/guild/role', { tier: form.elements.tier.value, name: form.elements.name.value.trim(), previousName: '', earnsExp: form.elements.earnsExp.value === 'true' },
      $('guild-roles-status')).then(() => { form.elements.name.value = ''; });
  });

  async function showGuild() {
    try {
      page = await getJson('social/guild?name=' + encodeURIComponent(wanted));
    } catch (error) {
      $('guild-view').hidden = true;
      $('guild-status').hidden = false;
      $('guild-status').replaceChildren(error.status === 404 ? 'That guild doesn\'t exist (it may have closed). ' : 'The guild could not be loaded. ', link('/fantasy/guilds', 'Guild Ladder'));
      return;
    }
    hero(page.guild, page.you);
    members();
    roles();
    $('guild-status').hidden = true;
    $('guild-view').hidden = false;
  }

  (async () => {
    try {
      if (wanted) await showGuild();
      else { await showList(); $('guild-status').hidden = true; }
    } catch {
      $('guild-status').textContent = 'Guilds could not be loaded. Try again in a moment.';
    }
  })();
})();
