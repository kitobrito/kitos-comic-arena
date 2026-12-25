'use strict';

// Final Fantasy Arena prototype: private for now. Served at /final-fantasy-arena/ (and its homepage,
// home.html, at /final-fantasy) to signed-in administrators only; everyone else gets a sign-in page, and the files under /prototypes/ are never
// served directly (see isFinalFantasySourcePath, used by server.js).
const { readFile } = require('node:fs/promises');
const { join, normalize, sep } = require('node:path');

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
};

module.exports = function createFinalFantasyArenaHandler({ resolveUser, repositoryRoot = join(__dirname, '..', '..') }) {
    const folder = join(repositoryRoot, 'prototypes', 'final-fantasy-arena');
    return async function finalFantasyArena(req, res) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Vary', 'Cookie');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        try {
            const user = await resolveUser(req);
            if (!user || String(user.role || '').trim().toLowerCase() !== 'admin') {
                res.statusCode = user ? 403 : 401;
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.end('<!doctype html><meta name="viewport" content="width=device-width"><title>Private preview</title>' +
                    '<h1>Private preview</h1><p>Sign in with an administrator account to open this page.</p><a href="/">Return home</a>');
                return;
            }
            if (!['GET', 'HEAD'].includes(req.method)) { res.statusCode = 405; res.end(); return; }
            const url = new URL(req.url, 'http://localhost');
            // The page loads its files by relative path, so it needs the trailing slash.
            if (url.pathname === '/' && !String(req.originalUrl || '').split('?')[0].endsWith('/')) {
                res.statusCode = 302; res.setHeader('Location', `/final-fantasy-arena/${url.search}`); res.end(); return;
            }
            let name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
            const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
            const file = normalize(join(folder, name));
            if (name.includes('..') || name.includes('\\') || !file.startsWith(folder + sep) || !TYPES[ext] || ext === '.cjs') {
                res.statusCode = 404; res.end('Not found.'); return;
            }
            const content = await readFile(file);
            res.setHeader('Content-Type', TYPES[ext]);
            // Pictures and versioned scripts can stay in this browser's own cache: the battle screen redraws
            // its cards often, and without this every redraw downloaded every picture again (and showed broken
            // pictures for the minute a new deploy was starting). The page itself is never cached.
            if (['.png', '.jpg', '.webp', '.svg', '.woff2'].includes(ext) || (['.js', '.css'].includes(ext) && url.searchParams.has('v'))) {
                res.setHeader('Cache-Control', 'private, max-age=86400');
            }
            const page = name === 'index.html'
                ? content.toString('utf8').replace('data-arena-admin="false"', 'data-arena-admin="true"')
                : content;
            res.end(req.method === 'HEAD' ? undefined : page);
        } catch (error) {
            res.statusCode = error.code === 'ENOENT' ? 404 : 503;
            res.end(error.code === 'ENOENT' ? 'Not found.' : 'Preview unavailable.');
        }
    };
};

// /final-fantasy: the arena's homepage (home.html), through the same administrators-only handler.
// Also /final-fantasy/characters (characters.html).
module.exports.homePage = function (handler, page = 'home.html') {
    return function finalFantasyHome(req, res) {
        req.url = `/${page}${String(req.url || '').includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`;
        return handler(req, res);
    };
};

module.exports.isFinalFantasySourcePath = function (requestPath = '') {
    try {
        const decoded = decodeURIComponent(String(requestPath)).replace(/\\/g, '/').replace(/\/+/g, '/');
        const pathname = new URL(decoded, 'http://localhost').pathname.toLowerCase();
        return pathname === '/prototypes/final-fantasy-arena' || pathname.startsWith('/prototypes/final-fantasy-arena/');
    } catch { return true; }
};
