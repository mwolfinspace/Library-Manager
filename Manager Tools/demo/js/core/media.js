(function (global) {
  "use strict";

  const IMAGE_EXTS = new Set([
    "jpg",
    "jpeg",
    "jfif",
    "jxl",
    "png",
    "apng",
    "webp",
    "avif",
    "svg",
    "gif",
    "bmp",
    "ico",
  ]);

  const VIDEO_EXTS = new Set([
    "mp4",
    "m4v",
    "webm",
    "mov",
    "ogv",
    "avi",
    "mkv",
  ]);

  const AUDIO_EXTS = new Set([
    "mp3",
    "wav",
    "ogg",
    "oga",
    "m4a",
    "aac",
    "flac",
    "opus",
  ]);

  const MIME_MAP = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    jfif: "image/jpeg",
    jxl: "image/jxl",
    png: "image/png",
    apng: "image/apng",
    webp: "image/webp",
    avif: "image/avif",
    svg: "image/svg+xml",
    gif: "image/gif",
    bmp: "image/bmp",
    ico: "image/x-icon",
    mp4: "video/mp4",
    m4v: "video/x-m4v",
    webm: "video/webm",
    mov: "video/quicktime",
    ogv: "video/ogg",
    ogg: "audio/ogg",
    avi: "video/x-msvideo",
    mkv: "video/x-matroska",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    oga: "audio/ogg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    flac: "audio/flac",
    opus: "audio/opus",
  };

  function getFileExtension(path) {
    if (!path || typeof path !== "string") {
      return "";
    }
    const clean = path.split("?")[0].split("#")[0].trim();
    if (/^data:/i.test(clean)) {
      const mimeMatch = clean.match(/^data:([^;,]+)/i);
      if (mimeMatch) {
        const mime = mimeMatch[1].toLowerCase();
        for (const [ext, m] of Object.entries(MIME_MAP)) {
          if (m === mime) return ext;
        }
      }
      return "";
    }
    const lastDot = clean.lastIndexOf(".");
    const lastSlash = Math.max(clean.lastIndexOf("/"), clean.lastIndexOf("\\"));
    if (lastDot <= lastSlash || lastDot === -1) {
      return "";
    }
    return clean.slice(lastDot + 1).toLowerCase();
  }

  function inferMediaType(path, hint = "") {
    const h = String(hint || "").trim().toLowerCase();
    if (h === "video" || h === "audio" || h === "image") {
      return h;
    }
    if (h === "gif") {
      return "image";
    }
    const ext = getFileExtension(path);
    if (AUDIO_EXTS.has(ext)) {
      return "audio";
    }
    if (VIDEO_EXTS.has(ext)) {
      return "video";
    }
    return "image";
  }

  function inferMimeTypeFromPath(path, fallbackType = "image") {
    const ext = getFileExtension(path);
    if (ext && MIME_MAP[ext]) {
      if (ext === "ogg" && fallbackType === "video") {
        return "video/ogg";
      }
      return MIME_MAP[ext];
    }
    if (fallbackType === "video") return "video/mp4";
    if (fallbackType === "audio") return "audio/mpeg";
    return "image/jpeg";
  }

  function inferMediaTypeFromMime(fallbackType, mimeType) {
    const mime = String(mimeType || "").toLowerCase();
    if (mime.startsWith("video/")) return "video";
    if (mime.startsWith("audio/")) return "audio";
    if (mime.startsWith("image/")) return "image";
    return fallbackType === "video" || fallbackType === "audio" ? fallbackType : "image";
  }

  function detectCoverAssetType(path = "", hint = "") {
    const h = String(hint || "").trim().toLowerCase();
    if (h === "video" || h === "gif" || h === "image" || h === "audio") {
      return h;
    }
    const ext = getFileExtension(path);
    if (ext === "gif") return "gif";
    if (AUDIO_EXTS.has(ext)) return "audio";
    if (VIDEO_EXTS.has(ext)) return "video";
    return "image";
  }

  function resolveMediaPath(path, basePrefix = "") {
    const normalized =
      typeof global.normalizeCatalogPath === "function"
        ? global.normalizeCatalogPath(path)
        : String(path || "").trim();
    if (!normalized) return "";
    if (/^(?:https?:|blob:|data:)/i.test(normalized)) {
      return normalized;
    }
    if (normalized.startsWith("./") || normalized.startsWith("../")) {
      return normalized;
    }
    return basePrefix ? `${basePrefix}${normalized}` : normalized;
  }

  function sortMediaPaths(list) {
    return list.slice().sort((a, b) => {
      const aStr = String(a);
      const bStr = String(b);
      const aMatch = aStr.match(/_(\d+)\.[^.]+$/);
      const bMatch = bStr.match(/_(\d+)\.[^.]+$/);
      if (aMatch && bMatch) {
        const diff = parseInt(aMatch[1], 10) - parseInt(bMatch[1], 10);
        if (diff !== 0) return diff;
      }
      return aStr.localeCompare(bStr);
    });
  }

  function collectStoryMedia(entry, basePrefix = "") {
    if (!entry || typeof entry !== "object") {
      return [];
    }

    const normalizeItem = (item, forcedType = "") => {
      if (!item) return null;
      if (typeof item === "string") {
        const src = resolveMediaPath(item, basePrefix);
        if (!src) return null;
        return {
          src,
          rawPath: item,
          ext: getFileExtension(item),
          type: inferMediaType(item, forcedType),
        };
      }
      if (typeof item !== "object") return null;
      const rawSrc = item.src || item.path || item.url || "";
      const src = resolveMediaPath(rawSrc, basePrefix);
      if (!src) return null;
      return {
        src,
        rawPath: rawSrc,
        ext: getFileExtension(rawSrc),
        type: inferMediaType(rawSrc, item.type || forcedType),
        title: typeof item.title === "string" ? item.title : "",
      };
    };

    if (Array.isArray(entry.media) && entry.media.length > 0) {
      return entry.media.map((item) => normalizeItem(item)).filter(Boolean);
    }

    const items = [];
    if (Array.isArray(entry.images)) {
      sortMediaPaths(entry.images).forEach((p) => {
        const n = normalizeItem(p);
        if (n) items.push(n);
      });
    } else if (typeof entry.images === "string") {
      const n = normalizeItem(entry.images);
      if (n) items.push(n);
    }

    if (Array.isArray(entry.videos)) {
      sortMediaPaths(entry.videos).forEach((p) => {
        const n = normalizeItem(p, "video");
        if (n) items.push(n);
      });
    } else if (typeof entry.video === "string") {
      const n = normalizeItem(entry.video, "video");
      if (n) items.push(n);
    }

    if (Array.isArray(entry.audios)) {
      sortMediaPaths(entry.audios).forEach((p) => {
        const n = normalizeItem(p, "audio");
        if (n) items.push(n);
      });
    } else if (typeof entry.audio === "string") {
      const n = normalizeItem(entry.audio, "audio");
      if (n) items.push(n);
    }

    return items;
  }

  function resolveStoryMediaProfile(story) {
    const profile = {
      hasGif: false,
      hasVideo: false,
      hasAudio: false,
      hasJxl: false,
      hasSvg: false,
      videoExt: "",
      audioExt: "",
    };
    if (!story || typeof story !== "object") {
      return profile;
    }

    const inspect = (path, hint = "") => {
      if (typeof path !== "string") return;
      const trimmed = path.trim();
      if (!trimmed) return;
      const ext = getFileExtension(trimmed);
      const type = detectCoverAssetType(trimmed, hint);
      if (type === "video") {
        profile.hasVideo = true;
        if (!profile.videoExt) profile.videoExt = ext ? ext.toUpperCase() : "VIDEO";
      } else if (type === "audio") {
        profile.hasAudio = true;
        if (!profile.audioExt) profile.audioExt = ext ? ext.toUpperCase() : "AUDIO";
      } else if (type === "gif") {
        profile.hasGif = true;
      }
      if (ext === "jxl") profile.hasJxl = true;
      if (ext === "svg") profile.hasSvg = true;
    };

    if (Array.isArray(story.media)) {
      story.media.forEach((item) => {
        if (typeof item === "string") inspect(item);
        else if (item && typeof item === "object") {
          inspect(item.src || item.path || item.url || "", item.type || "");
        }
      });
    }
    if (Array.isArray(story.images)) story.images.forEach((p) => inspect(p));
    if (Array.isArray(story.videos)) story.videos.forEach((p) => inspect(p, "video"));
    if (typeof story.video === "string") inspect(story.video, "video");
    if (Array.isArray(story.audios)) story.audios.forEach((p) => inspect(p, "audio"));
    if (typeof story.audio === "string") inspect(story.audio, "audio");
    if (story.coverMedia && typeof story.coverMedia === "object") {
      inspect(story.coverMedia.path, story.coverMedia.type || "");
    } else if (typeof story.cover === "string") {
      inspect(story.cover);
    }

    return profile;
  }

  // ===== Browser Feature Probes =====
  let _webpSupported = null;
  function supportsWebP() {
    if (_webpSupported !== null) return _webpSupported;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 2;
      canvas.height = 2;
      _webpSupported = canvas.toDataURL("image/webp").startsWith("data:image/webp");
    } catch (e) {
      _webpSupported = false;
    }
    return _webpSupported;
  }

  let _jxlPromise = null;
  function supportsJXL() {
    if (_jxlPromise) return _jxlPromise;
    _jxlPromise = new Promise((resolve) => {
      if (typeof global.JxlDecoder === "function") {
        resolve(true);
        return;
      }
      const img = new Image();
      const timer = global.setTimeout(() => resolve(false), 600);
      img.onload = () => {
        global.clearTimeout(timer);
        resolve(img.naturalWidth > 0);
      };
      img.onerror = () => {
        global.clearTimeout(timer);
        resolve(false);
      };
      // Minimal valid 1x1 lossless JXL codestream
      img.src = "data:image/jxl;base64,/woIELASCAgQAFwASxLFgkWLFgkW";
    });
    return _jxlPromise;
  }

  let _probeVideo = null;
  let _probeAudio = null;
  function canPlayMedia(kind, pathOrMime) {
    const mime =
      String(pathOrMime || "").includes("/")
        ? pathOrMime
        : inferMimeTypeFromPath(pathOrMime, kind);
    if (kind === "video") {
      if (!_probeVideo) _probeVideo = document.createElement("video");
      return _probeVideo.canPlayType(mime);
    }
    if (kind === "audio") {
      if (!_probeAudio) _probeAudio = document.createElement("audio");
      return _probeAudio.canPlayType(mime);
    }
    return "";
  }

  // ===== Lightweight Generated SVG Badge Thumbnails (Audio / Fallback Codecs) =====
  function escapeXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function createFormatSvgDataUri(extLabel, kind = "audio", title = "") {
    const label = escapeXml((extLabel || kind || "MEDIA").toUpperCase().slice(0, 8));
    const sub = escapeXml(String(title || "").slice(0, 28));
    const palette =
      kind === "audio"
        ? { c1: "#091829", c2: "#0d2538", accent: "#62f7ff", accent2: "#8dff7b" }
        : kind === "video"
          ? { c1: "#121328", c2: "#1e1c3a", accent: "#74b9ff", accent2: "#a29bfe" }
          : { c1: "#111824", c2: "#1b2434", accent: "#ffd166", accent2: "#62f7ff" };

    const waveBars =
      kind === "audio"
        ? `<g fill="url(#g)" opacity="0.72">
            <rect x="64" y="102" width="10" height="44" rx="5"/>
            <rect x="84" y="80" width="10" height="88" rx="5"/>
            <rect x="104" y="64" width="10" height="120" rx="5"/>
            <rect x="124" y="88" width="10" height="72" rx="5"/>
            <rect x="144" y="56" width="10" height="136" rx="5"/>
            <rect x="164" y="74" width="10" height="100" rx="5"/>
            <rect x="184" y="96" width="10" height="56" rx="5"/>
            <rect x="204" y="68" width="10" height="112" rx="5"/>
            <rect x="224" y="84" width="10" height="80" rx="5"/>
            <rect x="244" y="104" width="10" height="40" rx="5"/>
          </g>`
        : `<g stroke="url(#g)" stroke-width="3" fill="none" opacity="0.55">
            <rect x="110" y="66" width="100" height="76" rx="12"/>
            <polygon points="148,88 148,120 176,104" fill="url(#g)" stroke="none"/>
          </g>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${palette.c1}"/>
          <stop offset="100%" stop-color="${palette.c2}"/>
        </linearGradient>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${palette.accent}"/>
          <stop offset="100%" stop-color="${palette.accent2}"/>
        </linearGradient>
      </defs>
      <rect width="320" height="240" fill="url(#bg)"/>
      ${waveBars}
      <rect x="114" y="164" width="92" height="26" rx="13" fill="rgba(0,0,0,0.45)" stroke="${palette.accent}" stroke-opacity="0.6"/>
      <text x="160" y="182" font-family="monospace" font-size="13" font-weight="700" fill="${palette.accent}" text-anchor="middle">${label}</text>
      ${sub ? `<text x="160" y="210" font-family="sans-serif" font-size="11" fill="rgba(255,255,255,0.55)" text-anchor="middle">${sub}</text>` : ""}
    </svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  // ===== IndexedDB Thumbnail Blob Cache =====
  const DB_NAME = "xedryk_thumb_cache_v1";
  const STORE_NAME = "thumbs";
  const MAX_IDB_ENTRIES = 360;
  let _idbPromise = null;
  let _idbDisabled = false;

  function openThumbDb() {
    if (_idbDisabled || typeof indexedDB === "undefined") {
      return Promise.resolve(null);
    }
    if (_idbPromise) return _idbPromise;
    _idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
            store.createIndex("ts", "ts", { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          _idbDisabled = true;
          resolve(null);
        };
      } catch (e) {
        _idbDisabled = true;
        resolve(null);
      }
    });
    return _idbPromise;
  }

  async function idbGetThumb(key) {
    const db = await openThumbDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => {
          const rec = req.result;
          resolve(rec && rec.blob instanceof Blob ? rec.blob : null);
        };
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function idbPutThumb(key, blob) {
    if (!(blob instanceof Blob)) return;
    const db = await openThumbDb();
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put({ key, blob, ts: Date.now() });
      const countReq = store.count();
      countReq.onsuccess = () => {
        if (countReq.result > MAX_IDB_ENTRIES) {
          const idx = store.index("ts");
          let toDelete = countReq.result - MAX_IDB_ENTRIES;
          idx.openCursor().onsuccess = (ev) => {
            const cursor = ev.target.result;
            if (cursor && toDelete > 0) {
              store.delete(cursor.primaryKey);
              toDelete -= 1;
              cursor.continue();
            }
          };
        }
      };
    } catch (e) {
      // Ignore quota/transaction errors gracefully.
    }
  }

  // ===== Runtime Thumbnail Engine =====
  const THUMB_MAX_EDGE = 380;
  const THUMB_CONCURRENCY = 2;
  const memThumbUrlCache = new Map();
  const inflightThumbJobs = new Map();
  const thumbQueue = [];
  let activeThumbWorkers = 0;

  function cacheObjectUrl(cacheKey, blob) {
    if (memThumbUrlCache.has(cacheKey)) {
      return memThumbUrlCache.get(cacheKey);
    }
    const url = URL.createObjectURL(blob);
    memThumbUrlCache.set(cacheKey, url);
    return url;
  }

  function canvasToThumbBlob(canvas, preferWebP = true) {
    const mime = preferWebP && supportsWebP() ? "image/webp" : "image/jpeg";
    const quality = mime === "image/webp" ? 0.74 : 0.78;
    return new Promise((resolve) => {
      try {
        canvas.toBlob(
          (blob) => {
            resolve(blob || null);
          },
          mime,
          quality,
        );
      } catch (e) {
        // SecurityError when canvas is tainted (e.g., Chromium file://)
        resolve(null);
      }
    });
  }

  function computeThumbSize(w, h, maxEdge = THUMB_MAX_EDGE) {
    const sw = Math.max(1, Number(w) || 1);
    const sh = Math.max(1, Number(h) || 1);
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    return {
      width: Math.max(1, Math.round(sw * scale)),
      height: Math.max(1, Math.round(sh * scale)),
    };
  }

  function drawToOffscreenCanvas(source, srcW, srcH) {
    const { width, height } = computeThumbSize(srcW, srcH);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(source, 0, 0, width, height);
    return canvas;
  }

  async function generateImageThumbResult(path, cacheKey) {
    // Try createImageBitmap via fetch first (works on HTTP & avoids DOM Image decode on main thread)
    if (global.location.protocol !== "file:" && typeof global.fetch === "function") {
      try {
        const res = await fetch(path, { cache: "force-cache" });
        if (res.ok) {
          const rawBlob = await res.blob();
          if (typeof global.createImageBitmap === "function") {
            const probeBitmap = await createImageBitmap(rawBlob);
            const { width, height } = computeThumbSize(probeBitmap.width, probeBitmap.height);
            probeBitmap.close();
            const resizedBitmap = await createImageBitmap(rawBlob, {
              resizeWidth: width,
              resizeHeight: height,
              resizeQuality: "medium",
            }).catch(() => null);
            const bitmap = resizedBitmap || (await createImageBitmap(rawBlob));
            const canvas = drawToOffscreenCanvas(bitmap, bitmap.width, bitmap.height);
            bitmap.close();
            if (canvas) {
              const thumbBlob = await canvasToThumbBlob(canvas);
              if (thumbBlob) {
                void idbPutThumb(cacheKey, thumbBlob);
                return { kind: "url", url: cacheObjectUrl(cacheKey, thumbBlob) };
              }
            }
          }
        }
      } catch (e) {
        // Fall through to Image element path.
      }
    }

    // Fallback via Image element (supports both HTTP and file:// in Chromium & Firefox)
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = async () => {
        try {
          if (typeof img.decode === "function") {
            await img.decode().catch(() => {});
          }
          const canvas = drawToOffscreenCanvas(
            img,
            img.naturalWidth || 320,
            img.naturalHeight || 240,
          );
          if (!canvas) {
            resolve({ kind: "url", url: path });
            return;
          }
          const thumbBlob = await canvasToThumbBlob(canvas);
          if (thumbBlob) {
            void idbPutThumb(cacheKey, thumbBlob);
            resolve({ kind: "url", url: cacheObjectUrl(cacheKey, thumbBlob) });
            return;
          }
          // Tainted canvas on file:// (Chromium): return the downscaled canvas directly!
          // Browser discards the full-resolution Image while keeping only the tiny 380px canvas.
          resolve({ kind: "canvas", canvas });
        } catch (err) {
          resolve({ kind: "url", url: path });
        }
      };
      img.onerror = () => resolve(null);
      img.src = path;
    });
  }

  function generateVideoThumbResult(path, cacheKey, ext, title) {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      let settled = false;
      const timeoutMs = ext === "avi" ? 2500 : 5000;
      const timer = global.setTimeout(() => {
        finish({ kind: "url", url: createFormatSvgDataUri(ext || "VIDEO", "video", title) });
      }, timeoutMs);

      function cleanup() {
        global.clearTimeout(timer);
        video.onloadeddata = null;
        video.onseeked = null;
        video.onerror = null;
        try {
          video.pause();
          video.removeAttribute("src");
          video.load();
        } catch (e) {}
      }

      function finish(result) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      }

      async function capture() {
        if (!video.videoWidth || !video.videoHeight) {
          finish({ kind: "url", url: createFormatSvgDataUri(ext || "VIDEO", "video", title) });
          return;
        }
        try {
          const canvas = drawToOffscreenCanvas(video, video.videoWidth, video.videoHeight);
          if (!canvas) {
            finish({ kind: "url", url: createFormatSvgDataUri(ext || "VIDEO", "video", title) });
            return;
          }
          const blob = await canvasToThumbBlob(canvas);
          if (blob) {
            void idbPutThumb(cacheKey, blob);
            finish({ kind: "url", url: cacheObjectUrl(cacheKey, blob) });
            return;
          }
          finish({ kind: "canvas", canvas });
        } catch (e) {
          finish({ kind: "url", url: createFormatSvgDataUri(ext || "VIDEO", "video", title) });
        }
      }

      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      video.onloadeddata = () => {
        if (!video.videoWidth || !video.videoHeight) {
          finish({ kind: "url", url: createFormatSvgDataUri(ext || "VIDEO", "video", title) });
          return;
        }
        const seekTarget =
          Number.isFinite(video.duration) && video.duration > 0.3 ? 0.15 : 0;
        if (seekTarget > 0) {
          video.onseeked = () => void capture();
          try {
            video.currentTime = seekTarget;
          } catch (e) {
            void capture();
          }
          global.setTimeout(() => {
            if (!settled) void capture();
          }, 300);
        } else {
          void capture();
        }
      };
      video.onerror = () => {
        finish({ kind: "url", url: createFormatSvgDataUri(ext || "VIDEO", "video", title) });
      };
      video.src = path;
      video.load();
    });
  }

  function runThumbJob(taskFn) {
    return new Promise((resolve) => {
      const execute = () => {
        activeThumbWorkers += 1;
        Promise.resolve()
          .then(taskFn)
          .then(resolve)
          .catch(() => resolve(null))
          .finally(() => {
            activeThumbWorkers = Math.max(0, activeThumbWorkers - 1);
            if (thumbQueue.length > 0) {
              const next = thumbQueue.shift();
              next();
            }
          });
      };

      if (activeThumbWorkers < THUMB_CONCURRENCY) {
        execute();
      } else {
        thumbQueue.push(execute);
      }
    });
  }

  async function buildCardThumbnail({ path, type, ext, title }) {
    const cleanPath = String(path || "").trim();
    if (!cleanPath) return null;
    const formatExt = (ext || getFileExtension(cleanPath)).toLowerCase();
    const mediaType = detectCoverAssetType(cleanPath, type);

    // Audio files get an instant lightweight vector thumbnail
    if (mediaType === "audio") {
      return { kind: "url", url: createFormatSvgDataUri(formatExt || "MP3", "audio", title) };
    }

    // SVG files are already tiny scalable vectors
    if (formatExt === "svg") {
      return { kind: "url", url: cleanPath };
    }

    // JXL: check native support first
    if (formatExt === "jxl") {
      const ok = await supportsJXL();
      if (!ok) {
        return { kind: "url", url: createFormatSvgDataUri("JXL", "image", title) };
      }
    }

    // Data / blob URLs that are already tiny can be used directly
    if (/^data:image\/svg\+xml/i.test(cleanPath)) {
      return { kind: "url", url: cleanPath };
    }

    const cacheKey = `v2:${mediaType}:${cleanPath}`;
    if (memThumbUrlCache.has(cacheKey)) {
      return { kind: "url", url: memThumbUrlCache.get(cacheKey) };
    }

    // Check IndexedDB persistent cache
    if (!/^blob:/i.test(cleanPath)) {
      const cachedBlob = await idbGetThumb(cacheKey);
      if (cachedBlob) {
        return { kind: "url", url: cacheObjectUrl(cacheKey, cachedBlob) };
      }
    }

    if (inflightThumbJobs.has(cacheKey)) {
      return inflightThumbJobs.get(cacheKey);
    }

    const job = runThumbJob(async () => {
      if (mediaType === "video") {
        return generateVideoThumbResult(cleanPath, cacheKey, formatExt, title);
      }
      return generateImageThumbResult(cleanPath, cacheKey);
    }).finally(() => {
      inflightThumbJobs.delete(cacheKey);
    });

    inflightThumbJobs.set(cacheKey, job);
    return job;
  }

  function applyThumbResultToHost(host, result, position = "center") {
    if (!host || !host.isConnected || !result) return false;
    host.innerHTML = "";
    if (result.kind === "canvas" && result.canvas) {
      const clone = document.createElement("canvas");
      clone.width = result.canvas.width;
      clone.height = result.canvas.height;
      const ctx = clone.getContext("2d", { alpha: false });
      if (ctx) {
        ctx.drawImage(result.canvas, 0, 0);
      }
      clone.className = "card-thumb";
      clone.style.objectPosition = position || "center";
      host.appendChild(clone);
      return true;
    }
    if (result.url) {
      const img = document.createElement("img");
      img.className = "card-thumb";
      img.alt = "";
      img.decoding = "async";
      img.loading = "lazy";
      img.draggable = false;
      img.style.objectPosition = position || "center";
      img.src = result.url;
      host.appendChild(img);
      return true;
    }
    return false;
  }

  global.XedrykMedia = {
    IMAGE_EXTS,
    VIDEO_EXTS,
    AUDIO_EXTS,
    MIME_MAP,
    getFileExtension,
    inferMediaType,
    inferMimeTypeFromPath,
    inferMediaTypeFromMime,
    detectCoverAssetType,
    resolveMediaPath,
    sortMediaPaths,
    collectStoryMedia,
    resolveStoryMediaProfile,
    supportsWebP,
    supportsJXL,
    canPlayMedia,
    createFormatSvgDataUri,
    buildCardThumbnail,
    applyThumbResultToHost,
  };
})(typeof window !== "undefined" ? window : globalThis);
