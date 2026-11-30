# Deployment

The canonical Gitea repository is `https://gitea.xedryk.top/xedryk/Library-Manager.git`.
The hosted static site is served from `/mnt/data/www/manager` by the `manager-web` stack and published at `https://gm.xedryk.top/Data_Manager.html`.

## What gets deployed

Only the `Manager Tools/` subtree is published. The post-receive hook runs:

```bash
find /data/www/manager -mindepth 1 -maxdepth 1 -exec rm -rf {} +
git --git-dir=/data/git/repositories/xedryk/library-manager.git archive main "Manager Tools" \
  | tar -x -C /data/www/manager --strip-components=1
```

This keeps repository-only files (README, deploy scripts, backups) out of the web root while preserving `nginx.conf`, `favicon.png`, `sw.js`, `js/`, `css/`, `icons/`, `default_gallery/`, and `default_gallery.zip` at the web root.

## Server setup

Install `deploy/post-receive` as an executable hook in both Gitea repos that can publish this site:

```bash
HOOK_DIR=/mnt/data/gitea_data/git/repositories/xedryk/library-manager.git/hooks/post-receive.d
install -m 0755 deploy/post-receive "$HOOK_DIR/deploy.sh"

HOOK_DIR=/mnt/data/gitea_data/git/repositories/xedryk/library-manager-web.git/hooks/post-receive.d
install -m 0755 deploy/post-receive "$HOOK_DIR/deploy.sh"
```

Keep the auto-generated Gitea `post-receive` wrapper and `gitea` hook in place; it calls everything in `post-receive.d/`.

## Push / deploy

```powershell
git add -A
git commit -m "Web-native Data Manager"
git push origin main
git push https://gitea.xedryk.top/xedryk/Library-Manager-Web.git main --force
```

The push triggers the hooks and refreshes `/mnt/data/www/manager` automatically.

## Rollback

A timestamped archive of the previous web root is kept on the server, for example:

```bash
/tmp/manager-web-backup-20261130.tar.gz
```

Restore with:

```bash
cd / && tar -xzf /tmp/manager-web-backup-20261130.tar.gz
```
