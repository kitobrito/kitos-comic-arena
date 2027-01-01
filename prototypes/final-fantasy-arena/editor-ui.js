'use strict';

(() => {
  function sections(form, entries, initial) {
    const nav = document.createElement('nav');
    nav.className = 'ff-ed-navigation';
    nav.setAttribute('aria-label', 'Editor sections');
    const tabs = entries.map(({ name, node, icon }, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'ff-chars-button ff-ed-section';
      if (icon) {
        const picture = new Image(24, 24);
        picture.src = icon;
        picture.alt = '';
        tab.appendChild(picture);
      }
      node.id = 'ff-ed-section-' + index;
      tab.setAttribute('aria-controls', node.id);
      tab.append(name);
      tab.addEventListener('click', () => show(index));
      nav.appendChild(tab);
      return tab;
    });
    function show(index) {
      entries.forEach(({ node }, i) => {
        node.hidden = i !== index;
        tabs[i].setAttribute('aria-pressed', String(i === index));
      });
    }
    form.append(nav, ...entries.map(({ node }) => node));
    show(Math.max(0, entries.findIndex(({ node }) => node === initial)));
  }

  function optional(label, ...fields) {
    const details = document.createElement('details');
    details.className = 'ff-ed-optional';
    const summary = document.createElement('summary');
    summary.textContent = label;
    const body = document.createElement('div');
    body.className = 'ff-ed-optional-body';
    body.append(...fields);
    details.append(summary, body);
    return details;
  }

  function groupEffects(select) {
    const common = ['damage', 'afflict', 'heal', 'stun', 'silence', 'defense', 'reduce', 'invulnerable', 'cleanse', 'drain', 'steal', 'freeze', 'taunt'];
    const current = select.value;
    const sorted = Array.from(select.options).sort((a, b) => a.text.localeCompare(b.text));
    const groups = ['Common effects', 'More effects'].map(label => {
      const group = document.createElement('optgroup');
      group.label = label;
      return group;
    });
    for (const option of sorted) groups[common.includes(option.value) ? 0 : 1].appendChild(option);
    select.replaceChildren(...groups);
    select.value = current;
  }

  window.FFArenaEditorUI = { sections, optional, groupEffects };
})();
