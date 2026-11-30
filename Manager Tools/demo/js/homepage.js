(function () {
  "use strict";

  const Media = window.XedrykMedia;
  const UI = window.XedrykUI;

  // DOM References (kept compatible with homepage-keyboard.js)
  const grid = document.getElementById("story-grid");
  const emptyState = document.getElementById("empty-state");
  const searchInput = document.getElementById("search-input");
  const themeToggle = document.getElementById("theme-toggle");
  const codeField = document.querySelector(".code-field");
  const helpBtn = document.getElementById("help-btn");
  const helpModal = document.getElementById("help-modal");
  const helpClose = document.getElementById("help-close");
  const settingsBtn = document.getElementById("settings-btn");
  const settingsPanel = document.getElementById("settings-panel");
  const settingsClose = document.getElementById("settings-close");
  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
  const layoutButtons = Array.from(document.querySelectorAll(".layout-btn"));
  const sortButtons = Array.from(document.querySelectorAll(".sort-btn"));

  // Export globals used by homepage-keyboard.js & homepage-stats.js
  window.stories = [];
  window.activeFilter = "all";
  window.activeLayout = "grid";
  window.activeSort = "default";
  window.sortDirection = "asc";
  window.titleSortDirection = "asc";
  window.settingsPanel = settingsPanel;
  window.helpModal = helpModal;
  window.helpBtn = helpBtn;
  window.filterButtons = filterButtons;
  window.sortButtons = sortButtons;

  const DM_SETTINGS_EMBED =
    window.__DM_SETTINGS_EMBED__ === true ||
    new URLSearchParams(window.location.search).get("dm_settings") === "1";

  const HOME_ENTRY_FILE = (() => {
    const file = window.location.pathname.split("/").pop() || "";
    if (/^[a-zA-Z0-9._-]+\.html?$/i.test(file)) {
      try { localStorage.setItem("homeEntryFile", file); } catch (e) {}
      return file;
    }
    try {
      const saved = localStorage.getItem("homeEntryFile");
      if (saved && /^[a-zA-Z0-9._-]+\.html?$/i.test(saved)) return saved;
    } catch (e) {}
    return "homepage.html";
  })();

  const PROTECTED_POST_SETTINGS_KEY = "protectedPostSettings";
  const PROTECTED_CARD_LOCKED_BG =
    "radial-gradient(circle at 16% 18%, rgba(98,247,255,0.22), transparent 45%), linear-gradient(145deg, rgba(8,14,24,0.96), rgba(4,8,14,0.98))";
  const PROTECTED_CARD_UNLOCKED_BG =
    "radial-gradient(circle at 14% 16%, rgba(141,255,123,0.18), transparent 42%), linear-gradient(145deg, rgba(8,18,22,0.93), rgba(6,12,17,0.95))";

  const protectedRawTextCache = new Map();
  const protectedUnlockCache = new Map();
  const protectedCoverCache = new Map();
  const protectedCoverUrls = new Set();
  const viewerWarmCache = new Map();

  let blackoutCtrl = null;
  let settingsPreviewTheme = null;
  let renderSeq = 0;

  // ===== Storage Helpers (Clean Single Source of Truth) =====
  function readJson(key, fallback) {
    return UI.readJsonStorage(localStorage, key, fallback);
  }

  function writeJson(key, val) {
    UI.writeJsonStorage(localStorage, key, val);
  }

  function loadFavorites() {
    const arr = readJson("favorites", []);
    return new Set(Array.isArray(arr) ? arr : []);
  }
  function saveFavorites(set) {
    writeJson("favorites", Array.from(set));
  }

  function loadPins() {
    const arr = readJson("pinned", []);
    return new Set(Array.isArray(arr) ? arr : []);
  }
  function savePins(set) {
    writeJson("pinned", Array.from(set));
  }
  function isPinned(id) {
    return loadPins().has(id);
  }

  function getBookmark(id) {
    return readJson(`bookmark:${id}`, null);
  }

  function loadCustomColors() {
    const val = readJson("customColors", { dark: {}, light: {} });
    return val && typeof val === "object" ? { dark: val.dark || {}, light: val.light || {} } : { dark: {}, light: {} };
  }
  function saveCustomColors(colors) {
    writeJson("customColors", colors);
  }

  function getColor(name, theme) {
    const custom = loadCustomColors();
    if (custom[theme] && custom[theme][name]) return custom[theme][name];
    return (window.DEFAULT_COLORS && window.DEFAULT_COLORS[theme] && window.DEFAULT_COLORS[theme][name]) || "";
  }

  function applyColors() {
    const theme = settingsPreviewTheme || document.body.dataset.theme || "dark";
    const darkPalette = (window.DEFAULT_COLORS && window.DEFAULT_COLORS.dark) || {};
    Object.keys(darkPalette).forEach((key) => {
      const val = getColor(key, theme);
      if (val) document.documentElement.style.setProperty(`--${key}`, val);
    });
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.body.dataset.theme = next;
    if (themeToggle) {
      themeToggle.textContent = next === "light" ? "🌙" : "☀️";
      themeToggle.title = next === "light" ? "Switch to dark mode" : "Switch to light mode";
      themeToggle.setAttribute("aria-pressed", String(next === "light"));
    }
    try { localStorage.setItem("homepageTheme", next); } catch (e) {}
    applyColors();
  }

  function loadFont() {
    const stored = readJson("homepageFont", null);
    if (stored && stored.family) return stored.family;
    return "'ShareTechMono', 'Share Tech Mono', monospace";
  }

  function applyFont(fontFamily) {
    let value = fontFamily || "'ShareTechMono', monospace";
    if (Array.isArray(window.FONTS)) {
      const found = window.FONTS.find((f) => f.name === value || f.family === value);
      if (found) value = found.family;
    }
    if (value && !value.includes(",")) {
      value = `'${value}', monospace`;
    }
    document.documentElement.style.setProperty("--font-family-main", value);
    document.body.style.fontFamily = value;
  }

  function saveFont(fontFamily) {
    writeJson("homepageFont", { family: fontFamily, fallback: "monospace" });
    applyFont(fontFamily);
  }

  function loadFontSizes() {
    return readJson("homepageFontSizes", { base: 14, header: 26, button: 12, card: 13 });
  }

  function applyFontSizes() {
    const sizes = loadFontSizes();
    const root = document.documentElement;
    root.style.setProperty("--base-font-size", `${sizes.base || 14}px`);
    root.style.setProperty("--header-font-size", `${sizes.header || 26}px`);
    root.style.setProperty("--button-font-size", `${sizes.button || 12}px`);
    root.style.setProperty("--card-font-size", `${sizes.card || 13}px`);
  }

  function loadSkipPreferences() {
    return readJson("skipPreferences", { skipAgeVerify: false, skipWelcome: false });
  }

  function saveSkipPreferences(prefs) {
    writeJson("skipPreferences", prefs);
  }

  function getProtectedPostSettings() {
    const raw = readJson(PROTECTED_POST_SETTINGS_KEY, null);
    return {
      showProtectedPosts: raw ? raw.showProtectedPosts === true : false,
      autoSavePasswords: raw ? raw.autoSavePasswords === true : false,
    };
  }

  function updateProtectedPostSettings(partial) {
    const next = { ...getProtectedPostSettings(), ...partial };
    writeJson(PROTECTED_POST_SETTINGS_KEY, next);
    return next;
  }

  // ===== Catalog Loading (file:// & http://) =====
  async function loadCatalog() {
    if (Array.isArray(window.REPORT_CATALOG)) {
      const normalized = normalizeCatalogEntries(window.REPORT_CATALOG);
      window.REPORT_CATALOG = normalized;
      return normalized;
    }
    try {
      const res = await fetch("database/catalog.json", { cache: "no-store" });
      if (!res.ok) throw new Error("Catalog fetch failed");
      const data = await res.json();
      return normalizeCatalogEntries(Array.isArray(data) ? data : []);
    } catch (e) {
      return [];
    }
  }

  // ===== Search / Filter / Sort =====
  function matchesSearch(story, query) {
    if (!query) return true;
    const norm = query.toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ").trim();
    if (!norm) return true;

    const tags = Array.isArray(story.tags) ? story.tags.map((t) => String(t).toLowerCase()) : [];
    const text = [story.title, story.description, story.id, ...tags].join(" ").toLowerCase();
    const orGroups = norm.split("|").map((g) => g.trim()).filter(Boolean);

    return orGroups.some((group) => {
      const terms = group.split(" ").filter(Boolean);
      let hasReq = false;
      let hasOpt = false;
      let reqOk = true;
      let excOk = true;
      let optOk = false;

      for (const term of terms) {
        if (term.startsWith("+")) {
          hasReq = true;
          const t = term.slice(1);
          if (t && !tags.includes(t) && !text.includes(t)) reqOk = false;
        } else if (term.startsWith("-")) {
          const t = term.slice(1);
          if (t && (tags.includes(t) || text.includes(t))) excOk = false;
        } else {
          hasOpt = true;
          if (tags.includes(term) || text.includes(term)) optOk = true;
        }
      }
      return reqOk && excOk && (!hasOpt || optOk || hasReq);
    });
  }

  function filterStories(list, favorites, pins, query) {
    const protSettings = getProtectedPostSettings();
    return list.filter((story) => {
      if (story.storyProtected === true && !protSettings.showProtectedPosts) return false;
      if (!matchesSearch(story, query)) return false;

      if (window.activeFilter === "favorites") return favorites.has(story.id);
      if (window.activeFilter === "bookmarks") return pins.has(story.id);
      if (window.activeFilter === "gif" || window.activeFilter === "video" || window.activeFilter === "audio") {
        const profile = Media.resolveStoryMediaProfile(story);
        if (window.activeFilter === "gif") return profile.hasGif;
        if (window.activeFilter === "video") return profile.hasVideo;
        if (window.activeFilter === "audio") return profile.hasAudio;
      }
      return true;
    });
  }

  function storyTitle(story, idx = 0) {
    if (story.title) return story.title;
    if (story.reportNumber) return `The Report #${story.reportNumber}`;
    return `The Report #${idx + 1}`;
  }

  function sortByDisplayOrder(list) {
    return list
      .map((story, idx) => ({
        story,
        idx,
        order: Number.isFinite(story.displayOrder) ? story.displayOrder : null,
      }))
      .sort((a, b) => {
        if (a.order !== null && b.order !== null) return a.order - b.order;
        if (a.order !== null) return -1;
        if (b.order !== null) return 1;
        return a.idx - b.idx;
      })
      .map((x) => x.story);
  }

  function sortStories(list, favorites, pins) {
    const out = list.slice();
    if (window.activeSort === "title") {
      const dir = window.sortDirection === "desc" ? -1 : 1;
      out.sort((a, b) => storyTitle(a).localeCompare(storyTitle(b)) * dir);
    } else if (window.activeSort === "recent") {
      out.sort((a, b) => {
        const ab = getBookmark(a.id);
        const bb = getBookmark(b.id);
        const at = ab?.timestamp ? Date.parse(ab.timestamp) : Date.parse(a.updatedAt || a.createdAt || 0);
        const bt = bb?.timestamp ? Date.parse(bb.timestamp) : Date.parse(b.updatedAt || b.createdAt || 0);
        return (bt || 0) - (at || 0);
      });
    } else if (window.activeSort === "priority") {
      const rank = (s) => {
        const f = favorites.has(s.id);
        const p = pins.has(s.id);
        if (f && p) return 0;
        if (f) return 1;
        if (p) return 2;
        return 3;
      };
      out.sort((a, b) => {
        const d = rank(a) - rank(b);
        if (d !== 0) return d;
        const ab = getBookmark(a.id);
        const bb = getBookmark(b.id);
        if (Boolean(ab) !== Boolean(bb)) return ab ? -1 : 1;
        const at = ab ? Date.parse(ab.timestamp) : Date.parse(a.createdAt || 0);
        const bt = bb ? Date.parse(bb.timestamp) : Date.parse(b.createdAt || 0);
        return (bt || 0) - (at || 0);
      });
      if (window.sortDirection === "desc") out.reverse();
    }
    return out;
  }

  // ===== Thumbnail & Cover Resolution =====
  function resolveCoverAsset(story) {
    const cm = story.coverMedia && typeof story.coverMedia === "object" ? story.coverMedia : null;
    const cmPath = cm && cm.path ? normalizeCatalogPath(cm.path) : "";
    const fbPath = story.cover ? normalizeCatalogPath(story.cover) : "";
    const path = fbPath || cmPath;
    if (path) {
      return {
        path,
        type: Media.detectCoverAssetType(path, cm ? cm.type : ""),
        ext: Media.getFileExtension(path),
      };
    }
    const items = Media.collectStoryMedia(story);
    if (items.length > 0) {
      return { path: items[0].src, type: items[0].type, ext: items[0].ext };
    }
    return null;
  }

  function resolveCoverPosition(story, layout) {
    const mode = ["list", "compact", "spotlight"].includes(layout) ? layout : "grid";
    if (story.coverPositions && typeof story.coverPositions === "object") {
      if (story.coverPositions[mode]) return story.coverPositions[mode];
      if (story.coverPositions.grid) return story.coverPositions.grid;
    }
    return story.coverPosition || "center";
  }

  const thumbObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        observer.unobserve(card);
        const path = card.dataset.pendingThumbPath;
        if (!path) return;
        delete card.dataset.pendingThumbPath;
        const type = card.dataset.pendingThumbType || "image";
        const ext = card.dataset.pendingThumbExt || "";
        const title = card.dataset.storyTitle || "";
        const pos = card.dataset.coverPos || "center";
        const host = card.querySelector(".card-media");
        if (!host) return;

        Media.buildCardThumbnail({ path, type, ext, title }).then((res) => {
          if (!card.isConnected) return;
          card.classList.remove("thumb-loading");
          if (res && Media.applyThumbResultToHost(host, res, pos)) {
            card.classList.add("thumb-loaded");
          }
        });
      });
    },
    { rootMargin: "240px 0px", threshold: 0.01 },
  );

  function warmFirstViewerMedia(story) {
    if (!story || story.storyProtected === true) return;
    const items = Media.collectStoryMedia(story);
    if (items.length === 0) return;
    const first = items[0];
    if (!first.src || viewerWarmCache.has(first.src)) return;
    viewerWarmCache.set(first.src, true);
    if (first.type === "image" && first.ext !== "jxl") {
      const img = new Image();
      img.decoding = "async";
      img.src = first.src;
    }
  }

  // ===== Protected Story Helpers =====
  function buildViewerUrl(storyId, unlockToken = "") {
    const q = new URLSearchParams({
      story: storyId,
      from: HOME_ENTRY_FILE,
      home: HOME_ENTRY_FILE,
    });
    if (unlockToken) q.set(UI.UNLOCK_TICKET_PARAM, unlockToken);
    return `view/viewer.html?${q.toString()}`;
  }

  async function verifyProtectedPassword(story, password) {
    let raw = protectedRawTextCache.get(story.id) || "";
    if (!raw) {
      raw = story.storyText || (story.story ? await UI.fetchTextWithFallback(normalizeCatalogPath(story.story), "Story file missing.") : "");
      if (raw) protectedRawTextCache.set(story.id, raw);
    }
    if (!raw || !parseEncryptedPayload(raw)) throw new Error("Invalid encrypted story.");
    await decryptPayloadToBytes(raw, password);
    return password;
  }

  async function resolveProtectedCoverUrl(story, coverAsset, password) {
    const key = `${story.id}|${coverAsset.path}`;
    if (protectedCoverCache.has(key)) return protectedCoverCache.get(key);
    try {
      const map = story.protectedMediaPayloads || {};
      let raw = map[coverAsset.path] || "";
      if (!raw && window.location.protocol !== "file:") {
        raw = await UI.fetchTextWithFallback(coverAsset.path, "Missing cover");
      }
      if (!raw || !parseEncryptedPayload(raw)) return coverAsset.path;
      const dec = await decryptPayloadToBytes(raw, password);
      const mime = dec.mime || Media.inferMimeTypeFromPath(coverAsset.path, coverAsset.type);
      const blob = new Blob([dec.bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      protectedCoverUrls.add(url);
      protectedCoverCache.set(key, url);
      return url;
    } catch (e) {
      return "";
    }
  }

  // ===== Unlock Modal =====
  const unlockModal = {
    overlay: document.getElementById("unlock-overlay"),
    modal: document.getElementById("unlock-modal"),
    message: document.getElementById("unlock-message"),
    password: document.getElementById("unlock-password"),
    savePw: document.getElementById("unlock-save-password"),
    hint: document.getElementById("unlock-hint"),
    feedback: document.getElementById("unlock-feedback"),
    cancel: document.getElementById("unlock-cancel"),
    submit: document.getElementById("unlock-submit"),
    story: null,
    busy: false,
  };

  function isUnlockModalOpen() {
    return Boolean(unlockModal.overlay && !unlockModal.overlay.hidden);
  }
  window.isUnlockModalOpen = isUnlockModalOpen;

  function closeUnlockModal() {
    if (!unlockModal.overlay) return;
    unlockModal.overlay.hidden = true;
    unlockModal.story = null;
    unlockModal.busy = false;
    if (unlockModal.feedback) {
      unlockModal.feedback.textContent = "";
      unlockModal.feedback.classList.remove("is-error");
    }
  }

  function openProtectedUnlockModal(story) {
    if (!unlockModal.overlay || !story) return;
    unlockModal.story = story;
    const prot = getProtectedPostSettings();
    const remembered = UI.getSavedPassword(story.id);
    if (unlockModal.message) unlockModal.message.textContent = `Enter password to open ${story.id}.`;
    if (unlockModal.password) unlockModal.password.value = remembered;
    if (unlockModal.savePw) {
      unlockModal.savePw.checked = prot.autoSavePasswords || Boolean(remembered);
      unlockModal.savePw.disabled = prot.autoSavePasswords;
    }
    if (unlockModal.hint) {
      unlockModal.hint.textContent = prot.autoSavePasswords
        ? "Auto-save is enabled in Settings."
        : "Check Remember to save password locally.";
    }
    if (unlockModal.feedback) {
      unlockModal.feedback.textContent = "";
      unlockModal.feedback.classList.remove("is-error");
    }
    unlockModal.overlay.hidden = false;
    requestAnimationFrame(() => unlockModal.password && unlockModal.password.focus());
  }

  async function submitUnlockModal() {
    if (unlockModal.busy || !unlockModal.story || !unlockModal.password) return;
    const pw = unlockModal.password.value.trim();
    if (!pw) {
      unlockModal.feedback.textContent = "Password is required.";
      unlockModal.feedback.classList.add("is-error");
      return;
    }
    unlockModal.busy = true;
    unlockModal.submit.disabled = true;
    unlockModal.submit.textContent = "Checking...";
    try {
      await verifyProtectedPassword(unlockModal.story, pw);
      protectedUnlockCache.set(unlockModal.story.id, pw);
      UI.saveSessionPassword(unlockModal.story.id, pw);
      const prot = getProtectedPostSettings();
      if (prot.autoSavePasswords || (unlockModal.savePw && unlockModal.savePw.checked)) {
        UI.saveLocalPassword(unlockModal.story.id, pw);
      }
      const token = UI.createUnlockTicket(unlockModal.story.id, pw);
      const targetUrl = buildViewerUrl(unlockModal.story.id, token);
      closeUnlockModal();
      window.location.href = targetUrl;
    } catch (e) {
      unlockModal.feedback.textContent = "Incorrect password.";
      unlockModal.feedback.classList.add("is-error");
      unlockModal.password.value = "";
      unlockModal.password.focus();
    } finally {
      unlockModal.busy = false;
      unlockModal.submit.disabled = false;
      unlockModal.submit.textContent = "Unlock";
    }
  }

  if (unlockModal.submit) unlockModal.submit.addEventListener("click", submitUnlockModal);
  if (unlockModal.cancel) unlockModal.cancel.addEventListener("click", closeUnlockModal);
  if (unlockModal.overlay) {
    unlockModal.overlay.addEventListener("click", (e) => {
      if (e.target === unlockModal.overlay && !unlockModal.busy) closeUnlockModal();
    });
  }
  if (unlockModal.password) {
    unlockModal.password.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); submitUnlockModal(); }
      else if (e.key === "Escape") closeUnlockModal();
    });
  }

  // ===== Card Creation & Rendering =====
  function createStoryCard(story, index, favorites, pins) {
    const card = document.createElement("a");
    card.className = "story-card";
    card.href = buildViewerUrl(story.id);
    card.dataset.storyId = story.id;
    const isProtected = story.storyProtected === true;
    card.dataset.protected = isProtected ? "1" : "0";
    card.dataset.pinned = pins.has(story.id) ? "1" : "0";
    card.dataset.favorite = favorites.has(story.id) ? "1" : "0";

    const mediaHost = document.createElement("div");
    mediaHost.className = "card-media";
    card.appendChild(mediaHost);

    const coverAsset = resolveCoverAsset(story);
    const mediaProfile = Media.resolveStoryMediaProfile(story);
    const coverPos = resolveCoverPosition(story, window.activeLayout);
    card.dataset.coverPos = coverPos;
    card.dataset.storyTitle = storyTitle(story, index);

    if (isProtected) {
      card.classList.add("story-protected", "story-locked");
      mediaHost.style.background = PROTECTED_CARD_LOCKED_BG;
    } else if (coverAsset) {
      card.classList.add("thumb-loading");
      card.dataset.pendingThumbPath = coverAsset.path;
      card.dataset.pendingThumbType = coverAsset.type;
      card.dataset.pendingThumbExt = coverAsset.ext;
      thumbObserver.observe(card);
    }

    card.addEventListener("pointerenter", () => warmFirstViewerMedia(story), { passive: true });
    card.addEventListener("focus", () => warmFirstViewerMedia(story));

    // Action buttons
    const favBtn = document.createElement("button");
    favBtn.className = `favorite-btn${favorites.has(story.id) ? " active" : ""}`;
    favBtn.type = "button";
    favBtn.textContent = "⭐";
    favBtn.title = "Favorite";
    favBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const favs = loadFavorites();
      if (favs.has(story.id)) favs.delete(story.id);
      else favs.add(story.id);
      saveFavorites(favs);
      updateStoryCardActionState(story.id, { favorite: favs.has(story.id) });
    });

    const pinBtn = document.createElement("button");
    pinBtn.className = `bookmark-btn pin-btn${pins.has(story.id) ? " active" : ""}`;
    pinBtn.type = "button";
    pinBtn.textContent = "📌";
    pinBtn.title = pins.has(story.id) ? "Unpin" : "Pin";
    pinBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const curPins = loadPins();
      if (curPins.has(story.id)) curPins.delete(story.id);
      else curPins.add(story.id);
      savePins(curPins);
      updateStoryCardActionState(story.id, { pinned: curPins.has(story.id) });
    });

    const content = document.createElement("div");
    content.className = "card-content";

    const badges = document.createElement("div");
    badges.className = "card-badges";

    let lockBadge = null;
    if (isProtected) {
      lockBadge = document.createElement("span");
      lockBadge.className = "badge lock-state-badge locked-badge";
      lockBadge.textContent = "Locked";
      badges.appendChild(lockBadge);
    }

    if (!getBookmark(story.id)) {
      const nb = document.createElement("span");
      nb.className = "badge new-badge";
      nb.textContent = "New";
      badges.appendChild(nb);
    }

    if (mediaProfile.hasVideo || mediaProfile.hasAudio || mediaProfile.hasGif || mediaProfile.hasJxl || mediaProfile.hasSvg) {
      const mb = document.createElement("span");
      if (mediaProfile.hasVideo) {
        mb.className = "badge media-badge video-badge";
        mb.textContent = mediaProfile.videoExt || "VIDEO";
      } else if (mediaProfile.hasAudio) {
        mb.className = "badge media-badge audio-badge";
        mb.textContent = mediaProfile.audioExt || "AUDIO";
      } else if (mediaProfile.hasGif) {
        mb.className = "badge media-badge gif-badge";
        mb.textContent = "GIF";
      } else if (mediaProfile.hasJxl) {
        mb.className = "badge media-badge";
        mb.textContent = "JXL";
      } else {
        mb.className = "badge media-badge";
        mb.textContent = "SVG";
      }
      badges.appendChild(mb);
    }

    if (badges.childElementCount > 0) content.appendChild(badges);

    const titleEl = document.createElement("h2");
    titleEl.className = "card-title";
    const descEl = document.createElement("p");
    descEl.className = "card-desc";
    const tagRow = document.createElement("div");
    tagRow.className = "tag-row";

    const tags = Array.isArray(story.tags) ? story.tags : [];

    function showUnlocked() {
      titleEl.textContent = storyTitle(story, index);
      descEl.textContent = story.description || story.id;
      tagRow.innerHTML = "";
      if (tags.length === 0) {
        tagRow.hidden = true;
      } else {
        tagRow.hidden = false;
        tags.forEach((tag) => {
          const pill = document.createElement("button");
          pill.className = "tag";
          pill.type = "button";
          pill.textContent = tag;
          pill.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const cur = searchInput.value.trim();
            const parts = cur.split(",").map((x) => x.trim()).filter(Boolean);
            if (!parts.includes(tag)) {
              searchInput.value = cur ? `${cur}, ${tag}` : tag;
              saveFilterState();
              render();
            }
          });
          tagRow.appendChild(pill);
        });
      }
    }

    function showLocked() {
      titleEl.textContent = `🔒 Report #${story.reportNumber || index + 1} Encrypted`;
      descEl.textContent = "Message is encrypted, password required to unlock";
      tagRow.innerHTML = "";
      tagRow.hidden = false;
      const count = Math.max(1, Math.min(tags.length, 4));
      for (let i = 0; i < count; i += 1) {
        const lockPill = document.createElement("span");
        lockPill.className = "tag locked-tag";
        lockPill.textContent = "🔒";
        tagRow.appendChild(lockPill);
      }
    }

    if (isProtected) {
      showLocked();
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        e.preventDefault();
        openProtectedUnlockModal(story);
      });
      const remembered = UI.getSavedPassword(story.id);
      if (remembered) {
        verifyProtectedPassword(story, remembered)
          .then(async () => {
            if (!card.isConnected) return;
            card.classList.remove("story-locked");
            card.classList.add("story-unlocked");
            if (lockBadge) {
              lockBadge.classList.remove("locked-badge");
              lockBadge.classList.add("unlocked-badge");
              lockBadge.textContent = "Unlocked";
            }
            showUnlocked();
            if (coverAsset) {
              const url = await resolveProtectedCoverUrl(story, coverAsset, remembered);
              if (url && card.isConnected) {
                const res = await Media.buildCardThumbnail({ path: url, type: coverAsset.type, ext: coverAsset.ext, title: story.title });
                if (res) {
                  Media.applyThumbResultToHost(mediaHost, res, coverPos);
                  card.classList.add("thumb-loaded");
                }
              }
            } else {
              mediaHost.style.background = PROTECTED_CARD_UNLOCKED_BG;
            }
          })
          .catch(() => {});
      }
    } else {
      showUnlocked();
    }

    content.appendChild(titleEl);
    content.appendChild(descEl);
    content.appendChild(tagRow);
    card.appendChild(favBtn);
    card.appendChild(pinBtn);
    card.appendChild(content);
    return card;
  }

  function render() {
    const seq = ++renderSeq;
    const favorites = loadFavorites();
    const pins = loadPins();
    const query = searchInput ? searchInput.value.trim() : "";
    const filtered = filterStories(window.stories, favorites, pins, query);
    const finalStories = sortStories(filtered, favorites, pins);

    writeJson("filteredStorySequence", finalStories.map((s) => s.id));
    grid.innerHTML = "";

    if (finalStories.length === 0) {
      emptyState.hidden = false;
      emptyState.style.display = "block";
      return;
    }

    emptyState.hidden = true;
    emptyState.style.display = "none";

    const CHUNK = 32;
    if (finalStories.length <= CHUNK) {
      const frag = document.createDocumentFragment();
      finalStories.forEach((story, idx) => frag.appendChild(createStoryCard(story, idx, favorites, pins)));
      grid.appendChild(frag);
      return;
    }

    let cursor = 0;
    function step() {
      if (seq !== renderSeq) return;
      const frag = document.createDocumentFragment();
      const end = Math.min(cursor + CHUNK, finalStories.length);
      for (; cursor < end; cursor += 1) {
        frag.appendChild(createStoryCard(finalStories[cursor], cursor, favorites, pins));
      }
      grid.appendChild(frag);
      if (cursor < finalStories.length) requestAnimationFrame(step);
    }
    step();
  }

  function updateStoryCardActionState(storyId, state = {}) {
    const card = grid.querySelector(`.story-card[data-story-id="${CSS.escape(storyId)}"]`);
    if (!card) return;
    let removed = false;
    if ("pinned" in state) {
      const p = Boolean(state.pinned);
      card.dataset.pinned = p ? "1" : "0";
      const btn = card.querySelector(".pin-btn");
      if (btn) btn.classList.toggle("active", p);
      if (window.activeFilter === "bookmarks" && !p) {
        card.remove();
        removed = true;
      }
    }
    if (!removed && "favorite" in state) {
      const f = Boolean(state.favorite);
      card.dataset.favorite = f ? "1" : "0";
      const btn = card.querySelector(".favorite-btn");
      if (btn) btn.classList.toggle("active", f);
      if (window.activeFilter === "favorites" && !f) {
        card.remove();
        removed = true;
      }
    }
    if (!removed && window.activeSort === "priority") {
      render();
    } else if (removed && !grid.querySelector(".story-card")) {
      emptyState.hidden = false;
      emptyState.style.display = "block";
    }
    if (window.KeyboardNavigation) window.KeyboardNavigation.updateElements();
  }

  function saveFilterState() {
    writeJson("homepageState", {
      filter: window.activeFilter,
      search: searchInput ? searchInput.value.trim() : "",
      layout: window.activeLayout,
      sort: window.activeSort,
      sortDirection: window.sortDirection,
    });
  }

  // Zero-lag layout switching: updates CSS attribute & cover position without re-rendering DOM!
  function applyLayout(layout) {
    const mode = ["grid", "list", "compact", "spotlight"].includes(layout) ? layout : "grid";
    window.activeLayout = mode;
    grid.dataset.layout = mode;
    layoutButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.layout === mode));
    try { localStorage.setItem("homepageLayout", mode); } catch (e) {}

    // Update existing card thumbnail focal positions immediately
    const byId = new Map(window.stories.map((s) => [s.id, s]));
    grid.querySelectorAll(".story-card").forEach((card) => {
      const s = byId.get(card.dataset.storyId);
      if (!s) return;
      const pos = resolveCoverPosition(s, mode);
      card.dataset.coverPos = pos;
      const thumb = card.querySelector(".card-thumb");
      if (thumb) thumb.style.objectPosition = pos;
    });
  }

  function applySortPreference(sortData) {
    const type = sortData && sortData.type ? sortData.type : "default";
    const dir = sortData && sortData.direction ? sortData.direction : "asc";
    window.activeSort = type;
    window.sortDirection = dir;
    window.titleSortDirection = dir;

    sortButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.sort === type);
      if (btn.dataset.sort === "title") {
        btn.textContent = type === "title" ? (dir === "asc" ? "Title A-Z" : "Title Z-A") : "Title";
      } else if (btn.dataset.sort === "priority") {
        btn.textContent = type === "priority" ? (dir === "asc" ? "Priority ↓" : "Priority ↑") : "Priority";
      }
    });
  }

  // ===== Settings Panel: Fonts, Colors, Data, Export/Import, Resets =====
  function renderFontsDropdown() {
    const select = document.getElementById("font-select");
    if (!select) return;
    select.innerHTML = "";
    (window.FONTS || []).forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.family;
      opt.textContent = f.name;
      select.appendChild(opt);
    });
    const cur = loadFont();
    const match = Array.from(select.options).find((o) => o.value === cur || o.textContent === cur);
    if (match) select.value = match.value;
    select.onchange = () => saveFont(select.value);

    const customInput = document.getElementById("custom-font");
    if (customInput) {
      customInput.onchange = () => {
        if (customInput.value.trim()) saveFont(customInput.value.trim());
      };
    }
  }

  function initFontSizeControls() {
    const sizes = loadFontSizes();
    const bindings = [
      ["base-font-size", "base"],
      ["header-font-size", "header"],
      ["button-font-size", "button"],
      ["card-font-size", "card"],
    ];
    bindings.forEach(([id, key]) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.value = sizes[key] || input.value;
      const valEl = input.parentElement && input.parentElement.querySelector(".range-value");
      if (valEl) valEl.textContent = `${input.value}px`;
      input.oninput = () => {
        const next = loadFontSizes();
        next[key] = parseInt(input.value, 10);
        writeJson("homepageFontSizes", next);
        if (valEl) valEl.textContent = `${input.value}px`;
        applyFontSizes();
      };
    });
  }

  function toHex6(color) {
    if (!color) return "#000000";
    if (/^#[0-9a-f]{6}$/i.test(color)) return color;
    const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (m) {
      return (
        "#" +
        [m[1], m[2], m[3]]
          .map((n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, "0"))
          .join("")
      );
    }
    return "#62f7ff";
  }

  function renderColorGrids() {
    ["dark", "light"].forEach((theme) => {
      const target = document.getElementById(`color-grid-${theme}`);
      if (!target || !window.DEFAULT_COLORS) return;
      target.innerHTML = "";
      Object.keys(window.DEFAULT_COLORS[theme]).forEach((name) => {
        const current = getColor(name, theme);
        if (current.includes("gradient")) return; // keep swatch clean for solid/rgba vars
        const row = document.createElement("label");
        row.className = "color-item";
        const meta = (window.COLOR_DESCRIPTIONS && window.COLOR_DESCRIPTIONS[name]) || { desc: name };
        const text = document.createElement("span");
        text.textContent = meta.desc || name;
        const input = document.createElement("input");
        input.type = "color";
        input.value = toHex6(current);
        input.addEventListener("focus", () => {
          settingsPreviewTheme = theme;
          applyTheme(theme);
        });
        input.addEventListener("input", () => {
          const all = loadCustomColors();
          if (!all[theme]) all[theme] = {};
          all[theme][name] = input.value;
          saveCustomColors(all);
          settingsPreviewTheme = theme;
          applyColors();
        });
        row.appendChild(text);
        row.appendChild(input);
        target.appendChild(row);
      });
    });
  }

  function initDataTabControls() {
    const skipAge = document.getElementById("skip-age-verify");
    const skipWelcome = document.getElementById("skip-welcome");
    const showProt = document.getElementById("show-protected-posts");
    const autoSavePw = document.getElementById("auto-save-protected-passwords");

    const prefs = loadSkipPreferences();
    if (skipAge) {
      skipAge.checked = prefs.skipAgeVerify === true;
      skipAge.onchange = () => saveSkipPreferences({ ...loadSkipPreferences(), skipAgeVerify: skipAge.checked });
    }
    if (skipWelcome) {
      skipWelcome.checked = prefs.skipWelcome === true;
      skipWelcome.onchange = () => saveSkipPreferences({ ...loadSkipPreferences(), skipWelcome: skipWelcome.checked });
    }

    const prot = getProtectedPostSettings();
    if (showProt) {
      showProt.checked = prot.showProtectedPosts;
      showProt.onchange = () => {
        updateProtectedPostSettings({ showProtectedPosts: showProt.checked });
        render();
      };
    }
    if (autoSavePw) {
      autoSavePw.checked = prot.autoSavePasswords;
      autoSavePw.onchange = () => updateProtectedPostSettings({ autoSavePasswords: autoSavePw.checked });
    }

    const exportBtn = document.getElementById("db-export-btn");
    if (exportBtn) {
      exportBtn.onclick = () => {
        const dump = {};
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          if (k) dump[k] = localStorage.getItem(k);
        }
        const blob = new Blob([JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), storage: dump }, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `xedryk-archive-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        UI.showNotification("Backup exported!");
      };
    }

    const importInput = document.getElementById("db-import-input");
    const importStatus = document.getElementById("db-import-status");
    if (importInput) {
      importInput.onchange = async () => {
        const file = importInput.files && importInput.files[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          if (parsed && parsed.storage && typeof parsed.storage === "object") {
            Object.entries(parsed.storage).forEach(([k, v]) => localStorage.setItem(k, String(v)));
          } else if (parsed && window.DATABASE_SETTINGS && window.DATABASE_SETTINGS.validateStructure(parsed)) {
            window.DATABASE_SETTINGS.import(JSON.stringify(parsed), true);
          } else {
            throw new Error("Unsupported backup format");
          }
          if (importStatus) importStatus.textContent = "Imported! Reloading...";
          setTimeout(() => location.reload(), 400);
        } catch (err) {
          if (importStatus) importStatus.textContent = `Import failed: ${err.message}`;
        }
      };
    }

    // Reset actions
    const confirmOverlay = document.getElementById("confirm-overlay");
    const confirmTitle = document.getElementById("confirm-title");
    const confirmMsg = document.getElementById("confirm-message");
    const confirmOk = document.getElementById("confirm-ok");
    const confirmCancel = document.getElementById("confirm-cancel");
    let pendingReset = null;

    const resetLabels = {
      "pin-favorite": ["Reset Pin + Favorite", "Remove all pinned and favorited reports?"],
      pin: ["Reset Pin Only", "Remove all pinned reports?"],
      favorite: ["Reset Favorite Only", "Remove all favorited reports?"],
      reading: ["Reset Reading Status", "Remove all pins, favorites, and reading timestamps?"],
      settings: ["Reset All Settings", "Reset fonts, colors, keybinds, and preferences to defaults?"],
    };

    document.querySelectorAll(".reset-btn[data-reset]").forEach((btn) => {
      btn.onclick = () => {
        pendingReset = btn.dataset.reset;
        const info = resetLabels[pendingReset] || ["Confirm Reset", "Proceed?"];
        if (confirmTitle) confirmTitle.textContent = info[0];
        if (confirmMsg) confirmMsg.textContent = info[1];
        if (confirmOverlay) confirmOverlay.hidden = false;
      };
    });

    if (confirmCancel) confirmCancel.onclick = () => { if (confirmOverlay) confirmOverlay.hidden = true; pendingReset = null; };
    if (confirmOk) {
      confirmOk.onclick = () => {
        if (!pendingReset) return;
        if (pendingReset === "pin-favorite") {
          localStorage.removeItem("pinned");
          localStorage.removeItem("favorites");
        } else if (pendingReset === "pin") {
          localStorage.removeItem("pinned");
        } else if (pendingReset === "favorite") {
          localStorage.removeItem("favorites");
        } else if (pendingReset === "reading") {
          localStorage.removeItem("pinned");
          localStorage.removeItem("favorites");
          Object.keys(localStorage).forEach((k) => {
            if (k.startsWith("bookmark:")) localStorage.removeItem(k);
          });
        } else if (pendingReset === "settings") {
          localStorage.removeItem("customColors");
          localStorage.removeItem("homepageTheme");
          localStorage.removeItem("homepageFont");
          localStorage.removeItem("homepageFontSizes");
          localStorage.removeItem("skipPreferences");
          localStorage.removeItem("homepageKeybinds");
          localStorage.removeItem("panelSettings");
          location.reload();
          return;
        }
        if (confirmOverlay) confirmOverlay.hidden = true;
        pendingReset = null;
        render();
        UI.showNotification("Reset complete.");
      };
    }
  }

  function openSettings() {
    if (!settingsPanel) return;
    settingsPanel.hidden = false;
    renderFontsDropdown();
    initFontSizeControls();
    renderColorGrids();
    initDataTabControls();
    UI.initDraggablePanel(settingsPanel, "panelSettings", () => DM_SETTINGS_EMBED);
    if (window.KeybindManager) window.KeybindManager.renderKeybindList();
  }

  function closeSettings() {
    if (!settingsPanel) return;
    settingsPanel.hidden = true;
    settingsPreviewTheme = null;
    applyTheme(localStorage.getItem("homepageTheme") || "dark");
  }

  function closeHelpModal() {
    if (!helpModal) return;
    helpModal.classList.remove("is-open");
    helpModal.setAttribute("aria-hidden", "true");
  }

  function updateBlackoutResumeText() {
    if (!blackoutCtrl) return;
    const key = window.KeybindManager ? window.KeybindManager.getKeyFor("blackout") : "space";
    const label = window.KeybindManager ? window.KeybindManager.formatKeyDisplay(key) : "Spacebar";
    blackoutCtrl.setResumeKeyLabel(label.toLowerCase() === "spacebar" ? "spacebar" : label);
  }

  // Export functions expected by homepage-keyboard.js
  window.loadFavorites = loadFavorites;
  window.saveFavorites = saveFavorites;
  window.loadPins = loadPins;
  window.savePins = savePins;
  window.isPinned = isPinned;
  window.render = render;
  window.applyLayout = applyLayout;
  window.applyTheme = applyTheme;
  window.saveFilterState = saveFilterState;
  window.updateStoryCardActionState = updateStoryCardActionState;
  window.openSettings = openSettings;
  window.closeSettings = closeSettings;
  window.closeHelpModal = closeHelpModal;
  window.updateBlackoutResumeText = updateBlackoutResumeText;

  // ===== Settings Panel Tabs & Reset Buttons =====
  if (settingsPanel) {
    settingsPanel.querySelectorAll(".settings-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        settingsPanel.querySelectorAll(".settings-tabs .tab-btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        settingsPanel.querySelectorAll(".tab-panel").forEach((p) => {
          const active = p.dataset.tabPanel === tab;
          p.classList.toggle("active", active);
          p.hidden = !active;
        });
      });
    });
  }

  const resetFontsBtn = document.getElementById("reset-fonts");
  if (resetFontsBtn) {
    resetFontsBtn.addEventListener("click", () => {
      localStorage.removeItem("homepageFont");
      localStorage.removeItem("homepageFontSizes");
      applyFont(loadFont());
      applyFontSizes();
      renderFontsDropdown();
      initFontSizeControls();
      UI.showNotification("Fonts reset to default.");
    });
  }

  const resetColorsBtn = document.getElementById("reset-colors");
  if (resetColorsBtn) {
    resetColorsBtn.addEventListener("click", () => {
      localStorage.removeItem("customColors");
      settingsPreviewTheme = null;
      applyColors();
      renderColorGrids();
      UI.showNotification("Colors reset to default.");
    });
  }

  // ===== Event Listeners =====
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      applyTheme(document.body.dataset.theme === "light" ? "dark" : "light");
    });
  }
  if (settingsBtn) settingsBtn.addEventListener("click", () => (settingsPanel.hidden ? openSettings() : closeSettings()));
  if (settingsClose) settingsClose.addEventListener("click", closeSettings);

  if (helpBtn && helpModal) {
    helpBtn.addEventListener("click", () => {
      if (window.KeybindManager) window.KeybindManager.renderHelpShortcuts();
      helpModal.classList.add("is-open");
      helpModal.setAttribute("aria-hidden", "false");
    });
  }
  if (helpClose) helpClose.addEventListener("click", closeHelpModal);
  if (helpModal) {
    helpModal.addEventListener("click", (e) => {
      if (e.target === helpModal) closeHelpModal();
    });
    helpModal.querySelectorAll(".modal-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        helpModal.querySelectorAll(".modal-tab").forEach((t) => t.classList.remove("active"));
        helpModal.querySelectorAll(".modal-tab-content").forEach((c) => c.classList.remove("active"));
        tab.classList.add("active");
        const content = helpModal.querySelector(`.modal-tab-content[data-content="${tab.dataset.tab}"]`);
        if (content) content.classList.add("active");
        if (tab.dataset.tab === "secret" && window.SecretStats) {
          window.SecretStats.updateDisplay();
        }
      });
    });
  }

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      window.activeFilter = btn.dataset.filter || "all";
      saveFilterState();
      render();
    });
  });

  layoutButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyLayout(btn.dataset.layout);
      saveFilterState();
    });
  });

  sortButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const sortType = btn.dataset.sort;
      if (window.activeSort === sortType && (sortType === "title" || sortType === "priority")) {
        window.sortDirection = window.sortDirection === "asc" ? "desc" : "asc";
      } else {
        window.sortDirection = "asc";
      }
      applySortPreference({ type: sortType, direction: window.sortDirection });
      saveFilterState();
      render();
    });
  });

  if (searchInput) {
    let searchTimer = null;
    searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        saveFilterState();
        render();
      }, 60);
    });
  }

  // ===== Data Manager Embed Snapshot =====
  if (DM_SETTINGS_EMBED) {
    window.addEventListener("message", (event) => {
      const payload = event && event.data;
      if (!payload || payload.type !== "requestHomepageSettingsSnapshot" || window.parent === window) return;
      const sizes = loadFontSizes();
      const prefs = loadSkipPreferences();
      const prot = getProtectedPostSettings();
      window.parent.postMessage(
        {
          type: "homepageSettingsSnapshot",
          token: payload.token || undefined,
          settings: {
            theme: document.body.dataset.theme === "light" ? "light" : "dark",
            fontFamily: loadFont(),
            fontSize: sizes.base || 14,
            headerSize: sizes.header || 26,
            buttonFontSize: sizes.button || 12,
            cardFontSize: sizes.card || 13,
            skipAgeVerify: prefs.skipAgeVerify === true,
            skipWelcome: prefs.skipWelcome === true,
            showProtectedPosts: prot.showProtectedPosts,
            autoSaveProtectedPasswords: prot.autoSavePasswords,
            keybinds: window.KeybindManager ? window.KeybindManager.customKeybinds : {},
            customColors: loadCustomColors(),
          },
        },
        "*",
      );
    });
  }

  // ===== Startup (Instant, Zero Artificial Delays) =====
  function maybeShowWelcome() {
    const prefs = loadSkipPreferences();
    if (prefs.skipWelcome || sessionStorage.getItem("welcomeShown") === "true") return;
    const welcome = document.getElementById("welcome-overlay");
    const okBtn = document.getElementById("welcome-ok");
    if (!welcome) return;
    welcome.hidden = false;
    if (okBtn) {
      okBtn.onclick = () => {
        welcome.hidden = true;
        sessionStorage.setItem("welcomeShown", "true");
      };
    }
  }

  async function bootGallery() {
    const loader = document.getElementById("loader-overlay");
    if (loader) loader.hidden = true;
    const page = document.querySelector(".page");
    if (page) page.hidden = false;
    document.body.classList.remove("no-scroll");

    const rawCatalog = await loadCatalog();
    window.stories = sortByDisplayOrder(rawCatalog);

    const urlParams = new URLSearchParams(window.location.search);
    const tagParam = urlParams.get("tag");
    const savedState = readJson("homepageState", null);
    if (tagParam && searchInput) {
      searchInput.value = tagParam;
      saveFilterState();
    } else if (savedState) {
      if (savedState.filter) {
        window.activeFilter = savedState.filter;
        filterButtons.forEach((b) => b.classList.toggle("active", b.dataset.filter === window.activeFilter));
      }
      if (savedState.search && searchInput) searchInput.value = savedState.search;
      if (savedState.layout) window.activeLayout = savedState.layout;
      if (savedState.sort) {
        applySortPreference({ type: savedState.sort, direction: savedState.sortDirection || "asc" });
      }
    }

    applyLayout(window.activeLayout || localStorage.getItem("homepageLayout") || "grid");
    applyTheme(localStorage.getItem("homepageTheme") || window.__XEDRYK_BOOT_THEME__ || "dark");
    applyFont(loadFont());
    applyFontSizes();
    UI.initAmbientField(codeField);

    render();

    if (window.KeybindManager) window.KeybindManager.init();
    if (window.KeyboardNavigation) window.KeyboardNavigation.init();
    if (window.SettingsPanelKeyboardNav) window.SettingsPanelKeyboardNav.init();
    if (window.HelpModalKeyboardNav) window.HelpModalKeyboardNav.init();
    updateBlackoutResumeText();
    maybeShowWelcome();
  }

  window.startAgeVerifiedLoading = () => void bootGallery();

  function startApp() {
    applyTheme(localStorage.getItem("homepageTheme") || window.__XEDRYK_BOOT_THEME__ || "dark");
    blackoutCtrl = UI.initBlackout({ lockBodyScroll: true });

    document.addEventListener("keydown", (e) => {
      if (blackoutCtrl && blackoutCtrl.isSearchFocused()) return;
      if (UI.isEditableTarget(e.target)) return;
      if (settingsPanel && !settingsPanel.hidden) return;
      if (helpModal && helpModal.classList.contains("is-open")) return;
      if (isUnlockModalOpen()) return;
      const ageOverlay = document.getElementById("age-verify-overlay");
      if (ageOverlay && ageOverlay.style.display !== "none" && !ageOverlay.hidden) return;

      const keyCombo = window.KeybindManager ? window.KeybindManager.eventToKeybind(e) : (e.key === " " ? "space" : "");
      const blackoutKey = window.KeybindManager ? window.KeybindManager.getKeyFor("blackout") : "space";
      if (keyCombo && blackoutKey && keyCombo === blackoutKey) {
        e.preventDefault();
        blackoutCtrl.toggle();
      }
    });

    if (DM_SETTINGS_EMBED) {
      document.body.classList.add("dm-settings-embed");
      const ageOverlay = document.getElementById("age-verify-overlay");
      if (ageOverlay) ageOverlay.style.display = "none";
      openSettings();
      return;
    }

    const prefs = loadSkipPreferences();
    const sessionOk = sessionStorage.getItem("ageVerified") === "true";
    if (prefs.skipAgeVerify || sessionOk) {
      const ageOverlay = document.getElementById("age-verify-overlay");
      if (ageOverlay) ageOverlay.style.display = "none";
      void bootGallery();
    }
  }

  window.addEventListener("pagehide", (e) => {
    if (e && e.persisted) return;
    protectedCoverUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (err) {} });
    protectedCoverUrls.clear();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startApp, { once: true });
  } else {
    startApp();
  }
})();
