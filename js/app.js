/**
 * 应用主控：渲染三座碑解锁档案（Puzzle Hunt & CTF / 游戏清单 / 个人经历与公开项目）+ 乌龟彩蛋
 */
(function () {
  const STORAGE_KEY = "flyingdoraemon_monument_unlocks_v4";
  const THEME_KEY = "flyingdoraemon_monument_theme_v1";
  const data = window.PROFILE_DATA;

  let unlocked = loadUnlocks();

  function loadUnlocks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          akari: Boolean(parsed.akari),
          sizeable: Boolean(parsed.sizeable),
          linelight: Boolean(parsed.linelight),
          turtle: Boolean(parsed.turtle),
        };
      }
    } catch (_) {}
    return { akari: false, sizeable: false, linelight: false, turtle: false };
  }

  function saveUnlocks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(unlocked));
    } catch (_) {}
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function renderHeroAndFooter() {
    const subEl = document.getElementById("heroSubtitle");
    const footerEl = document.getElementById("footerCard");
    if (subEl) subEl.textContent = data.heroSubtitle;
    if (footerEl) {
      footerEl.innerHTML = `
        <div>
          <h3 class="footer-title">${data.contact.title}</h3>
          <p class="footer-desc">${data.contact.desc}</p>
        </div>
        <div class="footer-links">
          <a class="btn btn-primary" href="${data.contact.githubUrl}" target="_blank" rel="noopener noreferrer">
            GitHub @${data.handle} ↗
          </a>
          <a class="btn btn-ghost" href="${data.contact.wechatQrUrl}" target="_blank" rel="noopener noreferrer">
            微信二维码 ↗
          </a>
        </div>
      `;
    }
  }

  function renderLinkableCard(item) {
    const extra = item.extraLink
      ? `<a class="card-sublink" href="${item.extraLink.url}" target="_blank" rel="noopener noreferrer">${item.extraLink.label} ↗</a>`
      : "";
    if (item.extraLink) {
      return `
        <article class="info-card">
          <div class="card-head">
            <span class="card-icon">${item.icon}</span>
            <span class="card-tag">${item.tag}</span>
          </div>
          <h4>${item.title || item.name}</h4>
          <p>${item.desc}</p>
          <div class="card-link-row">
            <a class="card-link" href="${item.url}" target="_blank" rel="noopener noreferrer">题库 / 官网 ↗</a>
            ${extra}
          </div>
        </article>
      `;
    }
    const inner = `
      <div class="card-head">
        <span class="card-icon">${item.icon}</span>
        <span class="card-tag">${item.tag}</span>
      </div>
      <h4>${item.title || item.name}</h4>
      <p>${item.desc}</p>
      ${item.url ? `<span class="card-link">查看 ↗</span>` : ""}
    `;
    if (item.url) {
      return `<a class="info-card is-link" href="${item.url}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
    }
    return `<article class="info-card">${inner}</article>`;
  }

  function renderTurtlePanel() {
    const el = document.getElementById("unlock-turtle");
    if (!el || !data.turtleEasterEgg) return;
    el.innerHTML = `
      <div class="turtle-secret-head">
        <span class="turtle-secret-tag">${data.turtleEasterEgg.badge}</span>
        <h4>${data.turtleEasterEgg.title}</h4>
      </div>
      <p>${data.turtleEasterEgg.desc}</p>
    `;
  }

  function renderUnlockedPanel(id) {
    const panel = document.getElementById(`unlock-${id}`);
    if (!panel) return;

    if (id === "akari") {
      panel.innerHTML = `
        <div class="unlock-body">
          ${data.competitions
            .map(
              (sec, idx) => `
            <div class="sub-heading" style="${idx > 0 ? "margin-top: 1.2rem;" : ""}">${sec.group}</div>
            <div class="cards-grid-${sec.items.length === 2 ? "2" : "2"}">
              ${sec.items.map(renderLinkableCard).join("")}
            </div>`
            )
            .join("")}
        </div>
      `;
    } else if (id === "sizeable") {
      const icons = window.GAME_ICONS || {};
      panel.innerHTML = `
        <div class="unlock-body">
          <div class="game-groups">
            ${data.gameCategories
              .map(
                (cat) => `
              <div class="game-group">
                <div class="game-group-head">
                  <span>${cat.group}</span>
                </div>
                <div class="game-pill-list">
                  ${cat.items
                    .map((g) => {
                      const svg = icons[g.iconKey]
                        ? `<span class="game-pill-icon" aria-hidden="true">${icons[g.iconKey]}</span>`
                        : "";
                      return g.url
                        ? `<a class="game-pill is-link" href="${g.url}" target="_blank" rel="noopener noreferrer">${svg}<span>${g.name} ↗</span></a>`
                        : `<span class="game-pill">${svg}<span>${g.name}</span></span>`;
                    })
                    .join("")}
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      `;
    } else if (id === "linelight") {
      panel.innerHTML = `
        <div class="unlock-body">
          <div class="sub-heading">个人经历</div>
          <div class="timeline">
            ${data.timeline
              .map(
                (t) => `
              <div class="timeline-item">
                <div class="timeline-period">${t.period}</div>
                <div class="timeline-role">${t.role}</div>
                ${t.note ? `<p class="timeline-note">${t.note}</p>` : ""}
              </div>`
              )
              .join("")}
          </div>

          <div class="sub-heading">GitHub 公开项目</div>
          <div class="cards-grid-3">
            ${data.projects.map(renderLinkableCard).join("")}
          </div>
        </div>
      `;
    }
  }

  function syncUi() {
    const count = ["akari", "sizeable", "linelight"].filter((k) => unlocked[k]).length;
    const progressText = document.getElementById("progressText");
    if (progressText) {
      progressText.textContent = unlocked.turtle ? `${count} / 3 · 🐢` : `${count} / 3`;
    }

    const quickBtn = document.getElementById("quickUnlockBtn");
    if (quickBtn) {
      quickBtn.innerHTML = count === 3 ? "<span>✦ 已全部展开</span>" : "<span>全部直接展开</span>";
    }

    for (const id of ["akari", "sizeable", "linelight"]) {
      const isLit = unlocked[id];
      const badge = document.getElementById(`badge-${id}`);
      const panel = document.getElementById(`unlock-${id}`);
      const pav = document.getElementById(`pavilion-${id}`);
      const dot = document.querySelector(`[data-dot="${id}"]`);

      if (badge) {
        badge.textContent = isLit ? "✦ 已解锁" : "未解锁";
        badge.classList.toggle("unlocked", isLit);
      }
      if (pav) pav.classList.toggle("solved", isLit);
      if (dot) dot.classList.toggle("lit", isLit);
      if (panel) {
        if (isLit) {
          if (!panel.innerHTML.trim()) renderUnlockedPanel(id);
          panel.hidden = false;
        } else {
          panel.hidden = true;
        }
      }
    }

    const turtlePanel = document.getElementById("unlock-turtle");
    if (turtlePanel) {
      if (unlocked.turtle) {
        if (!turtlePanel.innerHTML.trim()) renderTurtlePanel();
        turtlePanel.hidden = false;
      } else {
        turtlePanel.hidden = true;
      }
    }

    window.HeroSanctuary.update(unlocked);
  }

  function unlockMonument(id, { silent = false, scrollToPanel = true } = {}) {
    const wasLit = unlocked[id];
    unlocked[id] = true;
    saveUnlocks();
    renderUnlockedPanel(id);
    syncUi();

    if (!silent) {
      window.ChimeAudio.unlock();
      const labels = { akari: "✦ 碑 I 已解锁", sizeable: "✦ 碑 II 已解锁", linelight: "✦ 碑 III 已解锁" };
      showToast(labels[id]);
    }

    if (scrollToPanel && !wasLit) {
      setTimeout(() => {
        document.getElementById(`unlock-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 220);
    }
  }

  function unlockTurtle() {
    unlocked.turtle = true;
    saveUnlocks();
    renderTurtlePanel();
    syncUi();
    showToast("🐢 在春季草皮暗格里找到了隐藏小乌龟！");
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dawn" || saved === "dusk") {
      document.documentElement.setAttribute("data-theme", saved);
    }
    const updateIcon = () => {
      const cur = document.documentElement.getAttribute("data-theme");
      const icon = document.getElementById("themeIcon");
      if (icon) icon.textContent = cur === "dusk" ? "☀" : "☾";
    };
    updateIcon();

    document.getElementById("themeToggle")?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      const next = cur === "dusk" ? "dawn" : "dusk";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
      updateIcon();
      window.ChimeAudio.tap(4);
    });
  }

  function initSound() {
    const btn = document.getElementById("soundToggle");
    const icon = document.getElementById("soundIcon");
    btn?.addEventListener("click", () => {
      const on = window.ChimeAudio.toggle();
      if (icon) icon.textContent = on ? "🔊" : "🔇";
      showToast(on ? "音效已开启" : "已静音");
    });
  }

  function boot() {
    renderHeroAndFooter();
    initTheme();
    initSound();

    window.HeroSanctuary.init(document.getElementById("heroSanctuary"), unlocked);
    window.AkariPuzzle.init(() => unlockMonument("akari"), unlocked.akari);
    window.SizeablePuzzle.init(
      () => unlockMonument("sizeable"),
      unlockTurtle,
      unlocked.sizeable,
      unlocked.turtle
    );
    window.LinelightPuzzle.init(() => unlockMonument("linelight"), unlocked.linelight);

    document.getElementById("akariSkip")?.addEventListener("click", () => {
      window.AkariPuzzle.forceSolveVisual();
      unlockMonument("akari");
    });
    document.getElementById("sizeableSkip")?.addEventListener("click", () => {
      window.SizeablePuzzle.forceSolveVisual();
      unlockMonument("sizeable");
    });
    document.getElementById("linelightSkip")?.addEventListener("click", () => {
      window.LinelightPuzzle.forceSolveVisual();
      unlockMonument("linelight");
    });

    document.getElementById("quickUnlockBtn")?.addEventListener("click", () => {
      window.AkariPuzzle.forceSolveVisual();
      window.SizeablePuzzle.forceSolveVisual();
      window.LinelightPuzzle.forceSolveVisual();
      unlocked = { ...unlocked, akari: true, sizeable: true, linelight: true };
      saveUnlocks();
      ["akari", "sizeable", "linelight"].forEach(renderUnlockedPanel);
      syncUi();
      window.ChimeAudio.unlock();
      showToast("✦ 已展开全部三座碑的内容");
      document.getElementById("monument-1")?.scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("resetAllBtn")?.addEventListener("click", () => {
      unlocked = { akari: false, sizeable: false, linelight: false, turtle: false };
      saveUnlocks();
      window.AkariPuzzle.reset();
      window.SizeablePuzzle.reset(true);
      window.LinelightPuzzle.reset();
      syncUi();
      showToast("已重置全部进度");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    syncUi();
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
