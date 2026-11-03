# Changelog

## [Unreleased] - 2026-11-03

### Gallery Performance — Viewer-in-Overlay (default_gallery template)
- Story viewer now opens as a fullscreen overlay layer (same-origin iframe) inside the homepage instead of a page navigation: switching gallery↔viewer is a layer toggle (~10ms open, ~30-80ms close) instead of a full document reload (~700-1600ms)
- Grid, scroll position, and decoded thumbnails survive every viewer round trip — zero thumbnail re-fetch or re-decode (verified at 5 and 200 stories)
- History URL stays on the homepage path with `?viewer=1&story=...` params (pushing the viewer path would break relative media URLs); deep links and F5 reload re-open the viewer automatically
- Browser Back closes the overlay; ctrl/middle-click on cards still opens real tabs; standalone `viewer.html` (direct URL, Manager Tools preview) keeps its old navigation behavior
- Layered Escape: each ESC closes one popup level — viewer settings/help/confirm → viewer overlay → homepage popups
- Focus restore: on close, keyboard focus returns to the card the user returned from (`KeyboardNavigation` cards mode + DOM focus), so WASD/arrow navigation works immediately; fixed iframe `about:blank` load stealing focus and swallowing all keyboard input
- New `js/viewer-overlay.js` (overlay manager); hooks in `homepage.html`, `homepage.js`, `homepage-keyboard.js`, `view/viewer.js`, `css/homepage.css`
- Benchmarked with real data at 5 and 200 stories: FCP 132ms, viewport thumbs ~1s, search re-render 8-16ms, scroll-through with 0 long tasks, ~9MB JS heap

### Default Gallery Sample Content
- Template ships with a minimal demo: one sample story (`database/sample/sample-001.md`) and a generated SVG placeholder cover (`database/sample/sample-cover.svg`) so new galleries are never empty — both are safe to delete from the Data Manager
- Sample lives under `database/sample/` because `story/` and `media-scr/` are gitignored user-data folders
- Gallery template contains no real/user content; catalog stays empty except the single sample entry

### JPEG XL (JXL) Support
- `.jxl` images are accepted everywhere: catalog covers, card thumbnails, story pager images (mime `image/jxl`)
- Browsers with native JXL (e.g. Safari 17+) render the files directly
- Old browsers that dropped JXL show a dismissible "update your browser to the newest version" notice (homepage banner + in-viewer message on the image) instead of broken images — detection fetches the file and checks the JXL signatures (codestream `FF 0A` / container `ftyp JXL`), so missing files still get normal error handling
- New shared `js/shared/format-support.js` used by both homepage and viewer

### Loader Robustness
- Loading screen fade-out now has a 700ms fallback: a swallowed `transitionend` (background/hidden tab, reduced motion, interrupted transition) no longer strands the gallery behind the loader forever

## [1.0.1] - 2026-07-12

### UI Redesign
- Liquid glass + WinUI 3 mica-tinted light theme overhaul for both Data Manager and Settings Manager
- 12-color accent color picker with persistent selection (localStorage)
- Titlebar restructured: eject button, merged scan/reload button, font manager button

### Font Manager
- New font manager popup: browse or drag-drop fonts, live preview via FontFace API, delete with confirmation

### Story Card Reorder
- Reorder controls redesigned as compact centered group (circular up/down buttons, number input)
- Column uses `align-self: center` — group stays vertically centered regardless of card height
- Padding on both sides so controls don't touch separator bar or card border

### Button System
- Single source of truth for all button styles (dark, light, ghost, danger)
- Removed 3 duplicate CSS layers that caused inconsistent button colors
- All 47 hardcoded blue colors replaced with `var(--accent-alpha-*)` for full accent picker support
- Fixed root cause: `:root` (dark theme) had no `--accent-alpha-*` variables

### Accent Color Propagation Fix
- `setAccentColor()` now sets CSS variables on both `document.documentElement` and `document.body`
- Fixes buttons staying hardcoded #0078D4 despite accent picker selection (body's CSS declarations overrode html's inherited values)

### Scroll Performance
- Stripped 108 `backdrop-filter: blur()` instances from scrolling children
- Added GPU acceleration flags in Electron main.js
- Set `backgroundThrottling: false` for smoother rendering

### Status Bar
- Simplified to single span with emoji icons

### Tauri
- Direct file commands (`read_text_file`, `read_json_file_content`) for reliable JSON/text reading
- `readJsonFile`/`readTextFile`/`fileExists` use direct Tauri path commands
- Drag support via `window.startDragging()` API
- Release profile: `lto = "fat"`, `codegen-units = 1`, `strip = true`

### Bug Fixes
- Fixed `ensureStructure` catalog overwrite bug
- Fixed `handleSave` redundant `loadLibrary()` call
- Fixed syntax error (extra `}` on line 5782)
- Fixed last hardcoded teal color on `.story-reorder-controls` border
- Added `core:window:allow-start-dragging` permission for Tauri drag
