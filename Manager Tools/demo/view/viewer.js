(function () {
  "use strict";

  const Media = window.XedrykMedia;
  const MD = window.XedrykMarkdown;
  const UI = window.XedrykUI;

  const KEY_PROFILES = {
    default: {
      prev: [],
      next: [],
      scrollUp: [],
      scrollDown: [],
      zoomIn: ["=", "e"],
      zoomOut: ["-", "q"],
      fit: ["0", "1"],
      fontUp: ["]"],
      fontDown: ["["],
      lineUp: ["}"],
      lineDown: ["{"],
      toggleTheme: ["t"],
      toggleSettings: ["?"],
      bookmark: ["b"],
      favorite: ["f"],
      blackout: ["space"],
      goToGallery: ["2", "/"],
    },
    left: {
      prev: [],
      next: [],
      scrollUp: ["w"],
      scrollDown: ["s"],
      zoomIn: ["e"],
      zoomOut: ["q"],
      fit: ["r", "1"],
      fontUp: ["x"],
      fontDown: ["z"],
      lineUp: ["c"],
      lineDown: ["v"],
      toggleTheme: ["t"],
      toggleSettings: ["?"],
      bookmark: ["b"],
      favorite: ["f"],
      blackout: ["space"],
      goToGallery: ["2", "/"],
    },
    right: {
      prev: ["j"],
      next: ["l"],
      scrollUp: ["i"],
      scrollDown: ["k"],
      zoomIn: ["o", "e"],
      zoomOut: ["u", "q"],
      fit: ["p", "1"],
      fontUp: ["."],
      fontDown: [","],
      lineUp: ["/"],
      lineDown: [";"],
      toggleTheme: ["t"],
      toggleSettings: ["?"],
      bookmark: ["b"],
      favorite: ["f"],
      blackout: ["space"],
      goToGallery: ["2", "/"],
    },
  };

  const DEFAULT_SETTINGS = {
    theme: "dark",
    fontSize: 16,
    lineSpacing: 1.6,
    scrollStep: 100,
    zoomStep: 0.25,
    keyboardMode: "default",
    panKeys: false,
    rememberZoom: true,
    fontFamily: "ShareTechMono",
    customFont: "",
    customBindings: {},
    rememberViewAll: true,
    smoothScroll: true,
  };

  const DISABLED_BINDING = "__disabled__";
  const DM_SETTINGS_EMBED = new URLSearchParams(window.location.search).get("dm_settings") === "1";

  const els = {
    imageLayer: document.getElementById("image-layer"),
    photo: document.getElementById("photo"),
    video: document.getElementById("video"),
    audioStage: document.getElementById("audio-stage"),
    audio: document.getElementById("audio"),
    audioArt: document.getElementById("audio-art"),
    audioFormatBadge: document.getElementById("audio-format-badge"),
    audioTrackName: document.getElementById("audio-track-name"),
    audioLoopBtn: document.getElementById("audio-loop-btn"),
    audioSpeedBtn: document.getElementById("audio-speed-btn"),
    ambientAudioPill: document.getElementById("ambient-audio-pill"),
    ambientAudioToggle: document.getElementById("ambient-audio-toggle"),
    ambientAudio: document.getElementById("ambient-audio"),
    videoAudioBtn: document.getElementById("video-audio-btn"),
    imageFallback: document.getElementById("image-fallback"),
    codecFallback: document.getElementById("codec-fallback"),
    codecBadge: document.getElementById("codec-badge"),
    codecTitle: document.getElementById("codec-title"),
    codecDesc: document.getElementById("codec-desc"),
    codecDownloadLink: document.getElementById("codec-download-link"),
    prevBtn: document.getElementById("prev-btn"),
    nextBtn: document.getElementById("next-btn"),
    zoomInBtn: document.getElementById("zoom-in-btn"),
    zoomOutBtn: document.getElementById("zoom-out-btn"),
    fitViewBtn: document.getElementById("fit-view-btn"),
    imageCounter: document.getElementById("image-counter"),
    storyPanel: document.getElementById("story-panel"),
    storyHeader: document.getElementById("story-header"),
    storyTitle: document.getElementById("story-title"),
    storyMeta: document.getElementById("story-meta"),
    storyContent: document.getElementById("story-content"),
    storyProgressBar: document.getElementById("story-progress-bar"),
    storyReadingStats: document.getElementById("story-reading-stats"),
    tocToggleBtn: document.getElementById("toc-toggle-btn"),
    storyToc: document.getElementById("story-toc"),
    eyebrow: document.querySelector(".eyebrow"),
    prevStoryBtn: document.getElementById("prev-story-btn"),
    nextStoryBtn: document.getElementById("next-story-btn"),
    fontUpBtn: document.getElementById("font-up-btn"),
    fontDownBtn: document.getElementById("font-down-btn"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    favoriteBtn: document.getElementById("favorite-btn"),
    bookmarkBtn: document.getElementById("bookmark-btn"),
    helpBtn: document.getElementById("help-btn"),
    helpOverlay: document.getElementById("help-overlay"),
    closeHelp: document.getElementById("close-help"),
    settingsBtn: document.getElementById("settings-btn"),
    settingsPanel: document.getElementById("settings-panel"),
    settingsClose: document.getElementById("settings-close"),
    homeLink: document.getElementById("home-link"),
    themeSelect: document.getElementById("theme-select"),
    fontFamily: document.getElementById("font-family"),
    customFont: document.getElementById("custom-font"),
    fontSize: document.getElementById("font-size"),
    lineSpacing: document.getElementById("line-spacing"),
    scrollStep: document.getElementById("scroll-step"),
    zoomStep: document.getElementById("zoom-step"),
    smoothScroll: document.getElementById("smooth-scroll"),
    keyboardMode: document.getElementById("keyboard-mode"),
    panKeys: document.getElementById("pan-keys"),
    rememberZoom: document.getElementById("remember-zoom"),
    rememberViewAll: document.getElementById("remember-view-all"),
    keybindList: document.getElementById("keybind-list"),
    lightbox: document.getElementById("md-lightbox"),
    lightboxImg: document.getElementById("md-lightbox-img"),
    lightboxCaption: document.getElementById("md-lightbox-caption"),
    lightboxClose: document.getElementById("md-lightbox-close"),
    codeField: document.querySelector(".code-field"),
    hudMarks: Array.from(document.querySelectorAll(".hud-mark")),
  };

  let storyId = "";
  let storyEntry = null;
  let catalog = [];
  let storyIndex = -1;
  let filteredSequence = [];
  let filteredIndex = -1;
  let mediaItems = [];
  let currentMediaIndex = 0;
  let activeMediaType = "image";
  let zoomLevel = 1;
  let translateX = 0;
  let translateY = 0;
  let settings = { ...DEFAULT_SETTINGS };
  let bindingTarget = null;
  let blackoutCtrl = null;
  let katexLoaded = false;

  const protectedObjectUrls = new Set();
  const preloadCache = new Set();

  function getHomeEntryFile() {
    const params = new URLSearchParams(window.location.search);
    const cand = params.get("home") || params.get("from") || localStorage.getItem("homeEntryFile") || "homepage.html";
    return /^[a-zA-Z0-9._-]+\.html?$/i.test(cand) ? cand : "homepage.html";
  }

  const HOME_FILE = getHomeEntryFile();
  if (els.homeLink) els.homeLink.href = `../${HOME_FILE}?from=viewer`;

  function getStorageKey(suffix, { global = false } = {}) {
    if (global && settings.rememberViewAll) return `viewer:${suffix}`;
    return storyId ? `${storyId}:${suffix}` : suffix;
  }

  // ===== Settings & Theme Sync =====
  function loadViewerSettings() {
    try {
      const raw =
        localStorage.getItem("viewerSettings:global") ||
        localStorage.getItem("viewerSettings");
      if (raw) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (e) {}
    try {
      const hpTheme = localStorage.getItem("homepageTheme");
      if (hpTheme === "light" || hpTheme === "dark") settings.theme = hpTheme;
    } catch (e) {}
  }

  function saveViewerSettings() {
    const key = settings.rememberViewAll ? "viewerSettings:global" : "viewerSettings";
    UI.writeJsonStorage(localStorage, key, settings);
    if (DM_SETTINGS_EMBED && window.parent !== window) {
      window.parent.postMessage({ type: "viewerSettingsSnapshot", settings }, "*");
    }
  }

  function applyHomepageColors() {
    const custom = UI.readJsonStorage(localStorage, "customColors", null);
    if (!custom) return;
    const palette = custom[settings.theme] || {};
    Object.entries(palette).forEach(([k, v]) => {
      if (v) document.documentElement.style.setProperty(`--${k}`, v);
    });
  }

  function applySettings() {
    document.documentElement.dataset.theme = settings.theme;
    document.body.dataset.theme = settings.theme;
    applyHomepageColors();

    // Fonts
    let fontVal = settings.customFont && settings.customFont.trim()
      ? `'${settings.customFont.trim()}', monospace`
      : settings.fontFamily;
    if (!settings.customFont && Array.isArray(window.FONTS)) {
      const f = window.FONTS.find((x) => x.name === settings.fontFamily || x.family === settings.fontFamily);
      if (f) fontVal = f.family;
    }
    if (fontVal && !fontVal.includes(",")) fontVal = `'${fontVal}', monospace`;
    if (fontVal) document.documentElement.style.setProperty("--font-family-main", fontVal);

    if (els.storyContent) {
      els.storyContent.style.fontSize = `${settings.fontSize}px`;
      els.storyContent.style.lineHeight = String(settings.lineSpacing);
      els.storyContent.style.scrollBehavior = settings.smoothScroll ? "smooth" : "auto";
    }

    if (els.themeToggleBtn) {
      els.themeToggleBtn.textContent = settings.theme === "dark" ? "☀️" : "🌙";
    }
    if (els.themeSelect) els.themeSelect.value = settings.theme;
    if (els.fontFamily) {
      els.fontFamily.innerHTML = "";
      (window.FONTS || []).forEach((f) => {
        const opt = document.createElement("option");
        opt.value = f.name;
        opt.textContent = f.name;
        els.fontFamily.appendChild(opt);
      });
      const match = (window.FONTS || []).find((f) => f.name === settings.fontFamily || f.family === settings.fontFamily);
      if (match) els.fontFamily.value = match.name;
    }
    if (els.customFont) els.customFont.value = settings.customFont || "";
    if (els.fontSize) els.fontSize.value = settings.fontSize;
    if (els.lineSpacing) els.lineSpacing.value = settings.lineSpacing;
    if (els.scrollStep) els.scrollStep.value = settings.scrollStep;
    if (els.zoomStep) els.zoomStep.value = settings.zoomStep;
    if (els.keyboardMode) els.keyboardMode.value = settings.keyboardMode;
    if (els.panKeys) els.panKeys.checked = settings.panKeys;
    if (els.rememberZoom) els.rememberZoom.checked = settings.rememberZoom;
    if (els.rememberViewAll) els.rememberViewAll.checked = settings.rememberViewAll;
    if (els.smoothScroll) els.smoothScroll.checked = settings.smoothScroll;

    const fsVal = document.getElementById("font-size-value");
    if (fsVal) fsVal.textContent = `${settings.fontSize}px`;
    const lsVal = document.getElementById("line-spacing-value");
    if (lsVal) lsVal.textContent = String(settings.lineSpacing);
    const ssVal = document.getElementById("scroll-step-value");
    if (ssVal) ssVal.textContent = `${settings.scrollStep} px`;
    const zsVal = document.getElementById("zoom-step-value");
    if (zsVal) zsVal.textContent = String(settings.zoomStep);

    renderKeybindList();
    updateBlackoutLabel();
  }

  // ===== Transform / Zoom / Pan =====
  let transformRaf = null;
  function updateTransform() {
    if (transformRaf) return;
    transformRaf = requestAnimationFrame(() => {
      transformRaf = null;
      const t = `translate3d(${translateX}px, ${translateY}px, 0) scale(${zoomLevel})`;
      if (els.photo) els.photo.style.transform = t;
      if (els.video) els.video.style.transform = t;
    });
  }

  function resetView() {
    zoomLevel = 1;
    translateX = 0;
    translateY = 0;
    updateTransform();
  }

  function saveZoomState() {
    if (!settings.rememberZoom) return;
    localStorage.setItem(getStorageKey("zoomLevel", { global: true }), String(zoomLevel));
    localStorage.setItem(getStorageKey("translateX", { global: true }), String(translateX));
    localStorage.setItem(getStorageKey("translateY", { global: true }), String(translateY));
  }

  function restoreZoomState() {
    zoomLevel = parseFloat(localStorage.getItem(getStorageKey("zoomLevel", { global: true }))) || 1;
    translateX = parseFloat(localStorage.getItem(getStorageKey("translateX", { global: true }))) || 0;
    translateY = parseFloat(localStorage.getItem(getStorageKey("translateY", { global: true }))) || 0;
    updateTransform();
  }

  // ===== Universal Media Stage (JPG, JXL, PNG, WEBP, AVIF, SVG, GIF, MP4, AVI, MP3) =====
  function stopAndHideVideo() {
    if (!els.video) return;
    els.video.pause();
    if (els.video.hasAttribute("src")) {
      els.video.removeAttribute("src");
      els.video.load();
    }
    els.video.hidden = true;
    if (els.videoAudioBtn) els.videoAudioBtn.hidden = true;
  }

  function stopAndHideAudio() {
    if (!els.audio) return;
    els.audio.pause();
    if (els.audio.hasAttribute("src")) {
      els.audio.removeAttribute("src");
      els.audio.load();
    }
    if (els.audioStage) els.audioStage.hidden = true;
  }

  function hideAllMediaStages() {
    if (els.photo) {
      els.photo.hidden = true;
      els.photo.classList.remove("is-svg");
    }
    stopAndHideVideo();
    stopAndHideAudio();
    if (els.imageFallback) els.imageFallback.hidden = true;
    if (els.codecFallback) els.codecFallback.hidden = true;
  }

  function showCodecFallback(ext, src, reason) {
    hideAllMediaStages();
    if (!els.codecFallback) return;
    els.codecBadge.textContent = (ext || "MEDIA").toUpperCase();
    els.codecTitle.textContent = `${(ext || "Media").toUpperCase()} Playback Unsupported in Browser`;
    els.codecDesc.textContent = reason;
    if (els.codecDownloadLink) {
      els.codecDownloadLink.href = src;
      els.codecDownloadLink.download = src.split("/").pop().split("?")[0] || "media";
    }
    els.codecFallback.hidden = false;
  }

  function updateVideoAudioBtn() {
    if (!els.videoAudioBtn || activeMediaType !== "video") return;
    els.videoAudioBtn.hidden = false;
    els.videoAudioBtn.textContent = els.video.muted ? "🔇" : "🔊";
    els.videoAudioBtn.title = els.video.muted ? "Unmute video" : "Mute video";
  }

  function preloadAdjacentMedia() {
    if (mediaItems.length < 2) return;
    const next = mediaItems[(currentMediaIndex + 1) % mediaItems.length];
    const prev = mediaItems[(currentMediaIndex - 1 + mediaItems.length) % mediaItems.length];
    [next, prev].forEach((item) => {
      if (!item || !item.src || preloadCache.has(item.src) || item.type !== "image" || item.ext === "jxl") return;
      preloadCache.add(item.src);
      const img = new Image();
      img.decoding = "async";
      img.src = item.src;
    });
  }

  async function renderCurrentMedia() {
    if (mediaItems.length === 0) {
      hideAllMediaStages();
      if (els.imageFallback) els.imageFallback.hidden = false;
      if (els.imageCounter) els.imageCounter.textContent = "0 / 0";
      return;
    }

    if (currentMediaIndex < 0 || currentMediaIndex >= mediaItems.length) currentMediaIndex = 0;
    const item = mediaItems[currentMediaIndex];
    if (els.imageCounter) els.imageCounter.textContent = `${currentMediaIndex + 1} / ${mediaItems.length}`;
    localStorage.setItem(getStorageKey("currentPhotoIndex"), String(currentMediaIndex));

    hideAllMediaStages();
    activeMediaType = item.type;

    if (settings.rememberZoom) restoreZoomState();
    else resetView();

    if (item.type === "audio") {
      if (els.audioStage && els.audio) {
        els.audioStage.hidden = false;
        els.audioFormatBadge.textContent = (item.ext || "MP3").toUpperCase();
        els.audioTrackName.textContent = item.title || item.rawPath.split("/").pop() || "Audio Track";
        if (els.audioArt && storyEntry && storyEntry.cover) {
          const cov = Media.resolveMediaPath(storyEntry.cover, "../");
          els.audioArt.style.backgroundImage = `url('${cov}')`;
        }
        els.audio.src = item.src;
      }
      return;
    }

    if (item.type === "video") {
      els.video.hidden = false;
      els.video.muted = true;
      els.video.autoplay = true;
      els.video.src = item.src;
      updateVideoAudioBtn();
      els.video.play().catch(() => {});
      return;
    }

    // Image (JPG, PNG, WEBP, AVIF, SVG, GIF, JXL)
    if (item.ext === "jxl") {
      const supported = await Media.supportsJXL();
      if (!supported) {
        showCodecFallback(
          "JXL",
          item.src,
          "JPEG XL (.jxl) native decoding is disabled in this browser build. Enable JXL support or download the file directly.",
        );
        return;
      }
    }

    els.photo.hidden = false;
    if (item.ext === "svg") els.photo.classList.add("is-svg");
    els.photo.src = item.src;
  }

  if (els.photo) {
    els.photo.onload = () => {
      if (activeMediaType === "image") preloadAdjacentMedia();
    };
    els.photo.onerror = () => {
      if (activeMediaType !== "image") return;
      const item = mediaItems[currentMediaIndex];
      if (item && item.ext === "jxl") {
        showCodecFallback("JXL", item.src, "This browser could not decode the JXL image.");
      } else {
        hideAllMediaStages();
        if (els.imageFallback) els.imageFallback.hidden = false;
      }
    };
  }

  if (els.video) {
    els.video.addEventListener("loadeddata", () => {
      if (activeMediaType === "video") {
        updateVideoAudioBtn();
        preloadAdjacentMedia();
      }
    });
    els.video.addEventListener("error", () => {
      if (activeMediaType !== "video") return;
      const item = mediaItems[currentMediaIndex];
      const ext = (item && item.ext) || "VIDEO";
      showCodecFallback(
        ext,
        (item && item.src) || "",
        ext === "avi"
          ? "AVI container/codec is not natively supported by this browser's HTML5 video engine. Download or open it in a local media player (e.g. VLC)."
          : "This video codec is not supported by your browser.",
      );
    });
  }

  if (els.videoAudioBtn) {
    els.videoAudioBtn.addEventListener("click", () => {
      els.video.muted = !els.video.muted;
      if (!els.video.muted) els.video.play().catch(() => {});
      updateVideoAudioBtn();
    });
  }

  // Audio extra controls
  const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
  let speedIdx = 1;
  if (els.audioLoopBtn && els.audio) {
    els.audioLoopBtn.addEventListener("click", () => {
      els.audio.loop = !els.audio.loop;
      els.audioLoopBtn.classList.toggle("active", els.audio.loop);
      els.audioLoopBtn.textContent = els.audio.loop ? "🔁 Loop: On" : "🔁 Loop: Off";
    });
  }
  if (els.audioSpeedBtn && els.audio) {
    els.audioSpeedBtn.addEventListener("click", () => {
      speedIdx = (speedIdx + 1) % SPEEDS.length;
      els.audio.playbackRate = SPEEDS[speedIdx];
      els.audioSpeedBtn.textContent = `⚡ ${SPEEDS[speedIdx]}x`;
    });
  }

  // ===== Pointer Drag & Wheel Zoom on Media =====
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;

  function onMediaPointerDown(e) {
    if (e.button !== 0 || activeMediaType === "audio") return;
    if (e.target.closest("button, a")) return;
    // Allow native video controls click on bottom 44px of video
    if (activeMediaType === "video") {
      const rect = els.video.getBoundingClientRect();
      if (e.clientY > rect.bottom - 44) return;
    }
    dragging = true;
    dragStartX = e.clientX - translateX;
    dragStartY = e.clientY - translateY;
    e.currentTarget.classList.add("dragging");
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function onMediaPointerMove(e) {
    if (!dragging) return;
    translateX = e.clientX - dragStartX;
    translateY = e.clientY - dragStartY;
    updateTransform();
  }

  function onMediaPointerUp(e) {
    if (!dragging) return;
    dragging = false;
    e.currentTarget.classList.remove("dragging");
    saveZoomState();
  }

  [els.photo, els.video].forEach((el) => {
    if (!el) return;
    el.addEventListener("pointerdown", onMediaPointerDown);
    el.addEventListener("pointermove", onMediaPointerMove);
    el.addEventListener("pointerup", onMediaPointerUp);
    el.addEventListener("pointercancel", onMediaPointerUp);
  });

  if (els.imageLayer) {
    let zoomSaveTimer = null;
    els.imageLayer.addEventListener(
      "wheel",
      (e) => {
        if (activeMediaType === "audio") return;
        e.preventDefault();
        const target = activeMediaType === "video" ? els.video : els.photo;
        if (!target || target.hidden) return;
        const rect = target.getBoundingClientRect();
        const originX = (e.clientX - rect.left) / zoomLevel;
        const originY = (e.clientY - rect.top) / zoomLevel;
        const prev = zoomLevel;
        const delta = e.deltaY > 0 ? -settings.zoomStep : settings.zoomStep;
        zoomLevel = Math.max(0.1, Math.min(12, +(zoomLevel + delta).toFixed(3)));
        translateX -= originX * (zoomLevel - prev);
        translateY -= originY * (zoomLevel - prev);
        updateTransform();
        clearTimeout(zoomSaveTimer);
        zoomSaveTimer = setTimeout(saveZoomState, 250);
      },
      { passive: false },
    );
  }

  // ===== Markdown & Story Loading (with Lazy KaTeX) =====
  function loadScriptOnce(src) {
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function ensureKatexIfNeeded(markdownText) {
    if (katexLoaded || !/(?:\$[^\s$]|\\\[|\\\(|\\begin\{)/.test(markdownText)) return;
    katexLoaded = true;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "vendor/katex.min.css";
    document.head.appendChild(link);
    await loadScriptOnce("vendor/katex.min.js");
    await loadScriptOnce("vendor/markdown-it-katex-plugin.js");
  }

  async function verifyProtectedPassword(entry, password) {
    let raw = typeof entry.storyText === "string" && entry.storyText.trim() ? entry.storyText : "";
    if (!raw && entry.story) {
      const path = Media.resolveMediaPath(entry.story, "../");
      raw = await UI.fetchTextWithFallback(path, "Story file missing.");
    }
    if (!raw || !parseEncryptedPayload(raw)) throw new Error("Encrypted story missing or invalid.");
    await decryptPayloadToBytes(raw, password);
    return true;
  }

  async function loadStoryText(entry, password = "") {
    let raw = typeof entry.storyText === "string" && entry.storyText.trim() ? entry.storyText : "";
    if (!raw && entry.story) {
      const path = Media.resolveMediaPath(entry.story, "../");
      raw = await UI.fetchTextWithFallback(path, "Story file missing.");
    }
    if (!raw) throw new Error("Story missing");
    if (parseEncryptedPayload(raw)) {
      if (!password) throw new Error("Password required");
      const dec = await decryptPayloadToBytes(raw, password);
      return new TextDecoder().decode(dec.bytes);
    }
    return raw;
  }

  async function loadProtectedMedia(entry, password) {
    const rawItems = Media.collectStoryMedia(entry, "../");
    const out = [];
    for (const item of rawItems) {
      const map = entry.protectedMediaPayloads || {};
      let enc = map[item.rawPath] || map[normalizeCatalogPath(item.rawPath)] || "";
      if (!enc && window.location.protocol !== "file:") {
        try { enc = await UI.fetchTextWithFallback(item.src, ""); } catch (e) {}
      }
      if (!enc || !parseEncryptedPayload(enc)) {
        out.push(item);
        continue;
      }
      const dec = await decryptPayloadToBytes(enc, password);
      const mime = dec.mime || Media.inferMimeTypeFromPath(item.rawPath, item.type);
      const mediaType = Media.inferMediaTypeFromMime(item.type, mime);
      const blob = new Blob([dec.bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      protectedObjectUrls.add(url);
      out.push({ ...item, src: url, type: mediaType });
    }
    return out;
  }

  function updateStoryProgress() {
    if (!els.storyContent || !els.storyProgressBar) return;
    const max = Math.max(1, els.storyContent.scrollHeight - els.storyContent.clientHeight);
    const pct = Math.min(100, Math.max(0, (els.storyContent.scrollTop / max) * 100));
    els.storyProgressBar.style.width = `${pct.toFixed(1)}%`;
  }

  function renderToc(headings) {
    if (!els.tocToggleBtn || !els.storyToc) return;
    if (!headings || headings.length < 2) {
      els.tocToggleBtn.hidden = true;
      els.storyToc.hidden = true;
      return;
    }
    els.tocToggleBtn.hidden = false;
    els.storyToc.innerHTML = "";
    headings.forEach((h) => {
      const a = document.createElement("a");
      a.className = "story-toc-link";
      a.href = `#${h.id}`;
      a.style.paddingLeft = `${(h.level - 1) * 10 + 6}px`;
      a.textContent = h.text;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const target = els.storyContent.querySelector(`[id="${CSS.escape(h.id)}"]`);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      els.storyToc.appendChild(a);
    });
  }

  // ===== Keybind Helpers =====
  function normalizeKey(key) {
    if (!key) return "";
    if (key === " ") return "space";
    const s = String(key).trim().toLowerCase();
    const map = { "+": "plus", spacebar: "space", esc: "escape", return: "enter", del: "delete", control: "ctrl", cmd: "meta", option: "alt" };
    if (s.includes("+") && s !== "+") {
      return s.split("+").map((p) => map[p.trim()] || p.trim()).filter(Boolean).join("+");
    }
    return map[s] || s;
  }

  function eventToCombo(e) {
    const base = normalizeKey(e.key);
    if (!base || ["ctrl", "shift", "alt", "meta"].includes(base)) return "";
    const parts = [];
    if (e.ctrlKey) parts.push("ctrl");
    if (e.shiftKey && (e.ctrlKey || e.altKey || e.metaKey || base.length > 1)) parts.push("shift");
    if (e.altKey) parts.push("alt");
    if (e.metaKey) parts.push("meta");
    parts.push(base);
    return parts.join("+");
  }

  function keyMatches(fallbackList, combo, action) {
    const custom = settings.customBindings && settings.customBindings[action];
    if (custom === DISABLED_BINDING) return false;
    if (custom) return normalizeKey(custom) === combo;
    return (fallbackList || []).some((k) => normalizeKey(k) === combo);
  }

  function getDefinitions() {
    const p = KEY_PROFILES[settings.keyboardMode] || KEY_PROFILES.default;
    const pan = settings.panKeys;
    return [
      { action: "prev", label: "Previous media", keys: pan ? ["shift+arrowleft"] : ["a", "arrowleft"] },
      { action: "next", label: "Next media", keys: pan ? ["shift+arrowright"] : ["d", "arrowright"] },
      { action: "zoomOut", label: "Zoom out", keys: p.zoomOut },
      { action: "zoomIn", label: "Zoom in", keys: p.zoomIn },
      { action: "fit", label: "Fit view", keys: p.fit },
      { action: "fontDown", label: "Font size -", keys: p.fontDown },
      { action: "fontUp", label: "Font size +", keys: p.fontUp },
      { action: "lineDown", label: "Line spacing -", keys: p.lineDown },
      { action: "lineUp", label: "Line spacing +", keys: p.lineUp },
      { action: "favorite", label: "Toggle favorite", keys: p.favorite },
      { action: "bookmark", label: "Toggle pin", keys: p.bookmark },
      { action: "toggleTheme", label: "Toggle theme", keys: p.toggleTheme },
      { action: "blackout", label: "Blackout mode", keys: p.blackout },
      { action: "goToGallery", label: "Back to library", keys: p.goToGallery },
    ];
  }

  function renderKeybindList() {
    if (!els.keybindList) return;
    const defs = getDefinitions();
    els.keybindList.innerHTML = `<div class="keybind-tags-container">${defs
      .map((d) => {
        const custom = settings.customBindings && settings.customBindings[d.action];
        const keyStr = custom === DISABLED_BINDING ? "—" : (custom || d.keys[0] || "—");
        const active = bindingTarget === d.action;
        return `<div class="keybind-tag${active ? " active" : ""}">
          <span>${d.label}</span>
          <span class="keybind-tag-key">${keyStr.toUpperCase()}${active ? " (press key...)" : ""}</span>
          <button type="button" class="keybind-tag-assign" data-bind="${d.action}">Assign</button>
        </div>`;
      })
      .join("")}</div><button type="button" class="reset-shortcuts-btn" id="reset-shortcuts-btn">Reset Shortcuts</button>`;

    els.keybindList.querySelectorAll("button[data-bind]").forEach((btn) => {
      btn.onclick = () => {
        bindingTarget = btn.dataset.bind;
        renderKeybindList();
      };
    });
    const resetBtn = document.getElementById("reset-shortcuts-btn");
    if (resetBtn) {
      resetBtn.onclick = () => {
        settings.customBindings = {};
        saveViewerSettings();
        renderKeybindList();
        updateBlackoutLabel();
      };
    }
  }

  function updateBlackoutLabel() {
    if (!blackoutCtrl) return;
    const custom = settings.customBindings && settings.customBindings.blackout;
    const k = custom && custom !== DISABLED_BINDING ? custom : "spacebar";
    blackoutCtrl.setResumeKeyLabel(k === "space" ? "spacebar" : k);
  }

  // ===== Favorites, Pins, Story Navigation =====
  function updateFavPinButtons() {
    const favs = new Set(UI.readJsonStorage(localStorage, "favorites", []));
    const pins = new Set(UI.readJsonStorage(localStorage, "pinned", []));
    if (els.favoriteBtn) els.favoriteBtn.classList.toggle("active", Boolean(storyId && favs.has(storyId)));
    if (els.bookmarkBtn) els.bookmarkBtn.classList.toggle("active", Boolean(storyId && pins.has(storyId)));
  }

  function toggleFav() {
    if (!storyId) return;
    const favs = new Set(UI.readJsonStorage(localStorage, "favorites", []));
    if (favs.has(storyId)) favs.delete(storyId);
    else favs.add(storyId);
    UI.writeJsonStorage(localStorage, "favorites", Array.from(favs));
    updateFavPinButtons();
  }

  function togglePin() {
    if (!storyId) return;
    const pins = new Set(UI.readJsonStorage(localStorage, "pinned", []));
    if (pins.has(storyId)) pins.delete(storyId);
    else pins.add(storyId);
    UI.writeJsonStorage(localStorage, "pinned", Array.from(pins));
    updateFavPinButtons();
  }

  function goToStoryByDelta(delta) {
    let targetId = "";
    if (filteredSequence.length > 0 && filteredIndex >= 0) {
      const next = filteredIndex + delta;
      if (next >= 0 && next < filteredSequence.length) targetId = filteredSequence[next];
    } else if (storyIndex >= 0) {
      const next = storyIndex + delta;
      if (next >= 0 && next < catalog.length) targetId = catalog[next].id;
    }
    if (!targetId) return;
    window.location.href = `viewer.html?story=${encodeURIComponent(targetId)}&from=${encodeURIComponent(HOME_FILE)}&home=${encodeURIComponent(HOME_FILE)}`;
  }

  // ===== Lightbox =====
  function openLightbox(src, caption) {
    if (!els.lightbox || !els.lightboxImg) return;
    els.lightboxImg.src = src;
    if (els.lightboxCaption) els.lightboxCaption.textContent = caption || "";
    els.lightbox.hidden = false;
  }

  if (els.lightboxClose) els.lightboxClose.onclick = () => { els.lightbox.hidden = true; };
  if (els.lightbox) {
    els.lightbox.addEventListener("click", (e) => {
      if (e.target === els.lightbox) els.lightbox.hidden = true;
    });
  }

  // ===== Event Wiring =====
  if (els.prevBtn) els.prevBtn.onclick = () => { if (mediaItems.length) { currentMediaIndex = (currentMediaIndex - 1 + mediaItems.length) % mediaItems.length; void renderCurrentMedia(); } };
  if (els.nextBtn) els.nextBtn.onclick = () => { if (mediaItems.length) { currentMediaIndex = (currentMediaIndex + 1) % mediaItems.length; void renderCurrentMedia(); } };
  if (els.zoomInBtn) els.zoomInBtn.onclick = () => { zoomLevel = Math.min(12, zoomLevel + settings.zoomStep); updateTransform(); saveZoomState(); };
  if (els.zoomOutBtn) els.zoomOutBtn.onclick = () => { zoomLevel = Math.max(0.1, zoomLevel - settings.zoomStep); updateTransform(); saveZoomState(); };
  if (els.fitViewBtn) els.fitViewBtn.onclick = () => { resetView(); saveZoomState(); };

  if (els.prevStoryBtn) els.prevStoryBtn.onclick = () => goToStoryByDelta(-1);
  if (els.nextStoryBtn) els.nextStoryBtn.onclick = () => goToStoryByDelta(1);
  if (els.favoriteBtn) els.favoriteBtn.onclick = toggleFav;
  if (els.bookmarkBtn) els.bookmarkBtn.onclick = togglePin;

  if (els.fontUpBtn) els.fontUpBtn.onclick = () => { settings.fontSize = Math.min(26, settings.fontSize + 1); applySettings(); saveViewerSettings(); };
  if (els.fontDownBtn) els.fontDownBtn.onclick = () => { settings.fontSize = Math.max(14, settings.fontSize - 1); applySettings(); saveViewerSettings(); };
  if (els.themeToggleBtn) {
    els.themeToggleBtn.onclick = () => {
      settings.theme = settings.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("homepageTheme", settings.theme); } catch (e) {}
      applySettings();
      saveViewerSettings();
    };
  }

  if (els.storyHeader) {
    els.storyHeader.addEventListener("click", (e) => {
      if (e.target.closest("a, button")) return;
      if (els.storyPanel) els.storyPanel.classList.toggle("collapsed");
    });
  }
  if (els.tocToggleBtn && els.storyToc) {
    els.tocToggleBtn.onclick = (e) => {
      e.stopPropagation();
      els.storyToc.hidden = !els.storyToc.hidden;
    };
  }

  if (els.storyContent) {
    els.storyContent.addEventListener("scroll", () => {
      updateStoryProgress();
      localStorage.setItem(getStorageKey("scrollPosition"), String(els.storyContent.scrollTop));
    });
  }

  if (els.settingsBtn) {
    els.settingsBtn.onclick = () => {
      els.settingsPanel.hidden = !els.settingsPanel.hidden;
      if (!els.settingsPanel.hidden) {
        UI.initDraggablePanel(els.settingsPanel, "viewerPanelSettings", () => DM_SETTINGS_EMBED);
      }
    };
  }
  if (els.settingsClose) {
    els.settingsClose.onclick = () => {
      if (DM_SETTINGS_EMBED && window.parent !== window) {
        saveViewerSettings();
        window.parent.postMessage({ type: "closeViewerSettings" }, "*");
      } else {
        els.settingsPanel.hidden = true;
      }
    };
  }
  if (els.settingsPanel) {
    els.settingsPanel.querySelectorAll(".settings-tabs .tab-btn").forEach((btn) => {
      btn.onclick = () => {
        els.settingsPanel.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        els.settingsPanel.querySelectorAll(".tab-panel").forEach((p) => {
          const active = p.dataset.tabPanel === btn.dataset.tab;
          p.classList.toggle("active", active);
          p.hidden = !active;
        });
      };
    });
  }

  if (els.themeSelect) els.themeSelect.onchange = () => { settings.theme = els.themeSelect.value; try { localStorage.setItem("homepageTheme", settings.theme); } catch (e) {} applySettings(); saveViewerSettings(); };
  if (els.fontFamily) els.fontFamily.onchange = () => { settings.fontFamily = els.fontFamily.value; applySettings(); saveViewerSettings(); };
  if (els.customFont) els.customFont.onchange = () => { settings.customFont = els.customFont.value; applySettings(); saveViewerSettings(); };
  if (els.fontSize) els.fontSize.oninput = () => { settings.fontSize = parseInt(els.fontSize.value, 10); applySettings(); saveViewerSettings(); };
  if (els.lineSpacing) els.lineSpacing.oninput = () => { settings.lineSpacing = parseFloat(els.lineSpacing.value); applySettings(); saveViewerSettings(); };
  if (els.scrollStep) els.scrollStep.oninput = () => { settings.scrollStep = parseInt(els.scrollStep.value, 10); applySettings(); saveViewerSettings(); };
  if (els.zoomStep) els.zoomStep.oninput = () => { settings.zoomStep = parseFloat(els.zoomStep.value); applySettings(); saveViewerSettings(); };
  if (els.keyboardMode) els.keyboardMode.onchange = () => { settings.keyboardMode = els.keyboardMode.value; applySettings(); saveViewerSettings(); };
  if (els.panKeys) els.panKeys.onchange = () => { settings.panKeys = els.panKeys.checked; renderKeybindList(); saveViewerSettings(); };
  if (els.rememberZoom) els.rememberZoom.onchange = () => { settings.rememberZoom = els.rememberZoom.checked; saveViewerSettings(); };
  if (els.rememberViewAll) els.rememberViewAll.onchange = () => { settings.rememberViewAll = els.rememberViewAll.checked; saveViewerSettings(); };
  if (els.smoothScroll) els.smoothScroll.onchange = () => { settings.smoothScroll = els.smoothScroll.checked; applySettings(); saveViewerSettings(); };

  if (els.helpBtn && els.helpOverlay) els.helpBtn.onclick = () => { els.helpOverlay.hidden = false; };
  if (els.closeHelp && els.helpOverlay) els.closeHelp.onclick = () => { els.helpOverlay.hidden = true; };
  if (els.helpOverlay) els.helpOverlay.onclick = (e) => { if (e.target === els.helpOverlay) els.helpOverlay.hidden = true; };

  // Keyboard navigation
  document.addEventListener("keydown", (e) => {
    if (blackoutCtrl && blackoutCtrl.isSearchFocused()) return;

    if (bindingTarget) {
      e.preventDefault();
      if (e.key === "Escape") { bindingTarget = null; renderKeybindList(); return; }
      if (e.key === "Backspace" || e.key === "Delete") {
        delete settings.customBindings[bindingTarget];
        bindingTarget = null;
        saveViewerSettings();
        renderKeybindList();
        return;
      }
      const combo = eventToCombo(e);
      if (!combo) return;
      settings.customBindings[bindingTarget] = combo;
      bindingTarget = null;
      saveViewerSettings();
      renderKeybindList();
      updateBlackoutLabel();
      return;
    }

    if (e.key === "Escape") {
      if (els.lightbox && !els.lightbox.hidden) { els.lightbox.hidden = true; return; }
      if (els.helpOverlay && !els.helpOverlay.hidden) { els.helpOverlay.hidden = true; return; }
      if (els.settingsPanel && !els.settingsPanel.hidden) { els.settingsPanel.hidden = true; return; }
      if (blackoutCtrl && blackoutCtrl.isOpen()) { blackoutCtrl.toggle(false); return; }
    }

    if (UI.isEditableTarget(e.target)) return;

    const combo = eventToCombo(e);
    const p = KEY_PROFILES[settings.keyboardMode] || KEY_PROFILES.default;

    if (keyMatches(p.blackout, combo, "blackout")) { e.preventDefault(); blackoutCtrl.toggle(); return; }
    if (keyMatches(p.goToGallery, combo, "goToGallery")) { e.preventDefault(); window.location.href = `../${HOME_FILE}?from=viewer`; return; }
    if (keyMatches(p.favorite, combo, "favorite")) { e.preventDefault(); toggleFav(); return; }
    if (keyMatches(p.bookmark, combo, "bookmark")) { e.preventDefault(); togglePin(); return; }
    if (keyMatches(p.toggleTheme, combo, "toggleTheme")) { e.preventDefault(); els.themeToggleBtn && els.themeToggleBtn.click(); return; }
    if (keyMatches(p.toggleSettings, combo, "toggleSettings")) { e.preventDefault(); els.settingsBtn && els.settingsBtn.click(); return; }
    if (keyMatches(p.zoomIn, combo, "zoomIn")) { e.preventDefault(); els.zoomInBtn && els.zoomInBtn.click(); return; }
    if (keyMatches(p.zoomOut, combo, "zoomOut")) { e.preventDefault(); els.zoomOutBtn && els.zoomOutBtn.click(); return; }
    if (keyMatches(p.fit, combo, "fit")) { e.preventDefault(); els.fitViewBtn && els.fitViewBtn.click(); return; }
    if (keyMatches(p.fontUp, combo, "fontUp")) { e.preventDefault(); els.fontUpBtn && els.fontUpBtn.click(); return; }
    if (keyMatches(p.fontDown, combo, "fontDown")) { e.preventDefault(); els.fontDownBtn && els.fontDownBtn.click(); return; }
    if (keyMatches(p.lineUp, combo, "lineUp")) { e.preventDefault(); settings.lineSpacing = Math.min(2.2, +(settings.lineSpacing + 0.1).toFixed(1)); applySettings(); saveViewerSettings(); return; }
    if (keyMatches(p.lineDown, combo, "lineDown")) { e.preventDefault(); settings.lineSpacing = Math.max(1.2, +(settings.lineSpacing - 0.1).toFixed(1)); applySettings(); saveViewerSettings(); return; }

    if (e.ctrlKey && e.key === "ArrowLeft") { e.preventDefault(); goToStoryByDelta(-1); return; }
    if (e.ctrlKey && e.key === "ArrowRight") { e.preventDefault(); goToStoryByDelta(1); return; }

    const k = normalizeKey(e.key);
    if (e.shiftKey && (k === "w" || k === "arrowup" || k === "s" || k === "arrowdown")) {
      e.preventDefault();
      els.storyContent.scrollBy(0, k === "w" || k === "arrowup" ? -settings.scrollStep : settings.scrollStep);
      return;
    }
    if (e.shiftKey && (k === "a" || k === "arrowleft" || k === "d" || k === "arrowright")) {
      e.preventDefault();
      if (k === "a" || k === "arrowleft") els.prevBtn.click();
      else els.nextBtn.click();
      return;
    }

    if (!e.ctrlKey && !e.shiftKey) {
      if (settings.panKeys) {
        const step = 28;
        if (k === "w" || k === "arrowup") { e.preventDefault(); translateY -= step; updateTransform(); saveZoomState(); }
        else if (k === "s" || k === "arrowdown") { e.preventDefault(); translateY += step; updateTransform(); saveZoomState(); }
        else if (k === "a" || k === "arrowleft") { e.preventDefault(); translateX -= step; updateTransform(); saveZoomState(); }
        else if (k === "d" || k === "arrowright") { e.preventDefault(); translateX += step; updateTransform(); saveZoomState(); }
      } else {
        if (k === "w" || k === "arrowup") { e.preventDefault(); els.storyContent.scrollBy(0, -settings.scrollStep); }
        else if (k === "s" || k === "arrowdown") { e.preventDefault(); els.storyContent.scrollBy(0, settings.scrollStep); }
        else if (k === "a" || k === "arrowleft") { e.preventDefault(); els.prevBtn.click(); }
        else if (k === "d" || k === "arrowright") { e.preventDefault(); els.nextBtn.click(); }
      }
    }
  });

  // ===== Initialization =====
  async function loadCatalog() {
    if (Array.isArray(window.REPORT_CATALOG)) {
      return normalizeCatalogEntries(window.REPORT_CATALOG);
    }
    try {
      const res = await fetch("../database/catalog.json", { cache: "no-store" });
      if (!res.ok) return [];
      const data = await res.json();
      return normalizeCatalogEntries(Array.isArray(data) ? data : []);
    } catch (e) {
      return [];
    }
  }

  async function init() {
    loadViewerSettings();
    applySettings();
    blackoutCtrl = UI.initBlackout();
    updateBlackoutLabel();
    UI.initAmbientField(els.codeField);

    if (DM_SETTINGS_EMBED) {
      document.body.classList.add("dm-settings-embed");
      els.settingsPanel.hidden = false;
      saveViewerSettings();
      window.addEventListener("message", (event) => {
        if (event.data && event.data.type === "requestViewerSettingsSnapshot" && window.parent !== window) {
          window.parent.postMessage({ type: "viewerSettingsSnapshot", token: event.data.token, settings }, "*");
        }
      });
      return;
    }

    const params = new URLSearchParams(window.location.search);
    storyId = params.get("story") || "";
    if (!storyId) {
      els.storyContent.innerHTML = "<p>Missing story ID.</p>";
      return;
    }

    catalog = await loadCatalog();
    storyIndex = catalog.findIndex((s) => s.id === storyId);
    storyEntry = storyIndex >= 0 ? catalog[storyIndex] : null;
    if (!storyEntry) {
      els.storyContent.innerHTML = "<p>Story not found in catalog.</p>";
      return;
    }

    filteredSequence = UI.readJsonStorage(localStorage, "filteredStorySequence", []);
    filteredIndex = Array.isArray(filteredSequence) ? filteredSequence.indexOf(storyId) : -1;

    if (els.prevStoryBtn) {
      const hasPrev = filteredIndex >= 0 ? filteredIndex > 0 : storyIndex > 0;
      els.prevStoryBtn.disabled = !hasPrev;
    }
    if (els.nextStoryBtn) {
      const hasNext = filteredIndex >= 0 ? filteredIndex < filteredSequence.length - 1 : storyIndex < catalog.length - 1;
      els.nextStoryBtn.disabled = !hasNext;
    }

    const isProtectedStory = storyEntry.storyProtected === true;
    let password = "";
    let isUnlockedProtected = false;

    if (isProtectedStory) {
      password = UI.consumeUnlockTicket(storyId) || UI.getSavedPassword(storyId) || "";
      if (password) {
        try {
          await verifyProtectedPassword(storyEntry, password);
          isUnlockedProtected = true;
        } catch (e) {
          password = "";
          isUnlockedProtected = false;
        }
      }
    }

    const displayTitle = isProtectedStory && !isUnlockedProtected
      ? `🔒 Report #${storyEntry.reportNumber || storyIndex + 1} Encrypted`
      : (storyEntry.title || (storyEntry.reportNumber ? `The Report #${storyEntry.reportNumber}` : storyId));

    document.title = displayTitle;
    if (els.storyTitle) els.storyTitle.textContent = displayTitle;
    if (els.eyebrow) els.eyebrow.textContent = storyEntry.reportNumber ? `Report #${storyEntry.reportNumber}` : "Report";

    if (els.storyMeta) {
      els.storyMeta.innerHTML = "";
      if (isProtectedStory && !isUnlockedProtected) {
        const wrap = document.createElement("div");
        wrap.className = "tags-list";
        const tags = Array.isArray(storyEntry.tags) ? storyEntry.tags : [];
        const count = Math.max(1, Math.min(tags.length, 4));
        for (let i = 0; i < count; i += 1) {
          const span = document.createElement("span");
          span.className = "tag-link encrypted-tag";
          span.textContent = "🔒 Encrypted";
          span.setAttribute("aria-hidden", "true");
          wrap.appendChild(span);
        }
        els.storyMeta.appendChild(wrap);
      } else if (Array.isArray(storyEntry.tags) && storyEntry.tags.length > 0) {
        const wrap = document.createElement("div");
        wrap.className = "tags-list";
        storyEntry.tags.forEach((tag) => {
          const a = document.createElement("a");
          a.className = "tag-link";
          a.textContent = tag;
          a.href = `../${HOME_FILE}?tag=${encodeURIComponent(tag)}`;
          wrap.appendChild(a);
        });
        els.storyMeta.appendChild(wrap);
      }
    }

    if (isProtectedStory && !isUnlockedProtected) {
      els.storyContent.innerHTML = "<p>🔒 This report is encrypted. Unlock it from the homepage to view its title, tags, and content.</p>";
      if (els.storyReadingStats) els.storyReadingStats.hidden = true;
      return;
    }

    try {
      const markdown = await loadStoryText(storyEntry, password);
      await ensureKatexIfNeeded(markdown);
      const rendered = MD.render(markdown, { basePrefix: "../" });
      els.storyContent.innerHTML = `<div class="story-inner">${rendered.html}</div>`;
      MD.bindInteractiveBehavior(els.storyContent, openLightbox);

      if (els.storyReadingStats && rendered.words > 0) {
        els.storyReadingStats.textContent = `${rendered.words.toLocaleString()} words · ~${rendered.readMinutes} min`;
        els.storyReadingStats.hidden = false;
      }
      renderToc(rendered.headings);

      if (isProtectedStory) {
        mediaItems = await loadProtectedMedia(storyEntry, password);
      } else {
        mediaItems = Media.collectStoryMedia(storyEntry, "../");
      }

      // Optional ambient MP3 bar if story has top-level audio alongside images
      const ambientSrc =
        typeof storyEntry.audio === "string" && storyEntry.audio.trim()
          ? Media.resolveMediaPath(storyEntry.audio, "../")
          : "";
      if (ambientSrc && els.ambientAudioPill && els.ambientAudio && els.ambientAudioToggle && mediaItems.some((m) => m.type !== "audio")) {
        els.ambientAudio.src = ambientSrc;
        els.ambientAudioPill.hidden = false;
        els.ambientAudioToggle.onclick = () => {
          if (els.ambientAudio.paused) {
            els.ambientAudio.play().catch(() => {});
            els.ambientAudioToggle.classList.add("active");
          } else {
            els.ambientAudio.pause();
            els.ambientAudioToggle.classList.remove("active");
          }
        };
      }

      currentMediaIndex = parseInt(localStorage.getItem(getStorageKey("currentPhotoIndex")), 10) || 0;
      await renderCurrentMedia();

      const savedScroll = parseInt(localStorage.getItem(getStorageKey("scrollPosition")), 10);
      if (Number.isFinite(savedScroll) && savedScroll > 0) {
        els.storyContent.scrollTop = savedScroll;
      }
      updateStoryProgress();
      updateFavPinButtons();

      UI.writeJsonStorage(localStorage, `bookmark:${storyId}`, {
        photoIndex: currentMediaIndex,
        scrollPosition: els.storyContent.scrollTop,
        timestamp: new Date().toISOString(),
        source: "auto",
      });
    } catch (err) {
      els.storyContent.innerHTML = `<p>Unable to load story: ${err.message}</p>`;
    }
  }

  window.addEventListener("pagehide", (e) => {
    if (e && e.persisted) return;
    protectedObjectUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (err) {} });
    protectedObjectUrls.clear();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => void init(), { once: true });
  } else {
    void init();
  }
})();
