(function (global) {
  "use strict";

  let mdInstance = null;
  let katexAttached = false;

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function slugifyHeading(text) {
    return String(text || "")
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-") || "section";
  }

  // ===== Lightweight Inline Markdown Extensions =====
  function createDelimInlineRule(markerChar, doubleRequired, tokenName, tagName, className) {
    const markerCode = markerChar.charCodeAt(0);
    return function inlineDelimRule(state, silent) {
      const start = state.pos;
      const max = state.posMax;
      if (state.src.charCodeAt(start) !== markerCode) return false;
      if (doubleRequired) {
        if (start + 1 >= max || state.src.charCodeAt(start + 1) !== markerCode) return false;
      } else {
        // Avoid matching double ~~ when parsing single ~sub~
        if (start + 1 < max && state.src.charCodeAt(start + 1) === markerCode) return false;
      }

      const openLen = doubleRequired ? 2 : 1;
      const nextChar = state.src.charCodeAt(start + openLen);
      if (!nextChar || nextChar === 0x20 || nextChar === 0x0a) return false;

      let pos = start + openLen;
      let found = -1;
      while (pos < max) {
        if (state.src.charCodeAt(pos) === 0x5c) {
          pos += 2;
          continue;
        }
        if (state.src.charCodeAt(pos) === markerCode) {
          if (!doubleRequired) {
            const prev = state.src.charCodeAt(pos - 1);
            if (prev !== 0x20 && prev !== 0x0a) {
              found = pos;
              break;
            }
          } else if (pos + 1 < max && state.src.charCodeAt(pos + 1) === markerCode) {
            const prev = state.src.charCodeAt(pos - 1);
            if (prev !== 0x20 && prev !== 0x0a) {
              found = pos;
              break;
            }
          }
        }
        pos += 1;
      }

      if (found === -1 || found === start + openLen) return false;

      if (!silent) {
        const openToken = state.push(`${tokenName}_open`, tagName, 1);
        openToken.markup = markerChar.repeat(openLen);
        if (className) openToken.attrSet("class", className);
        if (tokenName === "spoiler") {
          openToken.attrSet("role", "button");
          openToken.attrSet("tabindex", "0");
          openToken.attrSet("title", "Click to reveal spoiler");
        }

        const oldMax = state.posMax;
        state.pos = start + openLen;
        state.posMax = found;
        state.md.inline.tokenize(state);
        state.posMax = oldMax;

        const closeToken = state.push(`${tokenName}_close`, tagName, -1);
        closeToken.markup = markerChar.repeat(openLen);
      }

      state.pos = found + openLen;
      return true;
    };
  }

  // ===== Lightweight Zero-Dependency Code Highlighter =====
  function highlightCode(code, lang) {
    const l = String(lang || "").toLowerCase();
    const text = String(code || "");
    if (!l || text.length > 24000) {
      return escapeHtml(text);
    }

    const tokenRegex =
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b(?:const|let|var|function|return|if|else|for|while|switch|case|break|continue|class|extends|new|try|catch|finally|throw|async|await|import|export|from|default|true|false|null|undefined|def|elif|pass|yield|lambda|with|as|in|not|and|or|None|True|False|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN|ON|GROUP|BY|ORDER|LIMIT)\b)/g;

    let out = "";
    let last = 0;
    let match;
    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > last) {
        out += escapeHtml(text.slice(last, match.index));
      }
      const tok = match[0];
      let cls = "tok-kw";
      if (tok.startsWith("//") || tok.startsWith("/*") || (tok.startsWith("#") && l !== "css")) {
        cls = "tok-com";
      } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`")) {
        cls = "tok-str";
      } else if (/^\d/.test(tok)) {
        cls = "tok-num";
      }
      out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
      last = tokenRegex.lastIndex;
    }
    if (last < text.length) {
      out += escapeHtml(text.slice(last));
    }
    return out;
  }

  function hasMathSyntax(text) {
    return /(?:\$[^\s$]|\\\[|\\\(|\\begin\{)/.test(text);
  }

  function getRenderer(needsMath = false) {
    if (!mdInstance) {
      if (typeof global.markdownit !== "function") {
        throw new Error("markdown-it is not loaded.");
      }
      const md = global.markdownit({
        html: true,
        linkify: true,
        typographer: true,
        breaks: false,
        highlight(str, lang) {
          return highlightCode(str, lang);
        },
      });

      if (typeof global.markdownitFootnote === "function") {
        md.use(global.markdownitFootnote);
      }
      if (typeof global.markdownitTaskLists === "function") {
        md.use(global.markdownitTaskLists, {
          enabled: false,
          label: true,
          labelAfter: true,
        });
      }

      // Rich inline extensions: ==mark==, ||spoiler||, ++ins++, ^sup^, ~sub~
      md.inline.ruler.after("emphasis", "mark", createDelimInlineRule("=", true, "mark", "mark", "md-mark"));
      md.inline.ruler.after("mark", "spoiler", createDelimInlineRule("|", true, "spoiler", "span", "md-spoiler"));
      md.inline.ruler.after("spoiler", "ins", createDelimInlineRule("+", true, "ins", "ins", "md-ins"));
      md.inline.ruler.after("ins", "sup", createDelimInlineRule("^", false, "sup", "sup", ""));
      md.inline.ruler.after("sup", "sub", createDelimInlineRule("~", false, "sub", "sub", ""));

      // Safe link validator
      const defaultValidate = md.validateLink.bind(md);
      md.validateLink = function (url) {
        const clean = String(url || "").trim().toLowerCase();
        if (
          clean.startsWith("javascript:") ||
          clean.startsWith("vbscript:") ||
          (clean.startsWith("data:") && !clean.startsWith("data:image/"))
        ) {
          return false;
        }
        return defaultValidate(url);
      };

      // Open external links in new tab safely
      const defaultLinkOpen =
        md.renderer.rules.link_open ||
        ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));

      md.renderer.rules.link_open = function (tokens, idx, options, env, self) {
        const hrefIdx = tokens[idx].attrIndex("href");
        if (hrefIdx >= 0) {
          const href = String(tokens[idx].attrs[hrefIdx][1] || "");
          if (/^(https?:)?\/\//i.test(href)) {
            tokens[idx].attrSet("target", "_blank");
            tokens[idx].attrSet("rel", "noopener noreferrer");
          }
        }
        return defaultLinkOpen(tokens, idx, options, env, self);
      };

      // Fenced code blocks with language header & copy button
      md.renderer.rules.fence = function (tokens, idx) {
        const token = tokens[idx];
        const lang = (token.info || "").trim().split(/\s+/)[0] || "";
        const highlighted = highlightCode(token.content, lang);
        const langBadge = lang
          ? `<span class="md-code-lang">${escapeHtml(lang)}</span>`
          : `<span class="md-code-lang">code</span>`;
        return `<div class="md-code-block"><div class="md-code-bar">${langBadge}<button type="button" class="md-code-copy" title="Copy code">Copy</button></div><pre><code class="language-${escapeHtml(lang || "text")}">${highlighted}</code></pre></div>`;
      };

      mdInstance = md;
    }

    if (needsMath && !katexAttached && typeof global.markdownitKatex === "function") {
      katexAttached = true;
      mdInstance.use(global.markdownitKatex, {
        throwOnError: false,
        strict: "ignore",
        errorColor: "#ff6b6b",
        trust: false,
        output: "html",
      });
    }

    return mdInstance;
  }

  // ===== Safe DOM Sanitization + Rich Feature Post-Processing =====
  const ALLOWED_TAGS = new Set([
    "H1", "H2", "H3", "H4", "H5", "H6",
    "P", "BR", "HR", "DIV", "SPAN", "SECTION", "FIGURE", "FIGCAPTION",
    "STRONG", "B", "EM", "I", "U", "S", "DEL", "INS", "MARK", "SUB", "SUP", "SMALL", "KBD", "ABBR",
    "RUBY", "RT", "RP", "CENTER",
    "BLOCKQUOTE", "PRE", "CODE",
    "UL", "OL", "LI", "DL", "DT", "DD",
    "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TH", "TD", "CAPTION",
    "A", "IMG", "VIDEO", "AUDIO", "SOURCE",
    "DETAILS", "SUMMARY",
    "INPUT", "BUTTON",
    // MathML / KaTeX elements
    "MATH", "SEMANTICS", "MROW", "MI", "MO", "MN", "MS", "MTEXT", "MSPACE",
    "MSUP", "MSUB", "MSUBSUP", "MFRAC", "MSQRT", "MROOT", "MSTYLE", "MERROR",
    "MPADDED", "MPHANTOM", "MFENCED", "MENCLOSE", "MOVER", "MUNDER", "MUNDEROVER",
    "MTABLE", "MTR", "MTD", "ANNOTATION",
    "SVG", "PATH", "LINE", "RECT", "CIRCLE", "G", "USE",
  ]);

  const CALLOUT_LABELS = {
    NOTE: { icon: "ℹ️", title: "Note", cls: "note" },
    INFO: { icon: "ℹ️", title: "Info", cls: "note" },
    TIP: { icon: "💡", title: "Tip", cls: "tip" },
    IMPORTANT: { icon: "📌", title: "Important", cls: "important" },
    WARNING: { icon: "⚠️", title: "Warning", cls: "warning" },
    CAUTION: { icon: "🛑", title: "Caution", cls: "caution" },
    SPOILER: { icon: "👁️", title: "Spoiler (click to expand)", cls: "spoiler" },
  };

  function resolveStoryAssetUrl(rawUrl, basePrefix) {
    const val = String(rawUrl || "").trim();
    if (!val || /^(?:https?:|blob:|data:|#|mailto:)/i.test(val)) {
      return val;
    }
    if (global.XedrykMedia) {
      return global.XedrykMedia.resolveMediaPath(val, basePrefix);
    }
    return val;
  }

  function sanitizeAndEnhanceHtml(rawHtml, options = {}) {
    const basePrefix = options.basePrefix || "";
    const template = document.createElement("template");
    template.innerHTML = rawHtml;
    const root = template.content;

    // 1. Strip dangerous elements & attributes
    const allElements = Array.from(root.querySelectorAll("*"));
    allElements.forEach((el) => {
      const tag = el.tagName.toUpperCase();
      if (!ALLOWED_TAGS.has(tag)) {
        el.remove();
        return;
      }
      // Remove event handlers & dangerous URLs
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const val = String(attr.value || "").trim();
        if (name.startsWith("on") || name === "srcdoc") {
          el.removeAttribute(attr.name);
          return;
        }
        if ((name === "href" || name === "src" || name === "poster") && /^(?:javascript|vbscript):/i.test(val)) {
          el.removeAttribute(attr.name);
        }
      });
      // Restrict <input> strictly to task-list checkboxes
      if (tag === "INPUT" && el.getAttribute("type") !== "checkbox") {
        el.remove();
      }
    });

    // 2. Upgrade markdown images that point to video/audio into native <video>/<audio>
    Array.from(root.querySelectorAll("img")).forEach((img) => {
      const src = img.getAttribute("src") || "";
      const resolved = resolveStoryAssetUrl(src, basePrefix);
      if (resolved) {
        img.setAttribute("src", resolved);
      }
      const mediaApi = global.XedrykMedia;
      if (mediaApi && resolved) {
        const kind = mediaApi.inferMediaType(resolved);
        if (kind === "video") {
          const video = document.createElement("video");
          video.className = "md-video";
          video.controls = true;
          video.playsInline = true;
          video.preload = "metadata";
          video.src = resolved;
          if (img.alt) video.title = img.alt;
          img.replaceWith(video);
          return;
        }
        if (kind === "audio") {
          const audio = document.createElement("audio");
          audio.className = "md-audio";
          audio.controls = true;
          audio.preload = "metadata";
          audio.src = resolved;
          if (img.alt) audio.title = img.alt;
          img.replaceWith(audio);
          return;
        }
      }
      img.loading = "lazy";
      img.decoding = "async";
      img.classList.add("md-inline-image");
    });

    // Resolve <video>/<audio>/<source> src
    Array.from(root.querySelectorAll("video, audio, source")).forEach((el) => {
      const src = el.getAttribute("src");
      if (src) {
        el.setAttribute("src", resolveStoryAssetUrl(src, basePrefix));
      }
    });

    // 3. Transform GitHub/Obsidian callouts: > [!NOTE] ...
    Array.from(root.querySelectorAll("blockquote")).forEach((bq) => {
      const firstP = bq.querySelector(":scope > p:first-child");
      if (!firstP) return;
      const match = firstP.innerHTML.match(/^\s*\[!(NOTE|INFO|TIP|IMPORTANT|WARNING|CAUTION|SPOILER)\](?:[ \t]+([^\n<]*))?(?:<br\s*\/?>|\n)?([\s\S]*)$/i);
      if (!match) return;
      const typeKey = match[1].toUpperCase();
      const customTitle = (match[2] || "").trim();
      const restHtml = (match[3] || "").trim();
      const meta = CALLOUT_LABELS[typeKey] || CALLOUT_LABELS.NOTE;

      if (restHtml) {
        firstP.innerHTML = restHtml;
      } else {
        firstP.remove();
      }

      if (typeKey === "SPOILER") {
        const details = document.createElement("details");
        details.className = "md-callout md-callout-spoiler";
        const summary = document.createElement("summary");
        summary.className = "md-callout-title";
        summary.textContent = `${meta.icon} ${customTitle || meta.title}`;
        details.appendChild(summary);
        const body = document.createElement("div");
        body.className = "md-callout-body";
        while (bq.firstChild) body.appendChild(bq.firstChild);
        details.appendChild(body);
        bq.replaceWith(details);
      } else {
        const box = document.createElement("div");
        box.className = `md-callout md-callout-${meta.cls}`;
        const titleEl = document.createElement("div");
        titleEl.className = "md-callout-title";
        titleEl.textContent = `${meta.icon} ${customTitle || meta.title}`;
        const body = document.createElement("div");
        body.className = "md-callout-body";
        while (bq.firstChild) body.appendChild(bq.firstChild);
        box.appendChild(titleEl);
        box.appendChild(body);
        bq.replaceWith(box);
      }
    });

    // 4. Wrap tables for responsive horizontal scroll
    Array.from(root.querySelectorAll("table")).forEach((table) => {
      if (table.parentElement && table.parentElement.classList.contains("md-table-wrap")) {
        return;
      }
      const wrap = document.createElement("div");
      wrap.className = "md-table-wrap";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // 5. Assign unique IDs to headings & collect outline
    const headings = [];
    const slugCounts = new Map();
    Array.from(root.querySelectorAll("h1, h2, h3, h4, h5, h6")).forEach((h) => {
      const text = (h.textContent || "").trim();
      if (!text) return;
      const baseSlug = slugifyHeading(text);
      const count = slugCounts.get(baseSlug) || 0;
      slugCounts.set(baseSlug, count + 1);
      const id = count === 0 ? baseSlug : `${baseSlug}-${count}`;
      h.id = id;
      headings.push({
        id,
        level: parseInt(h.tagName.slice(1), 10) || 1,
        text,
      });
    });

    const holder = document.createElement("div");
    holder.appendChild(root);
    return {
      html: holder.innerHTML,
      headings,
    };
  }

  function render(markdownText, options = {}) {
    const source = String(markdownText || "");
    if (!source.trim()) {
      return { html: "", headings: [], words: 0, readMinutes: 0 };
    }

    const words = source.trim().split(/\s+/).filter(Boolean).length;
    const readMinutes = Math.max(1, Math.round(words / 220));

    try {
      const renderer = getRenderer(hasMathSyntax(source));
      const rawHtml = renderer.render(source);
      const processed = sanitizeAndEnhanceHtml(rawHtml, options);
      return {
        html: processed.html,
        headings: processed.headings,
        words,
        readMinutes,
      };
    } catch (error) {
      console.error("Markdown render failed:", error);
      return {
        html: `<pre class="markdown-render-fallback">${escapeHtml(source)}</pre>`,
        headings: [],
        words,
        readMinutes,
      };
    }
  }

  function bindInteractiveBehavior(container, onInspectImage = null) {
    if (!container) return;

    container.addEventListener("click", (event) => {
      const copyBtn = event.target.closest(".md-code-copy");
      if (copyBtn) {
        const block = copyBtn.closest(".md-code-block");
        const codeEl = block ? block.querySelector("pre code") : null;
        if (codeEl && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(codeEl.textContent || "").then(() => {
            copyBtn.textContent = "Copied!";
            global.setTimeout(() => {
              copyBtn.textContent = "Copy";
            }, 1400);
          }).catch(() => {});
        }
        return;
      }

      const spoiler = event.target.closest(".md-spoiler");
      if (spoiler) {
        spoiler.classList.toggle("revealed");
        return;
      }

      const anchor = event.target.closest("a[href^='#']");
      if (anchor) {
        const id = decodeURIComponent((anchor.getAttribute("href") || "").slice(1));
        if (id) {
          const targetEl = container.querySelector(`[id="${CSS.escape(id)}"]`);
          if (targetEl) {
            event.preventDefault();
            targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }
        return;
      }

      if (typeof onInspectImage === "function") {
        const inlineImg = event.target.closest("img.md-inline-image");
        if (inlineImg && inlineImg.src) {
          onInspectImage(inlineImg.src, inlineImg.alt || "");
        }
      }
    });

    container.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        const spoiler = event.target.closest(".md-spoiler");
        if (spoiler) {
          event.preventDefault();
          spoiler.classList.toggle("revealed");
        }
      }
    });
  }

  global.XedrykMarkdown = {
    render,
    bindInteractiveBehavior,
  };

  // Compatibility shim
  global.marked = function marked(text) {
    return render(text).html;
  };
})(typeof window !== "undefined" ? window : globalThis);
