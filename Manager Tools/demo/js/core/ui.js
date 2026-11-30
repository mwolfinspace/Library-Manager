(function (global) {
  "use strict";

  const ENCRYPTED_PASSWORDS_LOCAL = "protectedStorySavedPasswords";
  const ENCRYPTED_PASSWORDS_SESSION = "protectedStorySessionPasswords";
  const UNLOCK_TICKETS_KEY = "protectedStoryUnlockTickets";
  const UNLOCK_TICKET_PARAM = "unlock_token";
  const UNLOCK_TICKET_TTL_MS = 10 * 60 * 1000;

  function readJsonStorage(storage, key, fallback = null) {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJsonStorage(storage, key, value) {
    try {
      if (value === null || value === undefined) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, JSON.stringify(value));
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function isEditableTarget(target) {
    if (!target) return false;
    if (target.isContentEditable) return true;
    const tag = String(target.tagName || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function showNotification(message, durationMs = 2600) {
    const existing = document.querySelector(".xedryk-toast");
    if (existing) existing.remove();
    const toast = document.createElement("div");
    toast.className = "xedryk-toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    global.requestAnimationFrame(() => toast.classList.add("is-visible"));
    global.setTimeout(() => {
      toast.classList.remove("is-visible");
      global.setTimeout(() => toast.remove(), 220);
    }, durationMs);
  }

  // ===== Lightweight Ambient Code Field (No Heavy Per-Frame Repaints) =====
  function initAmbientField(codeField) {
    if (!codeField) return { pause: () => {}, resume: () => {} };
    codeField.innerHTML = "";
    const reduced =
      global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) {
      const count = Math.min(18, Math.max(10, Math.floor(global.innerWidth / 95)));
      const frag = document.createDocumentFragment();
      for (let i = 0; i < count; i += 1) {
        const line = document.createElement("div");
        line.className = "code-line";
        let bits = "";
        for (let b = 0; b < 32; b += 1) bits += Math.random() > 0.5 ? "1" : "0";
        line.textContent = bits;
        line.style.left = `${(i * 17 + Math.random() * 12) % 92}%`;
        line.style.top = `${Math.random() * 92}%`;
        line.style.fontSize = `${10 + (i % 4) * 1.5}px`;
        line.style.animationDelay = `${-(i * 1.3)}s`;
        line.style.animationDuration = `${8 + (i % 5) * 2}s`;
        frag.appendChild(line);
      }
      codeField.appendChild(frag);
    }

    const syncPause = () => {
      document.body.classList.toggle("animations-paused", document.hidden);
    };
    document.addEventListener("visibilitychange", syncPause);
    return {
      pause: () => document.body.classList.add("animations-paused"),
      resume: () => document.body.classList.remove("animations-paused"),
    };
  }

  // ===== Shared Blackout Mode Controller =====
  function initBlackout(options = {}) {
    const blackoutEl = document.getElementById("blackout");
    const timeEl = document.getElementById("blackout-time");
    const searchInput = document.getElementById("blackout-search-input");
    const searchBtn = document.getElementById("blackout-search-btn");
    const resumeKeyEl = document.getElementById("blackout-resume-key");
    if (!blackoutEl) {
      return {
        toggle: () => {},
        isOpen: () => false,
        isSearchFocused: () => false,
        setResumeKeyLabel: () => {},
      };
    }

    let timerId = null;
    let searchFocused = false;

    function updateClock() {
      if (!timeEl) return;
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const ss = String(now.getSeconds()).padStart(2, "0");
      timeEl.textContent = `${hh}:${mm}:${ss}`;
    }

    function runSearch(query) {
      const q = String(query || "").trim();
      if (!q) return;
      global.open(`https://www.google.com/search?q=${encodeURIComponent(q)}`, "_blank", "noopener,noreferrer");
      if (searchInput) {
        searchInput.value = "";
        searchInput.blur();
      }
    }

    if (searchBtn && searchInput) {
      searchBtn.addEventListener("click", () => runSearch(searchInput.value));
      searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runSearch(searchInput.value);
        } else if (e.key === "Escape") {
          searchInput.blur();
        }
      });
      searchInput.addEventListener("focus", () => {
        searchFocused = true;
      });
      searchInput.addEventListener("blur", () => {
        searchFocused = false;
      });
      blackoutEl.addEventListener("click", (e) => {
        if (!e.target.closest(".blackout-search-container")) {
          searchInput.blur();
        }
      });
    }

    function toggle(forceState) {
      const show = typeof forceState === "boolean" ? forceState : blackoutEl.hidden;
      blackoutEl.hidden = !show;
      document.body.classList.toggle("blackout-active", show);
      if (options.lockBodyScroll) {
        document.body.classList.toggle("no-scroll", show);
      }
      if (show) {
        updateClock();
        if (!timerId) timerId = global.setInterval(updateClock, 500);
      } else if (timerId) {
        global.clearInterval(timerId);
        timerId = null;
      }
    }

    return {
      toggle,
      isOpen: () => !blackoutEl.hidden,
      isSearchFocused: () => searchFocused,
      setResumeKeyLabel: (label) => {
        if (resumeKeyEl) resumeKeyEl.textContent = label || "spacebar";
      },
    };
  }

  // ===== Draggable + Resizable Panel (Pointer Events, Cross-Browser) =====
  function initDraggablePanel(panel, storageKey, isDisabledFn = null) {
    if (!panel || panel.dataset.dragInit === "1") return;
    panel.dataset.dragInit = "1";
    const header = panel.querySelector(".settings-header");
    if (!header) return;

    function loadPos() {
      const saved = readJsonStorage(localStorage, storageKey, null);
      if (!saved || typeof saved !== "object") return;
      if (saved.left) panel.style.left = saved.left;
      if (saved.top) panel.style.top = saved.top;
      if (saved.width) panel.style.width = saved.width;
      if (saved.height) panel.style.height = saved.height;
    }

    function savePos() {
      writeJsonStorage(localStorage, storageKey, {
        left: panel.style.left,
        top: panel.style.top,
        width: panel.style.width,
        height: panel.style.height,
      });
    }

    loadPos();

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;

    header.addEventListener("pointerdown", (e) => {
      if (typeof isDisabledFn === "function" && isDisabledFn()) return;
      if (e.target.closest("button, input, select")) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = panel.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;
      panel.classList.add("dragging");
      try {
        header.setPointerCapture(e.pointerId);
      } catch (err) {}
    });

    header.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const maxX = Math.max(0, global.innerWidth - panel.offsetWidth);
      const maxY = Math.max(0, global.innerHeight - panel.offsetHeight);
      const nextLeft = Math.max(0, Math.min(maxX, startLeft + (e.clientX - startX)));
      const nextTop = Math.max(0, Math.min(maxY, startTop + (e.clientY - startY)));
      panel.style.left = `${nextLeft}px`;
      panel.style.top = `${nextTop}px`;
      panel.style.transform = "none";
    });

    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      panel.classList.remove("dragging");
      savePos();
    };
    header.addEventListener("pointerup", stopDrag);
    header.addEventListener("pointercancel", stopDrag);

    if (typeof ResizeObserver === "function") {
      let resizeTimer = null;
      const ro = new ResizeObserver(() => {
        if (panel.hidden || (typeof isDisabledFn === "function" && isDisabledFn())) return;
        global.clearTimeout(resizeTimer);
        resizeTimer = global.setTimeout(savePos, 150);
      });
      ro.observe(panel);
    }
  }

  // ===== Text Fetch with file:// XHR Fallback =====
  async function fetchTextWithFallback(requestPath, missingMessage = "File missing.") {
    if (!requestPath) throw new Error(missingMessage);
    try {
      const response = await fetch(requestPath, { cache: "no-store" });
      if (!response.ok) throw new Error(missingMessage);
      return response.text();
    } catch (error) {
      if (global.location.protocol === "file:") {
        return new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("GET", requestPath, true);
          xhr.onload = () => {
            if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
              resolve(xhr.responseText);
            } else {
              reject(new Error(missingMessage));
            }
          };
          xhr.onerror = () => reject(new Error(missingMessage));
          xhr.send();
        });
      }
      throw error;
    }
  }

  // ===== Shared Password / Unlock Ticket Store =====
  function loadPasswordStore(storage, key) {
    const parsed = readJsonStorage(storage, key, {});
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out = {};
    for (const [id, pw] of Object.entries(parsed)) {
      if (typeof id === "string" && id.trim() && typeof pw === "string" && pw.trim()) {
        out[id] = pw.trim();
      }
    }
    return out;
  }

  function savePasswordStore(storage, key, store) {
    const entries = Object.entries(store || {}).filter(
      ([id, pw]) => typeof id === "string" && id.trim() && typeof pw === "string" && pw.trim(),
    );
    if (entries.length === 0) {
      storage.removeItem(key);
    } else {
      writeJsonStorage(storage, key, Object.fromEntries(entries));
    }
  }

  function getSavedPassword(storyId) {
    if (!storyId) return "";
    const sess = loadPasswordStore(sessionStorage, ENCRYPTED_PASSWORDS_SESSION);
    if (sess[storyId]) return sess[storyId];
    const loc = loadPasswordStore(localStorage, ENCRYPTED_PASSWORDS_LOCAL);
    return loc[storyId] || "";
  }

  function saveSessionPassword(storyId, password) {
    if (!storyId || !password) return;
    const store = loadPasswordStore(sessionStorage, ENCRYPTED_PASSWORDS_SESSION);
    store[storyId] = String(password).trim();
    savePasswordStore(sessionStorage, ENCRYPTED_PASSWORDS_SESSION, store);
  }

  function saveLocalPassword(storyId, password) {
    if (!storyId || !password) return;
    const store = loadPasswordStore(localStorage, ENCRYPTED_PASSWORDS_LOCAL);
    store[storyId] = String(password).trim();
    savePasswordStore(localStorage, ENCRYPTED_PASSWORDS_LOCAL, store);
  }

  function forgetPassword(storyId, { local = true, session = true } = {}) {
    if (!storyId) return;
    if (local) {
      const store = loadPasswordStore(localStorage, ENCRYPTED_PASSWORDS_LOCAL);
      if (storyId in store) {
        delete store[storyId];
        savePasswordStore(localStorage, ENCRYPTED_PASSWORDS_LOCAL, store);
      }
    }
    if (session) {
      const store = loadPasswordStore(sessionStorage, ENCRYPTED_PASSWORDS_SESSION);
      if (storyId in store) {
        delete store[storyId];
        savePasswordStore(sessionStorage, ENCRYPTED_PASSWORDS_SESSION, store);
      }
    }
  }

  function createUnlockTicket(storyId, password) {
    const safeId = String(storyId || "").trim();
    const safePw = String(password || "").trim();
    if (!safeId || !safePw) return "";
    const now = Date.now();
    const store = readJsonStorage(sessionStorage, UNLOCK_TICKETS_KEY, {}) || {};
    for (const [tok, payload] of Object.entries(store)) {
      if (!payload || !payload.expiresAt || payload.expiresAt < now) delete store[tok];
    }
    let token = "";
    try {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    } catch (e) {
      token = `${now.toString(16)}${Math.random().toString(16).slice(2)}`;
    }
    store[token] = { storyId: safeId, password: safePw, expiresAt: now + UNLOCK_TICKET_TTL_MS };
    writeJsonStorage(sessionStorage, UNLOCK_TICKETS_KEY, store);
    return token;
  }

  function consumeUnlockTicket(storyId) {
    if (!storyId) return "";
    const params = new URLSearchParams(global.location.search);
    const token = String(params.get(UNLOCK_TICKET_PARAM) || "").trim();
    if (!token) return "";
    try {
      const url = new URL(global.location.href);
      url.searchParams.delete(UNLOCK_TICKET_PARAM);
      global.history.replaceState({}, "", url.toString());
    } catch (e) {}

    const now = Date.now();
    const store = readJsonStorage(sessionStorage, UNLOCK_TICKETS_KEY, {}) || {};
    let matched = "";
    for (const [tok, payload] of Object.entries(store)) {
      if (!payload || !payload.expiresAt || payload.expiresAt < now) {
        delete store[tok];
        continue;
      }
      if (tok === token) {
        delete store[tok];
        if (String(payload.storyId || "").trim() === storyId && payload.password) {
          matched = String(payload.password).trim();
        }
      }
    }
    writeJsonStorage(sessionStorage, UNLOCK_TICKETS_KEY, Object.keys(store).length ? store : null);
    if (matched) saveSessionPassword(storyId, matched);
    return matched;
  }

  global.XedrykUI = {
    UNLOCK_TICKET_PARAM,
    readJsonStorage,
    writeJsonStorage,
    isEditableTarget,
    showNotification,
    initAmbientField,
    initBlackout,
    initDraggablePanel,
    fetchTextWithFallback,
    loadPasswordStore,
    savePasswordStore,
    getSavedPassword,
    saveSessionPassword,
    saveLocalPassword,
    forgetPassword,
    createUnlockTicket,
    consumeUnlockTicket,
  };
})(typeof window !== "undefined" ? window : globalThis);
