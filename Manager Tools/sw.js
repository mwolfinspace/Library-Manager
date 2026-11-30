/* Service Worker: serves library files from a File System Access API handle.
   The main page sends the handle via postMessage; requests to /_lib/* are
   resolved against that handle and returned directly to the browser. */

let rootHandle = null;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml',
    '.map': 'application/json',
    '.avif': 'image/avif',
    '.jxl': 'image/jxl',
    '.heic': 'image/heic',
    '.heif': 'image/heif',
    '.tif': 'image/tiff',
    '.tiff': 'image/tiff',
    '.ogv': 'video/ogg',
    '.ogg': 'audio/ogg',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.oga': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
    '.opus': 'audio/opus',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('message', (event) => {
    const data = event.data;
    if (!data) return;
    if (data.type === 'set-library-root') {
        rootHandle = data.handle;
        if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({ type: 'library-root-ready' });
        }
    }
    if (data.type === 'clear-library-root') {
        rootHandle = null;
    }
});

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return;
    if (!url.pathname.startsWith('/_lib/')) return;
    event.respondWith(handleRequest(url.pathname.slice(6)));
});

async function handleRequest(relativePath) {
    if (!rootHandle) {
        return new Response('No library folder selected.', {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
    }

    const segments = decodeURIComponent(relativePath).split('/').filter(Boolean);

    /* Empty path = directory listing of root */
    if (!segments.length) {
        return buildDirectoryListing(rootHandle, rootHandle.name, '');
    }

    /* Try as file first, then as directory */
    try {
        let dir = rootHandle;
        for (let i = 0; i < segments.length - 1; i++) {
            dir = await dir.getDirectoryHandle(segments[i]);
        }
        const fileHandle = await dir.getFileHandle(segments[segments.length - 1]);
        const file = await fileHandle.getFile();
        const ext = '.' + segments[segments.length - 1].split('.').pop().toLowerCase();
        return new Response(file, {
            headers: {
                'Content-Type': MIME[ext] || 'application/octet-stream',
                'Cache-Control': 'no-store',
            },
        });
    } catch (_) { /* not a file, try directory */ }

    try {
        let dir = rootHandle;
        for (const seg of segments) {
            dir = await dir.getDirectoryHandle(seg);
        }
        const prefix = segments.join('/');
        return buildDirectoryListing(dir, segments[segments.length - 1], prefix);
    } catch (_) { /* neither file nor directory */ }

    return new Response('Not found: ' + relativePath, { status: 404 });
}

async function buildDirectoryListing(dirHandle, title, prefix) {
    const items = [];
    for await (const [name, handle] of dirHandle.entries()) {
        const isDir = handle.kind === 'directory';
        const href = prefix ? `/_lib/${prefix}/${name}` : `/_lib/${name}`;
        items.push({ name, isDir, href });
    }
    items.sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
    });

    const rows = items.map(({ name, isDir, href }) => {
        const icon = isDir
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>'
            : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>';
        const displayName = isDir ? name + '/' : name;
        const link = `<a href="${href}">${icon}<span>${escapeHtml(displayName)}</span></a>`;
        return `<tr><td class="icon"></td><td>${link}</td></tr>`;
    }).join('\n');

    const parentLink = prefix
        ? `<a href="/_lib/${prefix.split('/').slice(0, -1).join('/')}" class="parent">..</a>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#0d1117;color:#c9d1d9;padding:20px 32px}
h1{font-size:18px;font-weight:600;margin-bottom:4px;color:#e6edf3}
.path{font-size:12px;color:#8b949e;margin-bottom:20px}
table{width:100%;border-collapse:collapse}
td{padding:6px 10px;border-bottom:1px solid #21262d}
a{color:#58a6ff;text-decoration:none;display:flex;align-items:center;gap:8px}
a:hover{text-decoration:underline}
a span{font-size:14px}
a svg{flex-shrink:0;opacity:.7}
.parent{color:#8b949e;font-size:14px}
.info{margin-top:24px;font-size:12px;color:#484f58}
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<div class="path">Library folder</div>
${parentLink ? '<div style="margin-bottom:12px">' + parentLink + '</div>' : ''}
<table>${rows.length ? rows : '<tr><td style="color:#484f58">Empty folder</td></tr>'}</table>
<div class="info">Served from local filesystem via File System Access API</div>
</body>
</html>`;
    return new Response(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
}

function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
