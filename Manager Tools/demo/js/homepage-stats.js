window.SecretStats = {
  stats: {
    totalTime: 0,
    sessionTime: 0,
    firstVisit: null,
    lastVisit: null,
    totalClicks: 0,
    keypresses: 0,
    reportsOpened: {},
    pins: 0,
    unPins: 0,
    favorites: 0,
    unfavorites: 0,
    searches: 0,
    darkModeUses: 0,
    lightModeUses: 0,
    layoutChanges: 0,
    sortChanges: 0,
    fastestClick: null,
    longestSession: 0,
    streak: 0,
    lastActiveDate: null,
  },
  clickStart: null,
  intervalId: null,

  init() {
    this.loadStats();
    this.setupTracking();
    this.setupResetButton();

    this.intervalId = setInterval(() => {
      if (document.hidden) return;
      this.stats.sessionTime += 1000;
      this.stats.totalTime += 1000;
      if (this.isSecretTabOpen()) {
        this.updateDisplay();
      }
    }, 1000);

    const today = new Date().toDateString();
    if (this.stats.lastActiveDate !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      this.stats.streak =
        this.stats.lastActiveDate === yesterday.toDateString()
          ? this.stats.streak + 1
          : 1;
      this.stats.lastActiveDate = today;
      this.saveStats();
    }

    setInterval(() => this.saveStats(), 30000);
    window.addEventListener("pagehide", () => this.endSession());
  },

  isSecretTabOpen() {
    const modal = document.getElementById("help-modal");
    if (!modal || !modal.classList.contains("is-open")) return false;
    const tab = modal.querySelector('.modal-tab-content[data-content="secret"]');
    return Boolean(tab && tab.classList.contains("active"));
  },

  loadStats() {
    try {
      const raw = localStorage.getItem("secretStats");
      if (raw) {
        this.stats = { ...this.stats, ...JSON.parse(raw) };
      } else {
        this.stats.firstVisit = new Date().toISOString();
      }
      this.stats.lastVisit = new Date().toISOString();
    } catch (e) {}
  },

  saveStats() {
    try {
      localStorage.setItem("secretStats", JSON.stringify(this.stats));
    } catch (e) {}
  },

  setupTracking() {
    document.addEventListener("click", (e) => {
      if (
        e.target.closest(".modal-panel") ||
        e.target.closest(".draggable-panel") ||
        e.target.closest("#confirm-overlay") ||
        e.target.closest("#unlock-overlay")
      ) {
        return;
      }
      this.stats.totalClicks += 1;
      const now = Date.now();
      if (this.clickStart) {
        const diff = now - this.clickStart;
        if (!this.stats.fastestClick || diff < this.stats.fastestClick) {
          this.stats.fastestClick = diff;
        }
      }
      this.clickStart = now;

      const card = e.target.closest(".story-card");
      if (card && card.dataset && card.dataset.storyId) {
        const id = card.dataset.storyId;
        this.stats.reportsOpened[id] = (this.stats.reportsOpened[id] || 0) + 1;
        this.saveStats();
      }

      if (e.target.closest(".layout-btn")) this.stats.layoutChanges += 1;
      if (e.target.closest(".sort-btn")) this.stats.sortChanges += 1;
    });

    document.addEventListener("keydown", (e) => {
      if (e.key && (e.key.length === 1 || e.key.startsWith("Arrow") || e.key === "Enter")) {
        this.stats.keypresses += 1;
      }
    });
  },

  setupResetButton() {
    const resetBtn = document.getElementById("reset-stats");
    if (!resetBtn) return;
    resetBtn.addEventListener("click", async () => {
      const ok = window.PopupSystem
        ? await window.PopupSystem.confirm("Reset all statistics?", "Reset Statistics")
        : true;
      if (ok) {
        localStorage.removeItem("secretStats");
        location.reload();
      }
    });
  },

  formatTime(ms) {
    const s = Math.floor(ms / 1000);
    const hh = String(Math.floor(s / 3600)).padStart(2, "0");
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  },

  updateDisplay() {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    set("stat-total-time", this.formatTime(this.stats.totalTime));
    if (this.stats.firstVisit) {
      const days = Math.floor((Date.now() - Date.parse(this.stats.firstVisit)) / 86400000);
      set("stat-days-since", `${Math.max(0, days)}d`);
    }
    set("stat-total-clicks", this.stats.totalClicks.toLocaleString());
    set("stat-keypresses", this.stats.keypresses.toLocaleString());
    const totalOpens = Object.values(this.stats.reportsOpened || {}).reduce((a, b) => a + b, 0);
    set("stat-reports-opened", totalOpens.toLocaleString());
    set("stat-pins", (this.stats.pins + this.stats.unPins).toLocaleString());
    set("stat-searches", this.stats.searches.toLocaleString());
    set("stat-dark-uses", this.stats.darkModeUses.toLocaleString());
    set("stat-fastest-click", this.stats.fastestClick ? `${this.stats.fastestClick}ms` : "--ms");
    set("stat-longest-session", `${Math.round(this.stats.longestSession / 60000)}m`);
    const uniqueOpens = Object.keys(this.stats.reportsOpened || {}).length;
    const acc = this.stats.totalClicks > 0 ? Math.min(100, Math.round((uniqueOpens / this.stats.totalClicks) * 100)) : 0;
    set("stat-accuracy", `${acc}%`);
    set("stat-streak", `${this.stats.streak}d`);

    const container = document.getElementById("top-reports");
    if (!container) return;
    const top = Object.entries(this.stats.reportsOpened || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    if (top.length === 0) {
      container.innerHTML = '<div class="top-empty-inline">No data yet...</div>';
      return;
    }
    container.innerHTML = "";
    top.forEach(([id, count], idx) => {
      const story = (window.stories || []).find((s) => s.id === id);
      const title = (story && story.title) || id;
      const row = document.createElement("div");
      row.className = "top-item";
      row.textContent = `#${idx + 1} ${title} (${count})`;
      container.appendChild(row);
    });
  },

  endSession() {
    if (this.stats.sessionTime > this.stats.longestSession) {
      this.stats.longestSession = this.stats.sessionTime;
    }
    this.saveStats();
  },
};

document.addEventListener("DOMContentLoaded", () => {
  window.SecretStats.init();
});
