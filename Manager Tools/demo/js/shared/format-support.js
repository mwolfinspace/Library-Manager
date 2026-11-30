// JPEG XL (.jxl) support detection shared by the gallery homepage and the
// story viewer.
//
// Browsers with native JXL support (Safari 17+, some Chromium forks) decode
// the files directly. Older Chromium/WebView builds dropped JXL, so image
// loads fail at decode time. This module tells those two cases apart:
// when a .jxl image fails to load, the file bytes are fetched and checked
// against the JPEG XL signatures (raw codestream FF 0A, or ISO-BMFF
// container with "ftyp JXL "). A valid file + failed decode means the
// browser itself cannot render JXL and the user should be told to update.

(function () {
  let jxlSupport = "unknown"; // "unknown" | "supported" | "unsupported"
  let bannerShown = false;

  function isJxlPath(path) {
    return /\.jxl(?:[?#].*)?$/i.test(String(path || ""));
  }

  async function isJxlFileValid(url) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        return false; // genuinely missing/broken file, not a browser issue
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length < 12) {
        return false;
      }
      // Raw JXL codestream signature
      if (bytes[0] === 0xff && bytes[1] === 0x0a) {
        return true;
      }
      // ISO-BMFF container: ....ftypJXL<space>
      if (
        bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70 &&
        bytes[8] === 0x4a && bytes[9] === 0x58 && bytes[10] === 0x4c && bytes[11] === 0x20
      ) {
        return true;
      }
      return false;
    } catch (error) {
      // fetch itself failed (file:// CORS etc.) — assume the file is fine,
      // the failed <img> decode is then the browser's fault.
      return true;
    }
  }

  function markJxlSupported() {
    jxlSupport = "supported";
  }

  function markJxlUnsupported() {
    jxlSupport = "unsupported";
  }

  function getJxlSupport() {
    return jxlSupport;
  }

  // Fixed banner telling the user their browser cannot render JPEG XL.
  // Dismissible; shown at most once per document.
  function showBrowserUpdateNotice() {
    if (bannerShown || typeof document === "undefined") {
      return;
    }
    bannerShown = true;
    try {
      if (document.getElementById("jxl-update-notice")) {
        return;
      }
      const notice = document.createElement("div");
      notice.id = "jxl-update-notice";
      notice.setAttribute("role", "alert");
      const text = document.createElement("span");
      text.textContent =
        "⚠️ Some images use JPEG XL (.jxl). Your browser is too old to display them — please update your browser to the newest version.";
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.setAttribute("aria-label", "Dismiss");
      closeBtn.textContent = "✕";
      closeBtn.addEventListener("click", () => notice.remove());
      notice.appendChild(text);
      notice.appendChild(closeBtn);
      const style = notice.style;
      style.position = "fixed";
      style.top = "14px";
      style.left = "50%";
      style.transform = "translateX(-50%)";
      style.zIndex = "10001";
      style.maxWidth = "min(720px, calc(100vw - 32px))";
      style.display = "flex";
      style.alignItems = "center";
      style.gap = "12px";
      style.padding = "10px 14px";
      style.borderRadius = "10px";
      style.border = "1px solid rgba(98, 247, 255, 0.45)";
      style.background = "rgba(10, 18, 32, 0.96)";
      style.color = "#e8f1ff";
      style.font = "13px/1.45 'Share Tech Mono', Consolas, monospace";
      style.boxShadow = "0 8px 28px rgba(0, 0, 0, 0.55)";
      closeBtn.style.cssText =
        "flex:0 0 auto;background:transparent;border:0;color:#e8f1ff99;" +
        "font-size:14px;cursor:pointer;padding:2px 6px;";
      document.body.appendChild(notice);
    } catch (error) {
      // DOM not ready or unavailable; nothing sensible to do.
    }
  }

  // Called when a .jxl <img>/background failed to decode. Verifies the file
  // is real JXL and, if so, flags the browser as unsupported and shows the
  // update notice. onUnsupported lets the caller adjust its own UI.
  async function validateAndReportJxl(url, onUnsupported) {
    if (jxlSupport === "supported") {
      return false;
    }
    const valid = await isJxlFileValid(url);
    if (!valid) {
      return false; // missing/broken file — normal error handling applies
    }
    markJxlUnsupported();
    showBrowserUpdateNotice();
    if (typeof onUnsupported === "function") {
      try {
        onUnsupported();
      } catch (error) {
        // Callback failures must not break the caller.
      }
    }
    return true;
  }

  window.FormatSupport = {
    isJxlPath,
    isJxlFileValid,
    markJxlSupported,
    markJxlUnsupported,
    getJxlSupport,
    showBrowserUpdateNotice,
    validateAndReportJxl,
  };
})();
