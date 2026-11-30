(function () {
    'use strict';

    const BASE = (function () {
        const scripts = document.querySelectorAll('script[src]');
        for (const script of scripts) {
            const src = script.getAttribute('src') || '';
            if (src.includes('data_manager.js') || src.includes('setting_manager.js')) {
                const url = new URL(src, location.href);
                return url.href.replace(/[^/]*$/, '');
            }
        }
        return new URL('./', location.href).href;
    })();

    const TEMPLATE_DIR = new URL('../default_gallery/', BASE).href;
    const TEMPLATE_MANIFEST_URL = new URL('_manifest.json', TEMPLATE_DIR).href;
    const TEMPLATE_ZIP_URL = new URL('../default_gallery.zip', BASE).href;
    const TEXT_EXTENSIONS = new Set(['html', 'htm', 'css', 'js', 'json', 'txt', 'svg', 'xml', 'md']);
    const BRAND_REPLACEMENTS = [
        [/Xedryk Archive - Part 01/g, null],
        [/Xedryk's Archive/g, null],
        [/Xedryk Archive/g, null],
        [/XEDRYK ARCHIVE/g, null],
        [/Legacy Report/g, null],
    ];

    const supportsFileSystemAccess = typeof window.showDirectoryPicker === 'function'
        && typeof window.showOpenFilePicker === 'function';

    let manifestCache = null;

    async function fetchTemplateManifest() {
        if (manifestCache) return manifestCache;
        const response = await fetch(TEMPLATE_MANIFEST_URL, { cache: 'no-store' });
        if (!response.ok) throw new Error('Template manifest is unavailable.');
        manifestCache = await response.json();
        return manifestCache;
    }

    function applyBranding(text, libraryName) {
        let output = String(text || '');
        const name = String(libraryName || 'New Library');
        BRAND_REPLACEMENTS.forEach(([pattern]) => {
            output = output.replace(pattern, name);
        });
        return output;
    }

    async function writeTemplateFile(rootHandle, relPath, libraryName) {
        const parts = relPath.split('/').filter(Boolean);
        if (!parts.length) return;
        let dirHandle = rootHandle;
        for (let i = 0; i < parts.length - 1; i += 1) {
            dirHandle = await dirHandle.getDirectoryHandle(parts[i], { create: true });
        }
        const fileName = parts[parts.length - 1];
        const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        const response = await fetch(new URL(relPath, TEMPLATE_DIR).href, { cache: 'no-store' });
        if (!response.ok) throw new Error('Failed to fetch template file: ' + relPath);
        if (TEXT_EXTENSIONS.has(ext)) {
            let text = await response.text();
            if (fileName === 'homepage.html' || fileName === 'index.html') {
                text = applyBranding(text, libraryName);
            }
            await writable.write(text);
        } else {
            await writable.write(await response.arrayBuffer());
        }
        await writable.close();
    }

    const api = {
        kind: 'web',
        supportsFileSystemAccess,
        supportsWindowControls: false,
        supportsRevealPath: false,

        pickDirectory(options = {}) {
            if (!supportsFileSystemAccess) {
                return Promise.reject(new DOMException('File System Access API is not supported.', 'NotSupportedError'));
            }
            return window.showDirectoryPicker(options);
        },

        pickFiles(options = {}) {
            if (!supportsFileSystemAccess) {
                return Promise.reject(new DOMException('File System Access API is not supported.', 'NotSupportedError'));
            }
            return window.showOpenFilePicker(options);
        },

        getSystemFonts() {
            return Promise.resolve([
                'Segoe UI', 'Arial', 'Times New Roman', 'Georgia', 'Verdana', 'Tahoma',
                'Calibri', 'Cambria', 'Share Tech Mono', 'Orbitron', 'VT323', 'Space Mono',
                'Roboto Mono', 'Quantico', 'Geo', 'Nova Square', 'IBM Plex Mono',
                'Comic Relief', 'Lexend Deca', 'Literata', 'SN Pro',
            ]);
        },

        async buildNewLibrary(payload = {}) {
            if (!payload.parentHandle) throw new Error('No destination folder was selected.');
            const folderName = String(payload.folderName || '').trim();
            const libraryName = String(payload.libraryName || folderName || 'New Library').trim();
            if (!folderName) throw new Error('A folder name is required.');

            const manifest = await fetchTemplateManifest();
            const files = Array.isArray(manifest.files) ? manifest.files : [];
            if (!files.length) throw new Error('Template manifest contains no files.');
            const rootHandle = await payload.parentHandle.getDirectoryHandle(folderName, { create: true });

            for (let i = 0; i < files.length; i += 1) {
                await writeTemplateFile(rootHandle, files[i], libraryName);
                if (typeof payload.onProgress === 'function') {
                    payload.onProgress(i + 1, files.length, files[i]);
                }
            }

            return {
                fsHandle: rootHandle,
                handle: {
                    kind: 'directory',
                    name: folderName,
                    path: [payload.parentHandle.name, folderName].filter(Boolean).join('/'),
                },
                libraryName,
                targetPath: folderName,
            };
        },

        async downloadTemplateZip() {
            const response = await fetch(TEMPLATE_ZIP_URL, { cache: 'no-store' });
            if (!response.ok) throw new Error('default_gallery.zip is not available.');
            const blob = await response.blob();
            const href = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = href;
            link.download = 'default_gallery.zip';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(href), 1000);
            return true;
        },

        revealPath() {
            return Promise.resolve({ success: false, error: 'Revealing folders is not available in a browser.' });
        },
    };

    window.xedrykPlatform = api;
}());
