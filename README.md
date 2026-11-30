# Library-Manager (Manager Tools)

This repository contains the **hosted web version** of Xedryk Library Manager / Data Manager.

## What this repo is for

- Host `Data_Manager.html` online (e.g. `https://gm.xedryk.top/Data_Manager.html`) or run it locally.
- Manage Xedryk gallery libraries: create/edit stories, media, covers/thumbnails, metadata, and database files.
- Provide a downloadable/default gallery template in `Manager Tools/default_gallery/`.

## Structure

- `Manager Tools/` — the web app to deploy.
  - `Data_Manager.html` — main manager UI.
  - `Setting_Manager.html` — settings manager UI.
  - `js/` — app assets, including `platform_adapter.js` (browser-native File System Access seam).
  - `css/`, `icons/` — app assets.
  - `default_gallery/` — **template core** used as the base for new gallery libraries (replaced with the new engine).
  - `default_gallery.zip` — downloadable copy of the clean template.
  - `sw.js` — service worker that serves selected library files through the File System Access API.
  - `decrypt/` — local decrypt/password helper data used by manager workflows (if present).
- `database/`, `story/`, `media-scr/` at repo root may be local/user data depending on deployment; avoid committing private content.

## Run locally (offline/static)

From `Manager Tools/`:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080/Data_Manager.html`.

## Hosting

Deploy the contents of `Manager Tools/` as static files. Ensure `Data_Manager.html`, `js/`, `css/`, `icons/`, `default_gallery/`, `default_gallery.zip`, and `sw.js` are served from the same origin/path layout.

The Gitea push hook publishes only the `Manager Tools/` subtree to `/mnt/data/www/manager`. See `deploy/README.md` for server setup and rollback details.

## Template (`default_gallery`)

`Manager Tools/default_gallery/` is the clean template users can copy/download to start their own gallery. It should contain the engine/runtime, default database/settings, and empty `story/` and `media-scr/` folders.

## Notes

- Desktop/Electron/Tauri packaging has been removed from this repo direction; focus is hosted/offline web operation.
- When updating the template engine, keep template data minimal (no personal stories/media unless intentionally included as demo content).
