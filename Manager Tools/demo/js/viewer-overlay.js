// Viewer overlay: the story viewer runs fullscreen in a same-origin iframe
// while the homepage document stays alive underneath. Switching between the
// gallery and the viewer becomes a layer toggle instead of a page navigation,
// so the grid, scroll position, and decoded thumbnails are never destroyed.
//
// The history entry stays on the homepage path and only gains query params
// (?viewer=1&story=...). Pushing the real view/viewer.html path would change
// the document's URL base and quietly break every relative media path in the
// gallery (media-scr/... would resolve under view/ and 404).

(function () {
  const CLOSE_MESSAGE = "xr:closeViewerOverlay";
  const NAVIGATE_MESSAGE = "xr:viewerNavigated";
  const VIEWER_FLAG = "viewer";

  const state = {
    overlay: null,
    frame: null,
    open: false,
    lastFocus: null,
    storyId: "",
    historyKeys: [],
  };

  function ensureDom() {
    if (state.overlay) {
      return state.overlay;
    }
    const overlay = document.createElement("div");
    overlay.id = "viewer-overlay";
    overlay.className = "viewer-overlay";
    overlay.hidden = true;

    const frame = document.createElement("iframe");
    frame.className = "viewer-overlay-frame";
    frame.setAttribute("title", "Story viewer");
    frame.setAttribute("aria-label", "Story viewer");
    frame.addEventListener("load", () => {
      // Focus the viewer document only while the overlay is actually open.
      // The about:blank load fired by close() must NOT steal focus back,
      // otherwise the parent document stops receiving keyboard events
      // entirely and WASD/arrow navigation appears dead.
      if (!state.open) {
        return;
      }
      try {
        frame.contentWindow.focus();
      } catch (error) {
        // Cross-origin frames cannot be focused; same-origin always can.
      }
    });

    overlay.appendChild(frame);
    document.body.appendChild(overlay);
    state.overlay = overlay;
    state.frame = frame;
    return overlay;
  }

  function extractStoryId(viewerUrl) {
    try {
      const params = new URLSearchParams(String(viewerUrl).split("?")[1] || "");
      return params.get("story") || "";
    } catch (error) {
      return "";
    }
  }

  function isOpen() {
    return state.open;
  }

  // Build a homepage URL that records the viewer state without leaving the
  // homepage path. Non-viewer params already present (tag, bench, ...) are
  // preserved; viewer params from a previous open are replaced.
  function buildHistoryUrl(viewerUrl) {
    const viewerParams = new URLSearchParams(
      String(viewerUrl).split("?")[1] || "",
    );
    const current = new URL(window.location.href);
    state.historyKeys.forEach((key) => current.searchParams.delete(key));
    state.historyKeys = [];
    current.searchParams.set(VIEWER_FLAG, "1");
    state.historyKeys.push(VIEWER_FLAG);
    viewerParams.forEach((value, key) => {
      current.searchParams.set(key, value);
      state.historyKeys.push(key);
    });
    return `${current.pathname}${current.search}${current.hash}`;
  }

  function stripViewerParams() {
    const current = new URL(window.location.href);
    let changed = false;
    state.historyKeys.concat([VIEWER_FLAG]).forEach((key) => {
      if (current.searchParams.has(key)) {
        current.searchParams.delete(key);
        changed = true;
      }
    });
    if (!changed) {
      return;
    }
    try {
      window.history.replaceState(
        window.history.state,
        "",
        `${current.pathname}${current.search}${current.hash}`,
      );
    } catch (error) {
      // Ignore replaceState failures on exotic origins.
    }
  }

  function open(viewerUrl) {
    if (!viewerUrl) {
      return false;
    }
    const overlay = ensureDom();
    const url = String(viewerUrl);

    if (state.open && state.frame.getAttribute("src") === url) {
      try {
        state.frame.contentWindow.focus();
      } catch (error) {
        // Ignore focus failures.
      }
      return true;
    }

    if (!state.open) {
      state.lastFocus = document.activeElement;
      state.storyId = extractStoryId(url);
      overlay.hidden = false;
      document.body.classList.add("viewer-overlay-open");
      state.open = true;
      try {
        window.history.pushState(
          { xrViewerOverlay: true },
          "",
          buildHistoryUrl(url),
        );
      } catch (error) {
        // pushState fails on non-http(s) origins; the overlay still works,
        // only the address bar will not reflect the viewer state.
      }
    } else {
      // Story-to-story switch while already open: keep one history entry.
      state.storyId = extractStoryId(url);
      try {
        window.history.replaceState(
          { xrViewerOverlay: true },
          "",
          buildHistoryUrl(url),
        );
      } catch (error) {
        // Ignore replaceState failures.
      }
    }

    state.frame.setAttribute("src", url);
    try {
      state.frame.contentWindow.focus();
    } catch (error) {
      // Focus arrives with the load event instead.
    }
    return true;
  }

  function close() {
    if (!state.open) {
      return;
    }
    const storyId = state.storyId;
    state.open = false;
    state.storyId = "";
    if (state.overlay) {
      state.overlay.hidden = true;
    }
    document.body.classList.remove("viewer-overlay-open");
    // Drop the iframe document so its timers/observers stop running while
    // hidden; the next open() reloads it fresh.
    if (state.frame) {
      state.frame.removeAttribute("src");
      try {
        state.frame.contentWindow.location.replace("about:blank");
      } catch (error) {
        // Ignore unload failures.
      }
    }

    restoreFocusAfterClose(storyId);

    if (window.history.state && window.history.state.xrViewerOverlay) {
      window.history.back();
    } else {
      // Deep-link boot (page loaded directly with ?viewer=1): there is no
      // in-app entry to go back to, so just clean the URL.
      stripViewerParams();
    }
  }

  // Hand keyboard focus back to the gallery so WASD/arrow navigation works
  // immediately after closing, resuming from the story the user returned
  // from. Without this the focus can stay on the (now blank) iframe element
  // and every keypress vanishes into it.
  function restoreFocusAfterClose(storyId) {
    const kn =
      window.KeyboardNavigation &&
      typeof window.KeyboardNavigation.focusCardByStoryId === "function"
        ? window.KeyboardNavigation
        : null;

    let focused = false;
    if (kn && storyId) {
      // Resume keyboard navigation from the returned-from card.
      if (typeof kn.setMode === "function") {
        kn.setMode("cards");
      }
      focused = kn.focusCardByStoryId(storyId);
      if (focused) {
        // KeyboardNavigation only tracks its index / highlight class; move
        // real DOM focus onto the card too, otherwise keys still land in
        // the blank iframe and never reach the gallery.
        const card =
          kn.cards && kn.cards[kn.focusedCardIndex]
            ? kn.cards[kn.focusedCardIndex]
            : null;
        if (card && typeof card.focus === "function") {
          try {
            card.focus({ preventScroll: true });
          } catch (error) {
            // Ignore focus failures.
          }
        }
      }
    }

    if (!focused && state.lastFocus && typeof state.lastFocus.focus === "function") {
      try {
        state.lastFocus.focus({ preventScroll: true });
      } catch (error) {
        // Ignore focus failures.
      }
      focused = state.lastFocus !== document.body;
    }

    // Last resort: make sure focus is somewhere in the parent document, not
    // on the iframe element, or keys would be swallowed by the blank frame.
    if (state.frame && document.activeElement === state.frame) {
      try {
        state.frame.blur();
      } catch (error) {
        // Ignore blur failures.
      }
    }
    state.lastFocus = null;
  }

  // The viewer iframe asks to be closed (back/home link, keybind) or reports
  // that it navigated itself to another story (keeps the history URL in sync
  // so a reload re-opens the right story).
  window.addEventListener("message", (event) => {
    if (!state.frame || event.source !== state.frame.contentWindow) {
      return;
    }
    const payload = event.data;
    if (!payload || typeof payload !== "object") {
      return;
    }
    if (payload.type === CLOSE_MESSAGE) {
      close();
    } else if (payload.type === NAVIGATE_MESSAGE && state.open && payload.url) {
      try {
        window.history.replaceState(
          { xrViewerOverlay: true },
          "",
          buildHistoryUrl(payload.url),
        );
      } catch (error) {
        // Ignore replaceState failures.
      }
    }
  });

  // Browser Back while the overlay is open should close it, not navigate
  // the homepage away.
  window.addEventListener("popstate", () => {
    const active =
      window.history.state && window.history.state.xrViewerOverlay === true;
    if (state.open && !active) {
      close();
    }
  });

  // Escape closes the overlay when focus sits in the homepage document
  // (keys pressed inside the iframe stay in the iframe).
  window.addEventListener("keydown", (event) => {
    if (state.open && event.key === "Escape") {
      close();
    }
  });

  // True when a click should open the overlay instead of navigating.
  // Modified clicks (new tab / new window) keep native anchor behavior.
  function canHandle(event) {
    if (!event || event.defaultPrevented) {
      return false;
    }
    if (event.button !== undefined && event.button !== 0) {
      return false;
    }
    return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
  }

  window.ViewerOverlay = {
    open,
    close,
    isOpen,
    canHandle,
  };
})();
