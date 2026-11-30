# Library-Manager (Manager Tools)

This repository contains the **hosted web version** of Xedryk Library Manager / Data Manager.

## What this repo is for

- Host `Data_Manager.html` online (e.g. `https://gm.xedryk.top/Data_Manager.html`) or run it locally.
- Manage Xedryk gallery libraries: create/edit stories, media, covers/thumbnails, metadata, and database files.
- Provide a downloadable/default gallery template in `Manager Tools/default_gallery/`.

## Structure

- `Manager Tools/` — the web app to deploy.
  - `index.html` — site portal with Data Manager, Demo Sample, Patreon Storage, and Voting options; the admin entry is a discreet bottom-right system-bar link.
  - `admin/index.html` — redirect from `/admin` to the hosted Patreon admin dashboard.
  - `Data_Manager.html` — main manager UI.
  - `Setting_Manager.html` — settings manager UI.
  - `demo/` — restored demo gallery used by the portal's Demo Sample option.
  - `js/` — app assets, including `platform_adapter.js` (browser-native File System Access seam).
  - `css/`, `icons/` — app assets.
  - `default_gallery/` — **template core** used as the base for new gallery libraries (replaced with the new engine).
  - `default_gallery.zip` — downloadable copy of the clean template.
  - `sw.js` — service worker that serves selected library files through the File System Access API.
  - `decrypt/` — local decrypt/password helper data used by manager workflows (if present).
- The repository root intentionally contains only `Manager Tools/`, `README.md`, and `.gitignore` (plus `.git/`).

## Run locally (offline/static)

From `Manager Tools/`:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080/Data_Manager.html`.

## Hosting

Deploy the contents of `Manager Tools/` as static files. Ensure `Data_Manager.html`, `js/`, `css/`, `icons/`, `default_gallery/`, `default_gallery.zip`, and `sw.js` are served from the same origin/path layout.

The Gitea push hook publishes only the `Manager Tools/` subtree to `/mnt/data/www/manager`, preserving the live `nginx.conf` and proxy routes. Install this as `hooks/post-receive.d/deploy.sh` only in `xedryk/Library-Manager.git`. Do **not** install it in `xedryk/Library-Manager-Web.git`: that repo does not contain a `Manager Tools/` subtree, and the hook would empty the live web root before failing.

```bash
#!/bin/bash
set -e
REPO="${GIT_DIR:-/data/git/repositories/xedryk/library-manager.git}"
WEB_ROOT="${MANAGER_WEB_ROOT:-/data/www/manager}"
BRANCH="${MANAGER_DEPLOY_BRANCH:-main}"

git config --global --add safe.directory "$REPO" 2>/dev/null || true
mkdir -p "$WEB_ROOT"

# Never wipe the live site unless this push actually contains the app subtree.
git --git-dir="$REPO" cat-file -e "$BRANCH:Manager Tools" || exit 0

# Replace app files but keep the live nginx.conf and proxy routes.
find "$WEB_ROOT" -mindepth 1 -maxdepth 1 ! -name nginx.conf -exec rm -rf {} +
git --git-dir="$REPO" archive "$BRANCH" "Manager Tools" \
  | tar -x -C "$WEB_ROOT" --strip-components=1 --exclude='Manager Tools/nginx.conf'

chown -R 1000:1000 "$WEB_ROOT" 2>/dev/null || true
```

Rollback to a previous web root with the server backup, e.g. `tar -xzf /tmp/manager-web-backup-20261130.tar.gz` from `/`.

## Template (`default_gallery`)

`Manager Tools/default_gallery/` is the clean template users can copy/download to start their own gallery. It should contain the engine/runtime, default database/settings, and empty `story/` and `media-scr/` folders.

## Notes

- Desktop/Electron/Tauri packaging has been removed from this repo direction; focus is hosted/offline web operation.
- When updating the template engine, keep template data minimal (no personal stories/media unless intentionally included as demo content).
