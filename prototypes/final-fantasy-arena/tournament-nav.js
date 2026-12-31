'use strict';

fetch('/fantasy-arena/tournament-api/availability', { cache: 'no-store' })
    .then(response => { if (!response.ok) return; return response.json(); })
    .then(async result => {
        if (!result?.enabled) return;
        for (const item of document.querySelectorAll('[data-tournament-link]')) {
            item.hidden = false;
            if (item.hasAttribute('data-tournament-profile')) {
                const player = new URLSearchParams(location.search).get('player');
                if (player) item.href += '&player=' + encodeURIComponent(player);
                const query = player ? '?player=' + encodeURIComponent(player) : '';
                void fetch('/fantasy-arena/tournament-api/stats' + query, { cache: 'no-store' })
                    .then(response => response.ok ? response.json() : null).then(stats => {
                        if (!stats) return;
                        const section = item.closest('[data-tournament-record]');
                        const list = section.querySelector('[data-tournament-stats]');
                        const official = stats.lifetime.official;
                        for (const [label, value] of Object.entries({ 'Official championships': official.championships,
                            'Official match wins': official.wins, 'Official match losses': official.losses,
                            'Lifetime Tournament Points': official.points, 'Seasonal Tournament Points': stats.seasonal.official.points,
                            'Community tournaments entered': stats.lifetime.community.entered })) {
                            const dt = document.createElement('dt'); const dd = document.createElement('dd');
                            dt.textContent = label; dd.textContent = value;
                            list.append(dt, dd);
                        }
                        const trophies = section.querySelector('[data-tournament-trophies]');
                        for (const trophy of official.trophies) {
                            const p = document.createElement('p');
                            const a = document.createElement('a');
                            a.href = '/fantasy/tournaments?tournament=' + encodeURIComponent(trophy.tournament);
                            a.textContent = 'Trophy · ' + trophy.name + ' · ' + new Date(trophy.at).toLocaleDateString();
                            p.append(a); trophies.append(p);
                        }
                        section.hidden = false;
                    }).catch(() => {});
                void fetch('/fantasy-arena/tournament-api/cosmetics' + query, { cache: 'no-store' })
                    .then(response => response.ok ? response.json() : null).then(cosmetics => {
                        for (const reward of cosmetics?.equipped || []) {
                            const badge = document.createElement('span');
                            badge.textContent = ' · ' + reward.label;
                            item.after(badge);
                        }
                    }).catch(() => {});
            }
        }
        const mainLinks = [...document.querySelectorAll('[data-tournament-link]:not([data-tournament-profile])')];
        if (!mainLinks.length) return;
        const response = await fetch('/fantasy-arena/tournament-api/notices', { cache: 'no-store' });
        if (!response.ok) return;
        const { name, notices } = await response.json();
        const key = 'fantasy-tournament-notices:' + name;
        const seen = Number(localStorage.getItem(key)) || 0;
        const unread = notices.filter(notice => notice.at > seen).length;
        if (!unread) return;
        for (const link of mainLinks) {
            link.append(' (' + unread + ')');
            link.href += '?notifications=1';
            link.setAttribute('aria-label', 'Tournaments, ' + unread + ' unread notifications');
        }
    }).catch(() => {});
